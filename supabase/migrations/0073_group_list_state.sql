-- ---------------------------------------------------------------------
-- Mesaj listesinde GRUPLAR da kisi sohbetleri gibi davransin:
--   1) okunmamis mesaj sayisi
--   2) sabitleme
--   3) sessize alma (bildirim gelmez, mesajlar yine gelir)
--
-- Hepsi KISIYE OZEL: sadece benim listemi etkiler, diger uyeler gormez.
-- "Goruldu" icin kullanilan group_read_state'ten AYRI bir tablo, cunku o
-- tablo diger uyelere aciktir ve "Goruldu Bilgisi" kapaliyken satir hic
-- tutulmaz - okunmamis sayisi ise o ayardan bagimsiz calismali.
-- ---------------------------------------------------------------------
create table if not exists public.group_member_state (
  group_id uuid not null references public.group_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  pinned boolean not null default false,
  muted boolean not null default false,
  primary key (group_id, user_id)
);

create index if not exists group_member_state_user_idx on public.group_member_state (user_id);

alter table public.group_member_state enable row level security;

-- Sadece KENDI satirimi okuyabilirim; yazma yalnizca asagidaki fonksiyonlarla.
drop policy if exists "group_member_state_select_own" on public.group_member_state;
create policy "group_member_state_select_own" on public.group_member_state
  for select using (user_id = auth.uid());

-- Mevcut uyeler icin baslangic: su ana kadarki her sey "okunmus" sayilir
-- (yoksa herkesin listesinde eski mesajlar bir anda okunmamis gorunurdu).
insert into public.group_member_state (group_id, user_id, last_seen_at)
select gm.group_id, gm.user_id, now()
from public.group_members gm
on conflict (group_id, user_id) do nothing;

-- Grubu actim / acikken mesaj aldim: okunmamis sayisi sifirlanir.
create or replace function public.mark_group_seen(gid uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'unauthorized'; end if;
  if not public.is_group_member(gid, me) then return; end if;
  insert into public.group_member_state (group_id, user_id, last_seen_at)
  values (gid, me, now())
  on conflict (group_id, user_id) do update set last_seen_at = excluded.last_seen_at;
end;
$$;

create or replace function public.set_group_pinned(gid uuid, p_pinned boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  joined timestamptz;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select joined_at into joined from public.group_members where group_id = gid and user_id = me;
  if joined is null then return; end if;
  insert into public.group_member_state (group_id, user_id, last_seen_at, pinned)
  values (gid, me, joined, coalesce(p_pinned, false))
  on conflict (group_id, user_id) do update set pinned = excluded.pinned;
end;
$$;

create or replace function public.set_group_muted(gid uuid, p_muted boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  joined timestamptz;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select joined_at into joined from public.group_members where group_id = gid and user_id = me;
  if joined is null then return; end if;
  insert into public.group_member_state (group_id, user_id, last_seen_at, muted)
  values (gid, me, joined, coalesce(p_muted, false))
  on conflict (group_id, user_id) do update set muted = excluded.muted;
end;
$$;

-- Uyesi oldugum her grup icin: sabit mi, sessiz mi, kac okunmamis mesaj var.
-- Satiri olmayan (yeni eklendigim) grupta gruba katildigim andan sonrasi sayilir.
-- Kendi mesajlarim, sistem mesajlari ve silinmis mesajlar sayilmaz.
create or replace function public.get_my_group_states()
returns table (group_id uuid, pinned boolean, muted boolean, unread_count integer)
language sql
stable
security definer set search_path = public
as $$
  select
    gm.group_id,
    coalesce(s.pinned, false),
    coalesce(s.muted, false),
    (
      select count(*)::integer
      from public.group_messages m
      where m.group_id = gm.group_id
        and m.created_at > coalesce(s.last_seen_at, gm.joined_at)
        and m.from_user <> gm.user_id
        and m.kind <> 'system'
        and not m.deleted_for_everyone
        and not (gm.user_id = any (m.deleted_for))
    )
  from public.group_members gm
  left join public.group_member_state s on s.group_id = gm.group_id and s.user_id = gm.user_id
  where gm.user_id = auth.uid();
$$;

-- Gruptan cikan/cikarilan uyenin satiri temizlensin (tekrar eklenirse sifirdan baslar).
create or replace function public.trg_group_member_state_cleanup()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  delete from public.group_member_state where group_id = old.group_id and user_id = old.user_id;
  return null;
end;
$$;

drop trigger if exists group_member_state_cleanup on public.group_members;
create trigger group_member_state_cleanup
  after delete on public.group_members
  for each row execute function public.trg_group_member_state_cleanup();

-- Bildirim gonderirken sunucu "bu grubu kimler sessize almis" diye sorar.
-- Bu bilgi uyelere ACIK DEGIL (kimin sessize aldigi ozeldir) - sadece
-- sunucunun gizli anahtari (service_role) okuyabilir.
create or replace function public.group_muted_user_ids_admin(gid uuid)
returns setof uuid
language sql
stable
security definer set search_path = public
as $$
  select user_id from public.group_member_state where group_id = gid and muted;
$$;

revoke all on function public.mark_group_seen(uuid) from public, anon;
revoke all on function public.set_group_pinned(uuid, boolean) from public, anon;
revoke all on function public.set_group_muted(uuid, boolean) from public, anon;
revoke all on function public.get_my_group_states() from public, anon;
grant execute on function public.mark_group_seen(uuid) to authenticated;
grant execute on function public.set_group_pinned(uuid, boolean) to authenticated;
grant execute on function public.set_group_muted(uuid, boolean) to authenticated;
grant execute on function public.get_my_group_states() to authenticated;

revoke all on function public.group_muted_user_ids_admin(uuid) from public, anon, authenticated;
grant execute on function public.group_muted_user_ids_admin(uuid) to service_role;
