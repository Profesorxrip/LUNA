-- LUNA parca 3/3 (0060-0077). SIRAYLA calistirin: once 1, sonra 2, sonra 3.
-- Tamamini yapistirip Run. Hata olursa bu parca hicbir sey degistirmez.
begin;
-- ===================== 0060_notification_prefs.sql =====================
-- ---------------------------------------------------------------------
-- Bildirim ayarlari artik GERCEK: Ayarlar > Bildirimler ekranindaki
-- anahtarlar eskiden sadece telefonda tutuluyordu ve sunucu push
-- gonderirken onlara HIC bakmiyordu. Artik:
--   * tercihler profiles.notification_prefs'te tutulur
--     ({"messages": false, ...} - olmayan anahtar = ACIK),
--   * sunucu push gondermeden once get_push_tokens_for_notification ile
--     kategori kapaliysa HIC token almaz,
--   * DM'i "Sessize Al"inmis bir sohbetten (dm_read_state.muted) gelen
--     mesajlar icin de push gonderilmez.
-- ---------------------------------------------------------------------

alter table public.profiles
  add column if not exists notification_prefs jsonb not null default '{}'::jsonb;

-- p_category:
--   'friendRequests' | 'roomInvites' | 'postActivity' | 'announcements' | 'calls'
--   'dm'    -> "messages" ayari + o DM sohbeti sessizdeyse gonderme
--   'group' -> "messages" ayari
--   null    -> her zaman
create or replace function public.get_push_tokens_for_notification(target uuid, p_category text)
returns setof text
language plpgsql
security definer set search_path = public
stable
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  related boolean;
  prefs jsonb;
  pref_key text;
begin
  if me is null or target is null or me = target then return; end if;
  a := least(me, target); b := greatest(me, target);
  -- get_push_tokens_for_user (0001) ile AYNI iliski kurali + ayni grupta
  -- olmak (grup mesaji bildirimi icin).
  related := exists(select 1 from public.friendships where user_a = a and user_b = b)
    or exists(
      select 1 from public.friend_requests
      where (from_user = me and to_user = target) or (from_user = target and to_user = me)
    )
    or exists(select 1 from public.dm_conversations where user_a = a and user_b = b)
    or exists(
      select 1 from public.group_members gm1
      join public.group_members gm2 on gm2.group_id = gm1.group_id
      where gm1.user_id = me and gm2.user_id = target
    );
  if not related then return; end if;

  if p_category is not null then
    pref_key := case when p_category in ('dm', 'group') then 'messages' else p_category end;
    select notification_prefs into prefs from public.profiles where id = target;
    if coalesce(prefs ->> pref_key, 'true') = 'false' then return; end if;
  end if;

  if p_category = 'dm' and exists(
    select 1 from public.dm_conversations c
    join public.dm_read_state rs on rs.conversation_id = c.id and rs.user_id = target
    where c.user_a = a and c.user_b = b and rs.muted
  ) then
    return;
  end if;

  return query select token from public.push_tokens where user_id = target;
end;
$$;

revoke all on function public.get_push_tokens_for_notification(uuid, text) from public;
grant execute on function public.get_push_tokens_for_notification(uuid, text) to authenticated;


-- ===================== 0061_account_delete_storage.sql =====================
-- ---------------------------------------------------------------------
-- Hesap silinirken kullanicinin YUKLEDIGI dosyalar da silinsin diye
-- (bkz. server/src/index.ts "account:delete" -> purgeUserStorage).
-- Diger kovalarda (avatars, gallery, post-images, banners) sahibin kendi
-- klasorunu silme izni zaten vardi; chat-media'da yoktu.
-- ---------------------------------------------------------------------
drop policy if exists "chat_media_owner_delete" on storage.objects;
create policy "chat_media_owner_delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text
  );


-- ===================== 0062_privacy_controls.sql =====================
-- ---------------------------------------------------------------------
-- Ayarlar > Gizlilik sayfasindaki yeni tercihler:
--   * message_restriction : bana KIM MESAJ (DM) atabilir
--   * call_restriction    : beni KIM ARAYABILIR (sesli/goruntulu)
--   * read_receipts       : mesaji okudugumda karsi tarafa "goruldu" gitsin mi
-- Ucunde de deger: 'everyone' | 'friends' | 'none' (read_receipts: boolean).
--
-- Eskiden DM izni "Davetleri Kisitla" (invite_restriction) ile AYNI
-- ayardi. Artik ayri: invite_restriction sadece arkadaslik istegi ve oda
-- davetini, message_restriction sadece DM'i belirler.
-- ---------------------------------------------------------------------

alter table public.profiles
  add column if not exists message_restriction text not null default 'everyone'
    check (message_restriction in ('everyone', 'friends', 'none')),
  add column if not exists call_restriction text not null default 'everyone'
    check (call_restriction in ('everyone', 'friends', 'none')),
  add column if not exists read_receipts boolean not null default true;

-- Davranis degismesin: su ana kadar DM'i "Davetleri Kisitla" ile kisitlamis
-- olan herkesin mesaj izni AYNI degerle baslar. Sadece bir kez calisir
-- (ikinci calistirmada kullanicinin sonradan sectigi degeri ezmesin diye
-- sadece hala varsayilanda olanlara dokunur).
update public.profiles
set message_restriction = invite_restriction
where invite_restriction <> 'everyone' and message_restriction = 'everyone';

-- Butun DM gonderme fonksiyonlari (send_dm, send_dm_image, send_dm_voice,
-- ...) hedefin iznini AYNI satirla okuyor:
--   select invite_restriction into target_restriction from public.profiles where id = to_user;
-- Hepsini tek tek yeniden yazmak yerine, veritabanindaki GUNCEL tanimlarini
-- alip sadece bu satirdaki sutun adini degistirerek yeniden olusturuyoruz.
-- send_friend_request'e DOKUNULMAZ (o invite_restriction'da kalmali).
do $$
declare
  fn record;
  def text;
begin
  for fn in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'send\_dm%'
      and p.prosrc like '%select invite_restriction into target_restriction%'
  loop
    def := pg_get_functiondef(fn.oid);
    def := replace(
      def,
      'select invite_restriction into target_restriction',
      'select message_restriction into target_restriction'
    );
    execute def;
  end loop;
