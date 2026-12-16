-- Grup sohbetinde BILGILENDIRME mesajlari ("Ali grubu olusturdu", "Ayse
-- gruptan cikarildi", "grup adi degisti" ...). Bunlar group_messages'ta
-- kind='system' satirlari olarak saklanir ki gecmisle birlikte, dogru
-- sirada gelsin.
--
-- Satirlari istemci/sunucu DEGIL, tablolardaki TETIKLEYICILER yazar:
--  - hangi yoldan yapilirsa yapilsin (RPC, ileride eklenecek "gruptan
--    ayril" / "uye ekle") mesaj kendiliginden olusur,
--  - kimse sahte bilgilendirme mesaji uyduramaz (post_group_system_message
--    istemcilere KAPALI).
-- Mesaj yazilamazsa (orn. hesap silinirken) asil islem ASLA engellenmez.

alter table public.group_messages
  add column if not exists system_event text,
  add column if not exists system_target_id uuid,
  add column if not exists system_target_name text,
  add column if not exists system_value text;

alter table public.group_messages drop constraint if exists group_messages_kind_check;
alter table public.group_messages
  add constraint group_messages_kind_check
  check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video', 'contact', 'poll', 'music', 'sticker', 'system'));

-- "text" sutunu eski istemciler / sohbet listesi onizlemesi icin duz bir
-- Turkce ozet tasir; yeni istemci system_event + alanlardan KENDI dilinde
-- yeniden yazar (bkz. GroupChatScreen.tsx systemMessageText).
create or replace function public.post_group_system_message(gid uuid, actor uuid, ev text, target uuid, val text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  actor_name text;
  target_name text;
  body text;
begin
  if gid is null or actor is null then return; end if;
  -- Grup silinirken (uyeler zincirleme silinir) mesaj yazmaya calisma.
  if not exists (select 1 from public.group_conversations where id = gid) then return; end if;

  select coalesce(nullif(trim(name), ''), 'Kullanici') into actor_name from public.profiles where id = actor;
  actor_name := coalesce(actor_name, 'Kullanici');
  if target is not null then
    select coalesce(nullif(trim(name), ''), 'Kullanici') into target_name from public.profiles where id = target;
    target_name := coalesce(target_name, 'Kullanici');
  end if;

  body := case ev
    when 'created' then actor_name || ' grubu oluşturdu'
    when 'renamed' then actor_name || ' grup adını "' || coalesce(val, '') || '" yaptı'
    when 'avatar_changed' then actor_name || ' grup fotoğrafını değiştirdi'
    when 'member_added' then actor_name || ', ' || target_name || ' kişisini ekledi'
    when 'member_joined' then target_name || ' gruba katıldı'
    when 'member_left' then target_name || ' gruptan ayrıldı'
    when 'member_removed' then actor_name || ', ' || target_name || ' kişisini gruptan çıkardı'
    when 'admin_granted' then target_name || ' artık yönetici'
    when 'admin_revoked' then target_name || ' artık yönetici değil'
    else null
  end;
  if body is null then return; end if;

  insert into public.group_messages (group_id, from_user, from_name, text, kind, system_event, system_target_id, system_target_name, system_value)
  values (gid, actor, actor_name, left(body, 1000), 'system', ev, target, target_name, val);
exception when others then
  -- Bilgilendirme mesaji yazilamadi diye asil islem (uye silme, hesap
  -- silme ...) geri alinmasin.
  null;
end;
$$;

revoke all on function public.post_group_system_message(uuid, uuid, text, uuid, text) from public, anon, authenticated;

create or replace function public.trg_group_conversation_system()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.post_group_system_message(new.id, new.created_by, 'created', null, null);
  elsif tg_op = 'UPDATE' then
    if new.name is distinct from old.name then
      perform public.post_group_system_message(new.id, coalesce(auth.uid(), new.created_by), 'renamed', null, new.name);
    end if;
    -- Olusturma sirasinda secilen ilk fotograf icin ayri mesaj yazilmaz.
    if new.avatar_url is distinct from old.avatar_url and new.avatar_url is not null
       and new.created_at < now() - interval '10 seconds' then
      perform public.post_group_system_message(new.id, coalesce(auth.uid(), new.created_by), 'avatar_changed', null, null);
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.trg_group_member_system()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  actor uuid;
  fresh boolean;
begin
  if tg_op = 'INSERT' then
    -- Grup olusturulurken eklenen ilk uyeler icin tek tek mesaj YAZILMAZ
    -- ("grubu olusturdu" yeterli).
    select (created_at > now() - interval '10 seconds') into fresh from public.group_conversations where id = new.group_id;
    if coalesce(fresh, true) then return null; end if;
    actor := coalesce(auth.uid(), new.user_id);
    perform public.post_group_system_message(new.group_id, actor, case when actor = new.user_id then 'member_joined' else 'member_added' end, new.user_id, null);
  elsif tg_op = 'DELETE' then
    actor := coalesce(auth.uid(), old.user_id);
    perform public.post_group_system_message(old.group_id, actor, case when actor = old.user_id then 'member_left' else 'member_removed' end, old.user_id, null);
  elsif tg_op = 'UPDATE' then
    if new.is_admin is distinct from old.is_admin then
      perform public.post_group_system_message(new.group_id, coalesce(auth.uid(), new.user_id), case when new.is_admin then 'admin_granted' else 'admin_revoked' end, new.user_id, null);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists group_conversation_system on public.group_conversations;
create trigger group_conversation_system
  after insert or update on public.group_conversations
  for each row execute function public.trg_group_conversation_system();

drop trigger if exists group_member_system on public.group_members;
create trigger group_member_system
  after insert or delete or update on public.group_members
  for each row execute function public.trg_group_member_system();
