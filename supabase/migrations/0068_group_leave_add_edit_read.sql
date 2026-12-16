-- ---------------------------------------------------------------------
-- 1) Gruptan ayrilma           (leave_group)
-- 2) Var olan gruba uye ekleme (add_group_members)
-- 3) Mesaj duzenleme           (edit_dm_message / edit_group_message)
-- 4) Grupta "goruldu" bilgisi  (group_read_state / mark_group_read)
--
-- "X gruptan ayrildi" / "X, Y kisisini ekledi" bilgilendirme mesajlarini
-- 0066'daki tetikleyiciler KENDILIGINDEN yazar; burada ayrica yazilmaz.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1) Gruptan ayril. Kurucu ayrilirsa kuruculuk once bir yoneticiye, yoksa
-- en eski uyeye devredilir. Son kisi de ayrilirsa grup silinir.
-- Geriye, olusan "gruptan ayrildi" bilgilendirme satirini dondurur (ayrilan
-- kisi artik uye olmadigi icin RLS yuzunden kendisi okuyamaz; sunucu bunu
-- kalan uyelere canli iletmek icin kullanir).
-- ---------------------------------------------------------------------
create or replace function public.leave_group(gid uuid)
returns setof public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  creator uuid;
  successor uuid;
begin
  if me is null then raise exception 'unauthorized'; end if;
  if not public.is_group_member(gid, me) then raise exception 'not_member'; end if;

  select created_by into creator from public.group_conversations where id = gid;
  if creator = me then
    select user_id into successor
      from public.group_members
      where group_id = gid and user_id <> me
      order by is_admin desc, joined_at asc
      limit 1;
    if successor is null then
      -- Grupta baska kimse kalmadi: grup tamamen silinir.
      delete from public.group_conversations where id = gid;
      return;
    end if;
    update public.group_conversations set created_by = successor where id = gid;
  end if;

  delete from public.group_members where group_id = gid and user_id = me;

  return query
    select * from public.group_messages
    where group_id = gid and kind = 'system' and system_event = 'member_left' and system_target_id = me
    order by created_at desc
    limit 1;
end;
$$;

grant execute on function public.leave_group(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Var olan gruba uye ekle. SADECE kurucu/yoneticiler ekleyebilir ve
-- SADECE kendi arkadaslarini (engelli olmayan). Eklenen kisi sayisini
-- dondurur. Grup en fazla 201 kisi olabilir (create_group ile ayni sinir).
-- ---------------------------------------------------------------------
create or replace function public.add_group_members(gid uuid, member_ids uuid[])
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mid uuid;
  current_count integer;
  added integer := 0;
begin
  if me is null then raise exception 'unauthorized'; end if;
  if member_ids is null or coalesce(array_length(member_ids, 1), 0) = 0 or array_length(member_ids, 1) > 200 then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_admin(gid, me) or not public.is_group_member(gid, me) then
    raise exception 'not_authorized';
  end if;

  select count(*) into current_count from public.group_members where group_id = gid;

  foreach mid in array member_ids loop
    continue when mid is null or mid = me;
    continue when public.is_group_member(gid, mid);
    continue when not public.is_friend_of(me, mid);
    continue when public.is_blocked_either(me, mid);
    exit when current_count >= 201;
    insert into public.group_members (group_id, user_id) values (gid, mid) on conflict do nothing;
    added := added + 1;
    current_count := current_count + 1;
  end loop;

  return added;
end;
$$;

grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Mesaj duzenleme. SADECE gonderen, SADECE duz metin mesaji, silinmemis
-- olmali ve gonderildikten sonraki 15 dakika icinde (WhatsApp ile ayni).
-- ---------------------------------------------------------------------
alter table public.dm_messages add column if not exists edited_at timestamptz;
alter table public.group_messages add column if not exists edited_at timestamptz;

create or replace function public.edit_dm_message(message_id uuid, body text)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  msg public.dm_messages;
begin
  if me is null then raise exception 'unauthorized'; end if;
  if body is null or trim(body) = '' then raise exception 'invalid_request'; end if;
  select * into msg from public.dm_messages where id = message_id;
  if msg.id is null then raise exception 'not_found'; end if;
  if msg.from_user <> me then raise exception 'forbidden'; end if;
  if coalesce(msg.kind, 'text') <> 'text' or msg.deleted_for_everyone then raise exception 'not_editable'; end if;
  if msg.created_at < now() - interval '15 minutes' then raise exception 'too_late'; end if;

  update public.dm_messages
    set text = left(trim(body), 1000), edited_at = now()
    where id = message_id
    returning * into msg;
  return msg;
end;
$$;

grant execute on function public.edit_dm_message(uuid, text) to authenticated;

create or replace function public.edit_group_message(message_id uuid, body text)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  msg public.group_messages;
begin
  if me is null then raise exception 'unauthorized'; end if;
  if body is null or trim(body) = '' then raise exception 'invalid_request'; end if;
  select * into msg from public.group_messages where id = message_id;
  if msg.id is null then raise exception 'not_found'; end if;
  if msg.from_user <> me then raise exception 'forbidden'; end if;
  if not public.is_group_member(msg.group_id, me) then raise exception 'not_member'; end if;
  if coalesce(msg.kind, 'text') <> 'text' or msg.deleted_for_everyone then raise exception 'not_editable'; end if;
  if msg.created_at < now() - interval '15 minutes' then raise exception 'too_late'; end if;

  update public.group_messages
    set text = left(trim(body), 1000), edited_at = now()
    where id = message_id
    returning * into msg;
  return msg;
end;
$$;

grant execute on function public.edit_group_message(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) Grupta "goruldu": her uyenin grubu EN SON ne zaman actigi/okudugu.
-- Bir mesaj, last_read_at >= mesajin saati olan uyelerce "goruldu" sayilir.
-- Ayarlar > Gizlilik > "Goruldu Bilgisi" (profiles.read_receipts) kapali
-- olan kullanicinin satiri HIC tutulmaz (varsa silinir).
-- ---------------------------------------------------------------------
create table if not exists public.group_read_state (
  group_id uuid not null references public.group_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

alter table public.group_read_state enable row level security;

drop policy if exists "group_read_state_select_member" on public.group_read_state;
create policy "group_read_state_select_member" on public.group_read_state
  for select using (public.is_group_member(group_id, auth.uid()));

create or replace function public.mark_group_read(gid uuid)
returns timestamptz
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  receipts boolean;
  result timestamptz;
begin
  if me is null then raise exception 'unauthorized'; end if;
  if not public.is_group_member(gid, me) then raise exception 'not_member'; end if;

  select read_receipts into receipts from public.profiles where id = me;
  if receipts is false then
    delete from public.group_read_state where group_id = gid and user_id = me;
    return null;
  end if;

  insert into public.group_read_state (group_id, user_id, last_read_at)
  values (gid, me, now())
  on conflict (group_id, user_id) do update set last_read_at = excluded.last_read_at
  returning last_read_at into result;
  return result;
end;
$$;

grant execute on function public.mark_group_read(uuid) to authenticated;

-- Gruptan cikan/cikarilan uyenin "goruldu" satiri da temizlensin.
create or replace function public.trg_group_member_read_cleanup()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  delete from public.group_read_state where group_id = old.group_id and user_id = old.user_id;
  return null;
end;
$$;

drop trigger if exists group_member_read_cleanup on public.group_members;
create trigger group_member_read_cleanup
  after delete on public.group_members
  for each row execute function public.trg_group_member_read_cleanup();