end;
$$;


-- ===================== 0063_room_defaults.sql =====================
-- Ayarlar > Oda Ayarlari: kullanicinin KENDI actigi odalarin baslangic
-- degerleri (gizlilik, kontrol modu, sesli sohbet acik/kapali). Bos (null)
-- ise eski davranis: herkese acik + lider kontrolu + sesli sohbet kapali.
-- "Sohbeti cevir" icin zaten default_auto_translate, "yetiskin icerigini
-- gizle" icin hide_adult_content sutunu var; ses seviyeleri cihazda durur.
alter table public.profiles
  add column if not exists room_defaults jsonb;


-- ===================== 0064_quiet_hours.sql =====================
-- ---------------------------------------------------------------------
-- Rahatsiz etme saatleri: Ayarlar > Bildirimler'de secilen saat araliginda
-- HICBIR bildirim (mesaj, arama, davet...) gonderilmez. Ayar
-- profiles.notification_prefs icinde durur:
--   "quietHours": {"enabled": true, "start": "23:00", "end": "08:00",
--                  "tz": "Europe/Istanbul"}
-- Saat, kullanicinin KENDI saat dilimine gore hesaplanir. Aralik gece
-- yarisini asabilir (23:00 -> 08:00). 0060'taki fonksiyonun aynisi + bu
-- kontrol.
-- ---------------------------------------------------------------------
create or replace function public.get_push_tokens_for_notification(target uuid, p_category text)
returns setof text
language plpgsql
security definer set search_path = public
stable
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  related boolean;
  prefs jsonb;
  pref_key text;
  qh jsonb;
  local_t time;
  qs time;
  qe time;
begin
  if me is null or target is null or me = target then return; end if;
  a := least(me, target); b := greatest(me, target);
  related := exists(select 1 from public.friendships where user_a = a and user_b = b)
    or exists(
      select 1 from public.friend_requests
      where (from_user = me and to_user = target) or (from_user = target and to_user = me)
    )
    or exists(select 1 from public.dm_conversations where user_a = a and user_b = b)
    or exists(
      select 1 from public.group_members gm1
      join public.group_members gm2 on gm2.group_id = gm1.group_id
      where gm1.user_id = me and gm2.user_id = target
    );
  if not related then return; end if;

  select notification_prefs into prefs from public.profiles where id = target;

  if p_category is not null then
    pref_key := case when p_category in ('dm', 'group') then 'messages' else p_category end;
    if coalesce(prefs ->> pref_key, 'true') = 'false' then return; end if;
  end if;

  qh := prefs -> 'quietHours';
  if qh is not null and coalesce(qh ->> 'enabled', 'false') = 'true' then
    -- Bozuk bir saat / saat dilimi kaydi bildirimi ENGELLEMESIN: hata
    -- olursa rahatsiz etme saatleri yok sayilir.
    begin
      local_t := (now() at time zone coalesce(qh ->> 'tz', 'UTC'))::time;
      qs := (qh ->> 'start')::time;
      qe := (qh ->> 'end')::time;
      if (qs < qe and local_t >= qs and local_t < qe)
         or (qs > qe and (local_t >= qs or local_t < qe)) then
        return;
      end if;
    exception when others then
      null;
    end;
  end if;

  if p_category = 'dm' and exists(
    select 1 from public.dm_conversations c
    join public.dm_read_state rs on rs.conversation_id = c.id and rs.user_id = target
    where c.user_a = a and c.user_b = b and rs.muted
  ) then
    return;
  end if;

  return query select token from public.push_tokens where user_id = target;
end;
$$;

revoke all on function public.get_push_tokens_for_notification(uuid, text) from public;
grant execute on function public.get_push_tokens_for_notification(uuid, text) to authenticated;


-- ===================== 0065_message_reactions.sql =====================
-- Mesaj tepkileri KALICI: eskiden DM ve grup tepkileri sunucuda hic
-- tutulmuyor, sadece o an cevrimici olan tarafa anlik iletiliyordu
-- (sohbetten cikip girince kayboluyor, cevrimdisi olan hic gormuyordu).
-- Artik her kullanicinin her mesaja verdigi TEK tepki burada saklanir
-- (ayni kisi ikinci kez tepki verirse eskisinin yerine gecer, emoji null
-- gelirse tepki geri alinir). Anket oylariyla (dm_poll_votes /
-- group_poll_votes) AYNI desen: tablo + sadece ilgililerin okuyabildigi
-- RLS + yazmayi yapan security definer RPC (dogrudan insert/update YOK).

