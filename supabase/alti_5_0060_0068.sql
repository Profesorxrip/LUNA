-- LUNA parca 5/6 (0060-0068). SIRAYLA calistirin: 1, 2, 3, 4, 5, 6.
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


commit;