create table if not exists public.dm_message_reactions (
  message_id uuid not null references public.dm_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.dm_message_reactions enable row level security;

drop policy if exists "dm_message_reactions_select_involved" on public.dm_message_reactions;
create policy "dm_message_reactions_select_involved" on public.dm_message_reactions
  for select using (
    exists (
      select 1 from public.dm_messages m
      join public.dm_conversations c on c.id = m.conversation_id
      where m.id = dm_message_reactions.message_id and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
  );

create table if not exists public.group_message_reactions (
  message_id uuid not null references public.group_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.group_message_reactions enable row level security;

drop policy if exists "group_message_reactions_select_member" on public.group_message_reactions;
create policy "group_message_reactions_select_member" on public.group_message_reactions
  for select using (
    exists (
      select 1 from public.group_messages m
      where m.id = group_message_reactions.message_id and public.is_group_member(m.group_id, auth.uid())
    )
  );

-- DM: tepki ver / degistir / geri al (new_emoji null = geri al). Sadece
-- konusmanin iki tarafindan biri cagirabilir.
create or replace function public.set_dm_reaction(target_message uuid, new_emoji text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or target_message is null then
    raise exception 'invalid_request';
  end if;
  if not exists (
    select 1 from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = target_message and (c.user_a = me or c.user_b = me)
  ) then
    raise exception 'not_allowed';
  end if;

  if new_emoji is null or new_emoji = '' then
    delete from public.dm_message_reactions where message_id = target_message and user_id = me;
  else
    insert into public.dm_message_reactions (message_id, user_id, emoji)
    values (target_message, me, new_emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  return true;
end;
$$;

-- Grup: ayni mantik, sadece grup uyesi cagirabilir.
create or replace function public.set_group_reaction(target_message uuid, new_emoji text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or target_message is null then
    raise exception 'invalid_request';
  end if;
  if not exists (
    select 1 from public.group_messages m
    where m.id = target_message and public.is_group_member(m.group_id, me)
  ) then
    raise exception 'not_allowed';
  end if;

  if new_emoji is null or new_emoji = '' then
    delete from public.group_message_reactions where message_id = target_message and user_id = me;
  else
    insert into public.group_message_reactions (message_id, user_id, emoji)
    values (target_message, me, new_emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  return true;
end;
$$;

revoke all on function public.set_dm_reaction(uuid, text) from public;
revoke all on function public.set_group_reaction(uuid, text) from public;
grant execute on function public.set_dm_reaction(uuid, text) to authenticated;
grant execute on function public.set_group_reaction(uuid, text) to authenticated;


-- ===================== 0066_group_system_messages.sql =====================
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


-- ===================== 0067_presence.sql =====================
-- "Cevrimici / son gorulme" (kisi mesaji basliginda).
--
-- Son gorulme zamani profiles'ta DEGIL ayri bir tabloda tutulur: profiles
-- baskalari tarafindan dogrudan okunabildigi icin oraya yazilsaydi "Son
-- gorulmemi gizle" diyen birinin zamani yine de okunabilirdi. user_presence
-- tablosunda HICBIR okuma izni yok - sadece asagidaki fonksiyonlar erisir.
--
-- Gizlilik: YENI bir ayar yok - var olan Ayarlar > Gizlilik > "Cevrimici
-- Durumu" (profiles.stat_visibility.onlineStatus) kullanilir. Kapaliysa son
-- gorulme de gizlenir. WhatsApp'taki gibi karsilikli: ben gizlediysem
-- baskalarininkini de goremem. Engellesilmisse de gorunmez.

create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

alter table public.user_presence enable row level security;

-- Sunucu, kullanicinin baglantisi koptugunda (kullanicinin kendi
-- oturumuyla) cagirir.
create or replace function public.touch_last_seen()
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return; end if;
  insert into public.user_presence (user_id, last_seen_at) values (me, now())
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at;
end;
$$;

-- visible=false: gosterilmemeli (gizlilik / engel). visible=true ve
-- last_seen_at null: hic kayit yok (henuz hic cikis yapmamis).
create or replace function public.get_presence(target uuid)
returns table (visible boolean, last_seen_at timestamptz)
language plpgsql
stable
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine boolean;
  theirs boolean;
begin
  if me is null or target is null then
    raise exception 'invalid_request';
  end if;
  select (p.stat_visibility->>'onlineStatus') is distinct from 'false' into mine from public.profiles p where p.id = me;
  select (p.stat_visibility->>'onlineStatus') is distinct from 'false' into theirs from public.profiles p where p.id = target;
  if not coalesce(mine, false) or not coalesce(theirs, false) or public.is_blocked_either(me, target) then
    return query select false, null::timestamptz;
    return;
  end if;
  return query select true, (select up.last_seen_at from public.user_presence up where up.user_id = target);
end;
$$;

revoke all on function public.touch_last_seen() from public, anon;
revoke all on function public.get_presence(uuid) from public, anon;
grant execute on function public.touch_last_seen() to authenticated;
grant execute on function public.get_presence(uuid) to authenticated;


-- ===================== 0068_group_leave_add_edit_read.sql =====================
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


-- ===================== 0069_security_hardening.sql =====================
-- ---------------------------------------------------------------------
-- Guvenlik sikilastirmasi (denetim listesi B grubu: 8, 11, 12, 13, 15, 16).
-- Tek seferde, bastan sona calistirilir. Tekrar calistirilmasi zararsizdir.
-- ---------------------------------------------------------------------

-- =====================================================================
-- 8) Sohbet medyasi: klasor LISTELEME kapatilir.
-- Eskiden "chat_media_public_read" herkesin butun dosyalari listelemesine
-- izin veriyordu (kim kime ne gondermis, dosya adlariyla birlikte). Kova
-- hala "public" oldugu icin bir dosyanin TAM adresini bilen onu acabilir
-- (uygulama mesajlardaki fotograflari boyle gosteriyor) ama artik kimse
-- baskasinin dosya adlarini ogrenemez. Sahibi kendi klasorunu listeleyebilir
-- (hesap silme - bkz. 0061 - bunu kullaniyor).
-- =====================================================================
drop policy if exists "chat_media_public_read" on storage.objects;
drop policy if exists "chat_media_owner_read" on storage.objects;
create policy "chat_media_owner_read" on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- =====================================================================
-- 12) Kullanici kendi satirinda KORUNAN alanlari degistiremez.
-- "profiles_update_own" satirin tamamini guncellemeye izin veriyordu -
-- biri dogrudan veritabanina istek atip is_premium = true yapabiliyordu.
-- Uygulamadan (anon/authenticated rolunden) gelen guncellemelerde bu
-- alanlar sessizce eski degerinde birakilir. Sunucu anahtari (service_role)
-- ve veritabani fonksiyonlari etkilenmez.
-- =====================================================================
create or replace function public.profiles_protect_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.id := old.id;
    new.created_at := old.created_at;
    new.is_premium := old.is_premium;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_columns on public.profiles;
create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute procedure public.profiles_protect_columns();

-- Ayni kural yeni satir eklerken de: kimse kendini Premium olarak ekleyemez.
create or replace function public.profiles_protect_insert()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.is_premium := false;
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_insert on public.profiles;
create trigger profiles_protect_insert
  before insert on public.profiles
  for each row execute procedure public.profiles_protect_insert();

-- =====================================================================
-- 13) Yeni hesabin ismi artik e-postanin bas kismi OLMAZ (e-posta adresinin
-- bir parcasi herkese gorunuyordu). Kullanici ismini profil ekraninda secer.
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, 'Kullanici')
  on conflict (id) do nothing;
  return new;
end;
$$;

-- =====================================================================
-- 16) Engelleme: engellenen kisi, engelleyenin profilini / gonderilerini /
-- galerisini / gecmisini / istatistiklerini goremez.
-- =====================================================================

-- "owner" beni (auth.uid()) engellemis mi? blocks tablosunu sadece
-- engelleyen okuyabildigi icin SECURITY DEFINER.
create or replace function public.has_blocked_me(owner uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.blocks where blocker = owner and blocked = auth.uid()
  );
$$;

revoke all on function public.has_blocked_me(uuid) from public;
grant execute on function public.has_blocked_me(uuid) to anon, authenticated;

-- Profil satiri: beni engelleyen kisinin profili bana hic donmez.
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles
  for select using (id = auth.uid() or not public.has_blocked_me(id));

-- Gonderiler, gecmis, begenilenler: hepsi can_view_section'dan geciyor
-- (bkz. 0028, 0029, 0059) - arada engelleme varsa (iki yonde de) gorunmez.
create or replace function public.can_view_section(owner uuid, visibility text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() = owner then true
    when public.is_blocked_either(auth.uid(), owner) then false
    when visibility = 'public' then true
    when visibility = 'friends' then public.is_friend_of(auth.uid(), owner)
    else false
  end;
$$;

-- Galeri fotograflari.
drop policy if exists "gallery_photos_select" on public.gallery_photos;
create policy "gallery_photos_select" on public.gallery_photos
  for select using (
    user_id = auth.uid()
    or (
      not public.is_blocked_either(auth.uid(), user_id)
      and exists (select 1 from public.profiles p where p.id = gallery_photos.user_id and p.gallery_visible)
    )
  );

-- =====================================================================
-- 15a) Izleme istatistikleri artik sahibinin gizlilik secimine
-- (profiles.stat_visibility) ve engellemeye bakar. Eskiden gizleme sadece
-- ekranda yapiliyordu; gercek sayilar herkese donuyordu.
-- =====================================================================
create or replace function public.can_view_stat(target uuid, stat_key text)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select case
    when auth.uid() = target then true
    when public.is_blocked_either(auth.uid(), target) then false
    else coalesce(
      (select coalesce(stat_visibility ->> stat_key, 'true') <> 'false' from public.profiles where id = target),
      false
    )
  end;
$$;

revoke all on function public.can_view_stat(uuid, text) from public;
grant execute on function public.can_view_stat(uuid, text) to anon, authenticated;

create or replace function public.get_user_activity_stats(target uuid, days integer default null)
returns table (
  total_hours numeric,
  longest_session_hours numeric,
  biggest_room integer,
  daily jsonb
)
language sql
security definer set search_path = public
stable
as $$
  with sessions as (
    select
      event_type,
      created_at,
      participant_count,
      lead(event_type) over (order by created_at) as next_type,
      lead(created_at) over (order by created_at) as next_at
    from public.room_events
    where user_id = target
  ),
  durations as (
    select
      created_at as started_at,
      extract(epoch from (next_at - created_at)) / 3600.0 as hours,
      participant_count
    from sessions
    where event_type in ('create', 'join') and next_type = 'leave'
  )
  select
    case when public.can_view_stat(target, 'totalHours')
      then coalesce((select sum(hours) from durations), 0) else 0 end,
    case when public.can_view_stat(target, 'longestSession')
      then coalesce((select max(hours) from durations), 0) else 0 end,
    case when public.can_view_stat(target, 'biggestRoom')
      then coalesce((select max(participant_count) from durations), 0) else 0 end,
    case when public.can_view_stat(target, 'activityChart') then
      coalesce(
        (
          select jsonb_object_agg(day, total)
          from (
            select to_char(started_at, 'YYYY-MM-DD') as day, round(sum(hours)::numeric, 1) as total
            from durations
            where days is null or started_at > now() - (days || ' days')::interval
            group by day
          ) d
        ),
        '{}'::jsonb
      )
    else '{}'::jsonb end;
$$;

create or replace function public.get_user_platform_stats(target uuid)
returns table (platform text, hours numeric)
language sql
security definer set search_path = public
stable
as $$
  with sessions as (
    select
      event_type,
      created_at,
      media_type,
      media_url,
      lead(event_type) over (order by created_at) as next_type,
      lead(created_at) over (order by created_at) as next_at
    from public.room_events
    where user_id = target
      and public.can_view_stat(target, 'totalHours')
  ),
  durations as (
    select
      extract(epoch from (next_at - created_at)) / 3600.0 as hours,
      case
        when media_type = 'youtube' then 'youtube'
        when media_url ilike '%netflix.com%' then 'netflix'
        when media_url ilike '%primevideo.com%' then 'prime'
        when media_url ilike '%disneyplus.com%' then 'disney'
        when media_url ilike '%max.com%' then 'hbomax'
        when media_url ilike '%twitch.tv%' then 'twitch'
        when media_url ilike '%spotify.com%' then 'spotify'
        when media_url ilike '%x.com%' then 'x'
        when media_url ilike '%drive.google.com%' then 'drive'
        when media_url ilike '%icloud.com%' then 'icloud'
        else 'other'
      end as platform
    from sessions
    where event_type in ('create', 'join') and next_type = 'leave'
  )
  select platform, round(sum(hours)::numeric, 1) as hours
  from durations
  group by platform
  having sum(hours) > 0
  order by hours desc;
$$;

create or replace function public.get_friend_count(target uuid)
returns integer
language sql
security definer set search_path = public
stable
as $$
  select case when public.can_view_stat(target, 'friends')
    then (select count(*)::integer from public.friendships where user_a = target or user_b = target)
    else 0 end;
$$;

-- =====================================================================
-- 15b) Ozel ayar sutunlari (il, bildirim tercihleri + rahatsiz etme
-- saatleri, oda varsayilanlari) artik profiles tablosundan DOGRUDAN
-- okunamaz - herkes herkesinkini okuyabiliyordu. Sahibi kendi degerlerini
-- get_my_private_settings() ile okur. YAZMA degismedi (kendi satirini
-- guncelleme izni duruyor).
--
-- DIKKAT (sonraki migration'lar icin): profiles'a YENI sutun eklenince
-- herkese acik olacaksa sonuna su satir eklenmeli:
--   select public.refresh_profile_column_grants();
-- =====================================================================
create or replace function public.refresh_profile_column_grants()
returns void
language plpgsql
as $$
declare
  c record;
begin
  revoke select on public.profiles from anon, authenticated;
  for c in
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name not in ('city', 'notification_prefs', 'room_defaults')
  loop
    execute format('grant select (%I) on public.profiles to anon, authenticated', c.column_name);
  end loop;
end;
$$;

revoke all on function public.refresh_profile_column_grants() from public, anon, authenticated;
select public.refresh_profile_column_grants();

create or replace function public.get_my_private_settings()
returns jsonb
language sql
stable
security definer set search_path = public
as $$
  select jsonb_build_object(
    'city', p.city,
    'notification_prefs', p.notification_prefs,
    'room_defaults', p.room_defaults
  )
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.get_my_private_settings() from public;
grant execute on function public.get_my_private_settings() to authenticated;

-- =====================================================================
-- 11) Bildirim anahtarlari (push token) icin SADECE sunucunun cagirabildigi
-- fonksiyon. Eskisi (get_push_tokens_for_notification) kullanicinin kendi
-- oturumuyla cagriliyordu - biri arkadaslik istegi atip sonra bu fonksiyonu
-- elle cagirarak karsi tarafin anahtarini alabiliyor, ona istedigi
-- bildirimi gonderebiliyordu. Bu yeni fonksiyon yalnizca service_role
-- (sunucudaki gizli anahtar) ile calisir; kurallar 0064 ile AYNI.
-- Eski fonksiyonlar 0070'te kapatilir (once sunucuya anahtar eklenmeli).
-- =====================================================================
create or replace function public.get_push_tokens_for_notification_admin(p_sender uuid, target uuid, p_category text)
returns setof text
language plpgsql
security definer set search_path = public
stable
as $$
declare
  me uuid := p_sender;
  a uuid; b uuid;
  related boolean;
  prefs jsonb;
  pref_key text;
  qh jsonb;
  local_t time;
  qs time;
  qe time;
begin
  if me is null or target is null or me = target then return; end if;
  a := least(me, target); b := greatest(me, target);
  related := exists(select 1 from public.friendships where user_a = a and user_b = b)
    or exists(
      select 1 from public.friend_requests
      where (from_user = me and to_user = target) or (from_user = target and to_user = me)
    )
    or exists(select 1 from public.dm_conversations where user_a = a and user_b = b)
    or exists(
      select 1 from public.group_members gm1
      join public.group_members gm2 on gm2.group_id = gm1.group_id
      where gm1.user_id = me and gm2.user_id = target
    );
  if not related then return; end if;

  select notification_prefs into prefs from public.profiles where id = target;

  if p_category is not null then
    pref_key := case when p_category in ('dm', 'group') then 'messages' else p_category end;
    if coalesce(prefs ->> pref_key, 'true') = 'false' then return; end if;
  end if;

  qh := prefs -> 'quietHours';
  if qh is not null and coalesce(qh ->> 'enabled', 'false') = 'true' then
    begin
      local_t := (now() at time zone coalesce(qh ->> 'tz', 'UTC'))::time;
      qs := (qh ->> 'start')::time;
      qe := (qh ->> 'end')::time;
      if (qs < qe and local_t >= qs and local_t < qe)
         or (qs > qe and (local_t >= qs or local_t < qe)) then
        return;
      end if;
    exception when others then
      null;
    end;
  end if;

  if p_category = 'dm' and exists(
    select 1 from public.dm_conversations c
    join public.dm_read_state rs on rs.conversation_id = c.id and rs.user_id = target
    where c.user_a = a and c.user_b = b and rs.muted
  ) then
    return;
  end if;

  return query select token from public.push_tokens where user_id = target;
end;
$$;

revoke all on function public.get_push_tokens_for_notification_admin(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.get_push_tokens_for_notification_admin(uuid, uuid, text) to service_role;


-- ===================== 0071_birthday_visibility.sql =====================
-- ---------------------------------------------------------------------
-- Dogum gununu KIM GOREBILIR: Genel / Arkadaslar / Sadece ben.
-- Profili Duzenle'deki secim eskiden hicbir yere kaydedilmiyordu ve dogum
-- gunu herkese acikti (denetim listesi madde 15). 0069'dan SONRA calistirilir.
-- Varsayilan 'public': kimsenin mevcut gorunumu kendiliginden degismez.
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists birthday_visibility text not null default 'public'
    check (birthday_visibility in ('public', 'private', 'friends'));

-- Dogum gunu artik tablodan DOGRUDAN okunamaz (ozel sutunlar listesine
-- eklendi); yeni birthday_visibility sutunu ise herkese acik okunur.
create or replace function public.refresh_profile_column_grants()
returns void
language plpgsql
as $$
declare
  c record;
begin
  revoke select on public.profiles from anon, authenticated;
  for c in
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name not in ('city', 'notification_prefs', 'room_defaults', 'birthday')
  loop
    execute format('grant select (%I) on public.profiles to anon, authenticated', c.column_name);
  end loop;
end;
$$;

revoke all on function public.refresh_profile_column_grants() from public, anon, authenticated;
select public.refresh_profile_column_grants();

-- Sahibi kendi dogum gununu buradan okur.
create or replace function public.get_my_private_settings()
returns jsonb
language sql
stable
security definer set search_path = public
as $$
  select jsonb_build_object(
    'city', p.city,
    'notification_prefs', p.notification_prefs,
    'room_defaults', p.room_defaults,
    'birthday', p.birthday
  )
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.get_my_private_settings() from public;
grant execute on function public.get_my_private_settings() to authenticated;

-- Baskasinin dogum gunu: sadece sahibinin sectigi gorunurluk izin veriyorsa
-- (ve arada engelleme yoksa - can_view_section buna da bakar).
create or replace function public.get_profile_birthday(target uuid)
returns text
language sql
stable
security definer set search_path = public
as $$
  select case when public.can_view_section(p.id, p.birthday_visibility) then p.birthday else null end
  from public.profiles p
  where p.id = target;
$$;

revoke all on function public.get_profile_birthday(uuid) from public;
grant execute on function public.get_profile_birthday(uuid) to anon, authenticated;


-- ===================== 0072_reports_moderation.sql =====================
-- ---------------------------------------------------------------------
-- Sikayetler ve yonetim (denetim listesi: "sikayetler kimseye ulasmiyor").
--   * Sikayete sebep (kategori), nerede oldugu ve KANIT (mesajin kopyasi)
--     eklenir.
--   * Her sikayetin durumu vardir: new (yeni) / reviewing (inceleniyor) /
--     closed (kapatildi) + yoneticinin notu.
--   * Yonetici hesabi (profiles.is_admin) sikayetleri listeler, kapatir ve
--     bir hesabi uygulamadan uzaklastirabilir (profiles.banned_at).
-- 0069 ve 0071'den SONRA calistirilir.
--
-- BIR HESABI YONETICI YAPMAK (Supabase > SQL Editor'de, kendi e-postanla):
--   update public.profiles set is_admin = true
--   where id = (select id from auth.users where email = 'SENIN@EPOSTAN.com');
-- ---------------------------------------------------------------------

alter table public.reports
  add column if not exists category text not null default 'other'
    check (category in ('harassment', 'spam', 'inappropriate', 'fakeAccount', 'other')),
  add column if not exists context_type text,
  add column if not exists context_id text,
  add column if not exists evidence jsonb,
  add column if not exists status text not null default 'new'
    check (status in ('new', 'reviewing', 'closed')),
  add column if not exists resolution_note text,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null,
  add column if not exists resolved_at timestamptz;

create index if not exists reports_status_idx on public.reports (status, created_at desc);

alter table public.profiles
  add column if not exists is_admin boolean not null default false,
  add column if not exists banned_at timestamptz,
  add column if not exists ban_reason text;

-- Yeni sutunlar herkese acik okunur (bkz. 0069 refresh_profile_column_grants).
select public.refresh_profile_column_grants();

-- Kullanici bu alanlari KENDISI degistiremez (0069'daki korumanin genislemesi).
create or replace function public.profiles_protect_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.id := old.id;
    new.created_at := old.created_at;
    new.is_premium := old.is_premium;
    new.is_admin := old.is_admin;
    new.banned_at := old.banned_at;
    new.ban_reason := old.ban_reason;
  end if;
  return new;
end;
$$;

create or replace function public.profiles_protect_insert()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.is_premium := false;
    new.created_at := now();
    new.is_admin := false;
    new.banned_at := null;
    new.ban_reason := null;
  end if;
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.is_user_banned(p_user uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce((select banned_at is not null from public.profiles where id = p_user), false);
$$;

revoke all on function public.is_user_banned(uuid) from public;
grant execute on function public.is_user_banned(uuid) to anon, authenticated;

-- Uzaklastirilan hesap gonderi / galeri fotografi ekleyemez (sohbet, oda ve
-- arama zaten sunucudan gecer; sunucu uzaklastirilan hesabi iceri almaz).
drop policy if exists "posts_not_banned" on public.posts;
create policy "posts_not_banned" on public.posts
  as restrictive for insert with check (not public.is_user_banned(auth.uid()));

drop policy if exists "gallery_photos_not_banned" on public.gallery_photos;
create policy "gallery_photos_not_banned" on public.gallery_photos
  as restrictive for insert with check (not public.is_user_banned(auth.uid()));

-- ---------------------------------------------------------------------
-- Sikayet gonder (yeni). Kisi/grup MESAJI sikayetinde mesajin metni
-- veritabanindan (sikayet eden o mesaji gorebiliyorsa) KENDISI alinir -
-- uydurulamaz. Oda mesajlari veritabaninda durmadigi icin kaniti sunucu
-- (p_evidence) ekler.
-- ---------------------------------------------------------------------
create or replace function public.submit_report_v2(
  p_target_user uuid default null,
  p_category text default 'other',
  p_details text default '',
  p_context_type text default null,
  p_context_id text default null,
  p_evidence jsonb default null
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_category text := case when p_category in ('harassment', 'spam', 'inappropriate', 'fakeAccount', 'other') then p_category else 'other' end;
  v_details text := left(trim(coalesce(p_details, '')), 500);
  v_evidence jsonb := p_evidence;
  v_target uuid := p_target_user;
  v_msg_id uuid;
  v_id uuid;
  r record;
begin
  if me is null then raise exception 'invalid_request'; end if;
  if v_evidence is not null and length(v_evidence::text) > 6000 then v_evidence := null; end if;

  if p_context_type in ('dm_message', 'group_message') then
    begin
      v_msg_id := p_context_id::uuid;
    exception when others then
      v_msg_id := null;
    end;
  end if;

  if p_context_type = 'dm_message' and v_msg_id is not null then
    select m.from_user, m.from_name, m.text, m.created_at into r
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = v_msg_id and (c.user_a = me or c.user_b = me);
    if found then
      v_evidence := jsonb_build_object('verified', true, 'fromUser', r.from_user, 'fromName', r.from_name, 'text', r.text, 'sentAt', r.created_at);
      v_target := coalesce(v_target, r.from_user);
    end if;
  elsif p_context_type = 'group_message' and v_msg_id is not null then
    select m.from_user, m.from_name, m.text, m.created_at, m.group_id into r
    from public.group_messages m
    where m.id = v_msg_id
      and exists (select 1 from public.group_members gm where gm.group_id = m.group_id and gm.user_id = me);
    if found then
      v_evidence := jsonb_build_object('verified', true, 'fromUser', r.from_user, 'fromName', r.from_name, 'text', r.text, 'sentAt', r.created_at, 'groupId', r.group_id);
      v_target := coalesce(v_target, r.from_user);
    end if;
  end if;

  insert into public.reports (reporter, target_user, reason, category, context_type, context_id, evidence)
  values (
    me, v_target,
    case when v_details = '' then v_category else v_details end,
    v_category, left(p_context_type, 40), left(p_context_id, 200), v_evidence
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_report_v2(uuid, text, text, text, text, jsonb) from public;
grant execute on function public.submit_report_v2(uuid, text, text, text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- Yonetici fonksiyonlari - hepsi cagiran yonetici degilse hata verir.
-- ---------------------------------------------------------------------
create or replace function public.admin_list_reports(p_status text default 'new', p_limit integer default 100)
returns table (
  id uuid,
  created_at timestamptz,
  status text,
  category text,
  details text,
  context_type text,
  context_id text,
  evidence jsonb,
  resolution_note text,
  resolved_at timestamptz,
  reporter_id uuid,
  reporter_name text,
  reporter_handle text,
  target_id uuid,
  target_name text,
  target_handle text,
  target_avatar_url text,
  target_banned boolean,
  target_report_count bigint
)
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select r.id, r.created_at, r.status, r.category, r.reason, r.context_type, r.context_id, r.evidence,
           r.resolution_note, r.resolved_at,
           r.reporter, rp.name, rp.handle,
           r.target_user, tp.name, tp.handle, tp.avatar_url,
           (tp.banned_at is not null),
           (select count(*) from public.reports r2 where r2.target_user = r.target_user)
    from public.reports r
    left join public.profiles rp on rp.id = r.reporter
    left join public.profiles tp on tp.id = r.target_user
    where r.status = p_status
    order by r.created_at desc
    limit least(greatest(coalesce(p_limit, 100), 1), 300);
end;
$$;

revoke all on function public.admin_list_reports(text, integer) from public;
grant execute on function public.admin_list_reports(text, integer) to authenticated;

create or replace function public.admin_set_report_status(p_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_status not in ('new', 'reviewing', 'closed') then raise exception 'invalid_status'; end if;
  update public.reports
  set status = p_status,
      resolution_note = coalesce(nullif(left(trim(coalesce(p_note, '')), 500), ''), resolution_note),
      resolved_by = case when p_status = 'closed' then auth.uid() else resolved_by end,
      resolved_at = case when p_status = 'closed' then now() else null end
  where id = p_id;
end;
$$;

revoke all on function public.admin_set_report_status(uuid, text, text) from public;
grant execute on function public.admin_set_report_status(uuid, text, text) to authenticated;

create or replace function public.admin_set_user_banned(p_user uuid, p_banned boolean, p_reason text default null)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'cannot_ban_self'; end if;
  if exists (select 1 from public.profiles where id = p_user and is_admin) then raise exception 'cannot_ban_admin'; end if;
  update public.profiles
  set banned_at = case when p_banned then coalesce(banned_at, now()) else null end,
      ban_reason = case when p_banned then left(trim(coalesce(p_reason, '')), 300) else null end
  where id = p_user;
end;
$$;

revoke all on function public.admin_set_user_banned(uuid, boolean, text) from public;
grant execute on function public.admin_set_user_banned(uuid, boolean, text) to authenticated;


-- ===================== 0073_group_list_state.sql =====================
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


-- ===================== 0074_chat_list_fast.sql =====================
-- ---------------------------------------------------------------------
-- Mesaj listesi hizlandirma.
--
-- Eskiden liste her acildiginda sunucu, kullanicinin TUM sohbetlerindeki
-- ve gruplarindaki TUM mesajlari cekip sadece sonuncusunu kullaniyordu.
-- Bu fonksiyonlar ayni bilgiyi (her sohbetin son mesaji + okunmamis sayisi)
-- veritabaninda hesaplayip sadece gereken satirlari doner.
--
-- Hepsi SECURITY INVOKER: mevcut satir guvenligi (RLS) aynen gecerlidir,
-- ustune "sadece benim sohbetlerim" filtresi de acikca yazilmistir.
-- ---------------------------------------------------------------------

-- Her kisi sohbetimin (benden silinmemis) en son mesaji.
create or replace function public.get_my_dm_last_messages()
returns setof public.dm_messages
language sql
stable
security invoker set search_path = public
as $$
  select distinct on (m.conversation_id) m.*
  from public.dm_messages m
  join public.dm_conversations c on c.id = m.conversation_id
  where (c.user_a = auth.uid() or c.user_b = auth.uid())
    and not (auth.uid() = any (m.deleted_for))
  order by m.conversation_id, m.created_at desc;
$$;

-- Her kisi sohbetimde, en son baktigimdan sonra KARSI TARAFIN yazdigi
-- (benden silinmemis) mesaj sayisi. Hic bakmadiysam hepsi sayilir.
create or replace function public.get_my_dm_unread_counts()
returns table (conversation_id uuid, unread_count integer)
language sql
stable
security invoker set search_path = public
as $$
  select m.conversation_id, count(*)::integer
  from public.dm_messages m
  join public.dm_conversations c on c.id = m.conversation_id
  left join public.dm_read_state rs on rs.conversation_id = c.id and rs.user_id = auth.uid()
  where (c.user_a = auth.uid() or c.user_b = auth.uid())
    and m.from_user <> auth.uid()
    and not (auth.uid() = any (m.deleted_for))
    and (rs.last_seen_at is null or m.created_at > rs.last_seen_at)
  group by m.conversation_id;
$$;

-- Uyesi oldugum her grubun (benden silinmemis) en son mesaji.
create or replace function public.get_my_group_last_messages()
returns setof public.group_messages
language sql
stable
security invoker set search_path = public
as $$
  select distinct on (m.group_id) m.*
  from public.group_messages m
  join public.group_members gm on gm.group_id = m.group_id and gm.user_id = auth.uid()
  where not (auth.uid() = any (m.deleted_for))
  order by m.group_id, m.created_at desc;
$$;

revoke all on function public.get_my_dm_last_messages() from public, anon;
revoke all on function public.get_my_dm_unread_counts() from public, anon;
revoke all on function public.get_my_group_last_messages() from public, anon;
grant execute on function public.get_my_dm_last_messages() to authenticated;
grant execute on function public.get_my_dm_unread_counts() to authenticated;
grant execute on function public.get_my_group_last_messages() to authenticated;

-- "Okunmamis" sayimi karsi tarafin mesajlarini zamana gore taradigi icin.
create index if not exists dm_messages_convo_sender_time_idx
  on public.dm_messages (conversation_id, from_user, created_at);


-- ===================== 0075_report_post.sql =====================
-- 0075: Tek bir PAYLASIM (profil gonderisi) sikayet edilebilsin.
-- submit_report_v2'ye 'post' eklendi: paylasimin yazisi ve fotograflari
-- veritabanindan KENDISI kopyalanir (uydurulamaz); paylasim sonradan silinse
-- bile kopya sikayette kalir. Sikayet edilen kisi her zaman paylasimin sahibi.

create or replace function public.submit_report_v2(
  p_target_user uuid default null,
  p_category text default 'other',
  p_details text default '',
  p_context_type text default null,
  p_context_id text default null,
  p_evidence jsonb default null
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_category text := case when p_category in ('harassment', 'spam', 'inappropriate', 'fakeAccount', 'other') then p_category else 'other' end;
  v_details text := left(trim(coalesce(p_details, '')), 500);
  v_evidence jsonb := p_evidence;
  v_target uuid := p_target_user;
  v_msg_id uuid;
  v_id uuid;
  r record;
begin
  if me is null then raise exception 'invalid_request'; end if;
  if v_evidence is not null and length(v_evidence::text) > 6000 then v_evidence := null; end if;

  if p_context_type in ('dm_message', 'group_message', 'post') then
    begin
      v_msg_id := p_context_id::uuid;
    exception when others then
      v_msg_id := null;
    end;
  end if;

  if p_context_type = 'dm_message' and v_msg_id is not null then
    select m.from_user, m.from_name, m.text, m.created_at into r
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = v_msg_id and (c.user_a = me or c.user_b = me);
    if found then
      v_evidence := jsonb_build_object('verified', true, 'fromUser', r.from_user, 'fromName', r.from_name, 'text', r.text, 'sentAt', r.created_at);
      v_target := coalesce(v_target, r.from_user);
    end if;
  elsif p_context_type = 'group_message' and v_msg_id is not null then
    select m.from_user, m.from_name, m.text, m.created_at, m.group_id into r
    from public.group_messages m
    where m.id = v_msg_id
      and exists (select 1 from public.group_members gm where gm.group_id = m.group_id and gm.user_id = me);
    if found then
      v_evidence := jsonb_build_object('verified', true, 'fromUser', r.from_user, 'fromName', r.from_name, 'text', r.text, 'sentAt', r.created_at, 'groupId', r.group_id);
      v_target := coalesce(v_target, r.from_user);
    end if;
  elsif p_context_type = 'post' and v_msg_id is not null then
    select po.user_id, pr.name as from_name, po.text, po.image_urls, po.poll_question, po.location_name, po.created_at into r
    from public.posts po
    left join public.profiles pr on pr.id = po.user_id
    where po.id = v_msg_id;
    if found then
      v_evidence := jsonb_build_object(
        'verified', true, 'fromUser', r.user_id, 'fromName', r.from_name,
        'text', nullif(concat_ws(E'\n', nullif(r.text, ''), nullif(r.poll_question, '')), ''),
        'imageUrls', to_jsonb(coalesce(r.image_urls, '{}'::text[])),
        'locationName', r.location_name, 'sentAt', r.created_at
      );
      v_target := r.user_id;
    end if;
  end if;

  insert into public.reports (reporter, target_user, reason, category, context_type, context_id, evidence)
  values (
    me, v_target,
    case when v_details = '' then v_category else v_details end,
    v_category, left(p_context_type, 40), left(p_context_id, 200), v_evidence
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_report_v2(uuid, text, text, text, text, jsonb) from public;
grant execute on function public.submit_report_v2(uuid, text, text, text, text, jsonb) to authenticated;


-- ===================== 0076_reply_with_media.sql =====================
-- Yanitlarken medya gonderme: fotograf/video/ses/cikartma/dosya gibi medya
-- mesajlari kendi RPC'leriyle (send_dm_image vb.) eklenir ve bu RPC'ler
-- "yanit" bilgisi almaz. Hepsini tek tek degistirmek yerine, mesaj
-- eklendikten HEMEN SONRA yanit bilgisini baglayan iki kucuk fonksiyon:
--   attach_dm_reply    - ozel mesaj
--   attach_group_reply - grup mesaji
-- Kurallar: yalnizca mesajin SAHIBI, yalnizca yaniti HENUZ olmayan ve son
-- 2 dakika icinde gonderilmis mesaj icin calisir (eski mesajlara sonradan
-- yanit eklenemez).

create or replace function public.attach_dm_reply(
  message_id uuid,
  reply_text text,
  reply_from_name text,
  reply_kind text default null,
  reply_media_url text default null,
  reply_view_once boolean default false,
  reply_sticker_id text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  changed int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if reply_text is null or reply_from_name is null then return false; end if;
  update public.dm_messages
     set reply_to_text = left(reply_text, 1000),
         reply_to_from_name = left(reply_from_name, 200),
         reply_to_kind = reply_kind,
         reply_to_media_url = reply_media_url,
         reply_to_view_once = coalesce(reply_view_once, false),
         reply_to_sticker_id = reply_sticker_id
   where id = message_id
     and from_user = me
     and reply_to_text is null
     and created_at > now() - interval '2 minutes';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

create or replace function public.attach_group_reply(
  message_id uuid,
  reply_text text,
  reply_from_name text,
  reply_kind text default null,
  reply_media_url text default null,
  reply_view_once boolean default false,
  reply_sticker_id text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  changed int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if reply_text is null or reply_from_name is null then return false; end if;
  update public.group_messages
     set reply_to_text = left(reply_text, 1000),
         reply_to_from_name = left(reply_from_name, 200),
         reply_to_kind = reply_kind,
         reply_to_media_url = reply_media_url,
         reply_to_view_once = coalesce(reply_view_once, false),
         reply_to_sticker_id = reply_sticker_id
   where id = message_id
     and from_user = me
     and reply_to_text is null
     and created_at > now() - interval '2 minutes';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.attach_dm_reply(uuid, text, text, text, text, boolean, text) from public;
revoke all on function public.attach_group_reply(uuid, text, text, text, text, boolean, text) from public;
grant execute on function public.attach_dm_reply(uuid, text, text, text, text, boolean, text) to authenticated;
grant execute on function public.attach_group_reply(uuid, text, text, text, text, boolean, text) to authenticated;


-- ===================== 0077_group_forwarded.sql =====================
-- Gruba iletilen mesajda "Iletildi" yazisi: grup mesajlarina is_forwarded
-- alani ve mesaji gonderdikten hemen sonra isaretleyen kucuk fonksiyon.
-- Kurallar: yalnizca mesajin SAHIBI, son 2 dakika icinde gonderilmis mesaj.

alter table public.group_messages
  add column if not exists is_forwarded boolean not null default false;

create or replace function public.mark_group_forwarded(message_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  changed int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  update public.group_messages
     set is_forwarded = true
   where id = message_id
     and from_user = me
     and created_at > now() - interval '2 minutes';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.mark_group_forwarded(uuid) from public;
grant execute on function public.mark_group_forwarded(uuid) to authenticated;


commit;
