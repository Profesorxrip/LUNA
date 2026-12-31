-- LUNA parca 2/6 (0034-0041). SIRAYLA calistirin: 1, 2, 3, 4, 5, 6.
-- Tamamini yapistirip Run. Hata olursa bu parca hicbir sey degistirmez.
begin;
-- ===================== 0034_dm_video_messages.sql =====================
-- DM'de video mesaji - foto ile AYNI "chat-media" bucket deseni (0015), ek
-- olarak sesli mesaj GIBI bir sure (duration_ms, sutun zaten vardi) tasir.
-- 0033_dm_message_kinds.sql'deki kind kisitlamasina 'video' ekleniyor.
alter table public.dm_messages
  drop constraint if exists dm_messages_kind_check;

alter table public.dm_messages
  add constraint dm_messages_kind_check check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video'));

-- send_dm_image ile AYNI govde (caption destegi dahil) - sadece sabit metin
-- ve kind farkli, duration_ms da (sesli mesaj gibi) ekleniyor.
create or replace function public.send_dm_video(
  to_user uuid,
  media_url text,
  duration_ms integer default null,
  caption text default null
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
  message_text text;
begin
  if me is null or to_user is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  message_text := coalesce(nullif(trim(caption), ''), '🎥 Video');

  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, kind, duration_ms, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, media_url, 'video', duration_ms, new_expires_at)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0035_dm_call_messages.sql =====================
-- DM sohbetinde arama GECMISI - arama bitince (kapatildi/reddedildi/cevap
-- verilmedi) sohbete "kayit" niteliginde bir mesaj dusuyor, tipki WhatsApp/
-- Telegram'daki gibi. Sunucu burada arama SINYALLESMESINI (bkz. calls.ts)
-- DEGIL, sadece SONUCUNU (ne kadar surdu, cevapsiz miydi) kaydediyor.
alter table public.dm_messages
  add column if not exists call_is_video boolean,
  add column if not exists call_status text;

alter table public.dm_messages drop constraint if exists dm_messages_kind_check;
alter table public.dm_messages
  add constraint dm_messages_kind_check check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video', 'call'));

alter table public.dm_messages drop constraint if exists dm_messages_call_status_check;
alter table public.dm_messages
  add constraint dm_messages_call_status_check check (call_status is null or call_status in ('completed', 'missed'));

-- send_dm_voice/send_dm_video ile AYNI desen, SADECE bu satir IKI TARAFTAN
-- (arayan ya da arananin kendisi - kim kapattiysa/reddettiyse) HERHANGI
-- biri tarafindan olusturulabilir, duration_ms SADECE 'completed' durumunda
-- anlamli (cevapsizda null kalir). Engelleme kontrolu KASITLI olarak YOK -
-- bu satir zaten GERCEKLESMIS (ya da calinmis) bir aramanin kaydidir,
-- call:invite zaten ayri bir yetki kontrolunden geciyor (bkz. index.ts).
create or replace function public.send_dm_call(
  to_user uuid,
  is_video boolean,
  status text,
  duration_ms integer default null
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  message_text text;
begin
  if me is null or to_user is null or status not in ('completed', 'missed') then
    raise exception 'invalid_request';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  message_text := case
    when status = 'missed' then '📞 Cevapsız arama'
    when is_video then '🎥 Görüntülü arama'
    else '📞 Sesli arama'
  end;

  insert into public.dm_messages (conversation_id, from_user, from_name, text, kind, call_is_video, call_status, duration_ms, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, 'call', is_video, status, case when status = 'completed' then duration_ms else null end, new_expires_at)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0036_dm_reply_rich.sql =====================
-- Cevap (reply) alintisi su ana kadar SADECE duz bir metin+isimdi
-- (reply_to_text/reply_to_from_name) - foto/video/arama/konum/dosya/ses
-- kaydina cevap verildiginde de alinti sadece "📷 Fotoğraf" gibi duz bir
-- yazi gosteriyordu. Artik yanitlanan mesajin TURUNU ve (varsa) medya
-- URL'ini de saklayarak istemcinin alinti kutusunda uygun ikonu/kucuk
-- resim onizlemesini gosterebilmesini sagliyoruz (bkz. DMScreen.tsx
-- ReplyPreview bileseni).
alter table public.dm_messages
  add column if not exists reply_to_kind text,
  add column if not exists reply_to_media_url text;

-- send_dm'in (0013_invite_restriction.sql'deki) AYNI govdesi - sadece iki
-- yeni parametre eklendi ve insert'e eklendi.
create or replace function public.send_dm(
  to_user uuid,
  body text,
  reply_text text default null,
  reply_from_name text default null,
  reply_kind text default null,
  reply_media_url text default null
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
begin
  if me is null or to_user is null or trim(body) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  insert into public.dm_messages (conversation_id, from_user, from_name, text, reply_to_text, reply_to_from_name, reply_to_kind, reply_to_media_url, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), left(trim(body), 1000), reply_text, reply_from_name, reply_kind, reply_media_url, new_expires_at)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0037_dm_message_actions.sql =====================
-- DM'de bir mesaja basili tutunca cikan menu icin: Sil (herkesten/benden),
-- Sabitle (ayni sohbette BIRDEN FAZLA mesaj ayni anda sabit olabilir - bkz.
-- asagidaki dm_pinned_messages) ve Ilet. DIKKAT: buradaki "sabitleme"
-- dm_read_state.pinned'dan (0032_dm_conversation_state.sql - SOHBETI gelen
-- kutusunda ustte tutar) TAMAMEN FARKLI - bu bir sohbetin ICINDEKI tek bir
-- MESAJI sabitler.
alter table public.dm_messages
  add column if not exists deleted_for_everyone boolean not null default false,
  add column if not exists deleted_for uuid[] not null default '{}',
  add column if not exists is_forwarded boolean not null default false;

create table if not exists public.dm_pinned_messages (
  conversation_id uuid not null references public.dm_conversations(id) on delete cascade,
  message_id uuid not null references public.dm_messages(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  pinned_at timestamptz not null default now(),
  primary key (conversation_id, message_id)
);

alter table public.dm_pinned_messages enable row level security;

create policy "dm_pinned_messages_select_involved" on public.dm_pinned_messages
  for select using (
    exists (
      select 1 from public.dm_conversations c
      where c.id = conversation_id and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
  );

-- ---------------------------------------------------------------------
-- RPC: mesaji HERKESTEN sil - sadece GONDEREN yapabilir, metin/medya
-- gosterilmez (istemci deleted_for_everyone=true'yu "Bu mesaj silindi"
-- seklinde render eder - bkz. DMScreen.tsx).
-- ---------------------------------------------------------------------
create or replace function public.delete_dm_message_for_everyone(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select from_user into owner from public.dm_messages where id = message_id;
  if owner is null then raise exception 'not_found'; end if;
  if owner <> me then raise exception 'forbidden'; end if;
  update public.dm_messages set deleted_for_everyone = true where id = message_id;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: mesaji SADECE BENDEN sil - kendi mesajim ya da karsi tarafinki
-- olabilir, sadece benim gorunumumden kaybolur (deleted_for dizisine
-- eklenir, bkz. dm.ts openConversation'daki filtre).
-- ---------------------------------------------------------------------
create or replace function public.delete_dm_message_for_me(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  convo uuid;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select m.conversation_id into convo
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = message_id and (c.user_a = me or c.user_b = me);
  if convo is null then raise exception 'not_found'; end if;
  update public.dm_messages
    set deleted_for = array_append(deleted_for, me)
    where id = message_id and not (me = any(deleted_for));
end;
$$;

create or replace function public.pin_dm_message(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  convo uuid;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select m.conversation_id into convo
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = message_id and (c.user_a = me or c.user_b = me);
  if convo is null then raise exception 'not_found'; end if;
  insert into public.dm_pinned_messages (conversation_id, message_id, pinned_by)
    values (convo, message_id, me)
    on conflict (conversation_id, message_id) do nothing;
end;
$$;

create or replace function public.unpin_dm_message(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'unauthorized'; end if;
  delete from public.dm_pinned_messages pm
    using public.dm_conversations c
    where pm.message_id = unpin_dm_message.message_id
      and pm.conversation_id = c.id
      and (c.user_a = me or c.user_b = me);
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: ILET - var olan bir mesaji BASKA bir sohbete, kendi mesajimmis
-- gibi (send_dm_image/send_dm_voice/... ile AYNI engelleme/arkadaslik
-- kontrolleriyle) yeniden gonderir, is_forwarded=true isaretler. "kind"
-- disinda ilgisiz alanlar null gecilebilir - cagrisi dm.ts forwardMessage
-- icinde kind'e gore hazirlanir. Aramalar (kind='call') ILETILEMEZ, bu
-- istemci tarafinda engellenir (RPC burada kind'i kisitlamiyor).
-- ---------------------------------------------------------------------
create or replace function public.forward_dm_message(
  to_user uuid,
  kind text,
  body text,
  media_url text default null,
  duration_ms integer default null,
  latitude double precision default null,
  longitude double precision default null,
  file_name text default null,
  file_size bigint default null,
  mime_type text default null,
  is_adult boolean default false
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
begin
  if me is null or to_user is null or body is null or trim(body) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  insert into public.dm_messages (
    conversation_id, from_user, from_name, text, media_url, is_adult, kind,
    duration_ms, latitude, longitude, file_name, file_size, mime_type,
    is_forwarded, expires_at
  )
  values (
    convo_id, me, coalesce(my_name, 'Kullanici'), body, media_url, is_adult, kind,
    duration_ms, latitude, longitude, file_name, file_size, mime_type,
    true, new_expires_at
  )
  returning * into result;

  return result;
end;
$$;


-- ===================== 0038_dm_voice_view_once.sql =====================
-- "Tek gorunumluk" (view-once) sesli mesaj - DMScreen.tsx'teki kilitli kayit
-- cubugundaki "1" anahtari artik SADECE arayuzde degil, GERCEKTEN calisiyor:
-- alici mesaji BIR KERE dinleyince media_url temizlenir (kalici olarak
-- kaybolur), her iki tarafta da "dinlendi" placeholder'i gosterilir.
alter table public.dm_messages
  add column if not exists view_once boolean not null default false,
  add column if not exists view_once_consumed_at timestamptz;

-- send_dm_voice'u view_once parametresi alacak sekilde yeniden tanimliyoruz
-- (0033_dm_message_kinds.sql'deki ile AYNI govde, sadece view_once eklendi).
create or replace function public.send_dm_voice(
  to_user uuid,
  media_url text,
  duration_ms integer default null,
  view_once boolean default false
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
begin
  if me is null or to_user is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, kind, duration_ms, expires_at, view_once)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '🎤 Sesli mesaj', media_url, 'voice', duration_ms, new_expires_at, coalesce(send_dm_voice.view_once, false))
  returning * into result;

  return result;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: tek-gorunumluk sesli mesaji "tuket" - sadece ALICI (gonderenin
-- KENDISI degil) cagirabilir; ilk cagrida media_url temizlenir ve
-- view_once_consumed_at damgalanir. Tekrar cagrilirsa (ag gecikmesi/
-- cift tiklama) idempotent - zaten tuketilmisse hata vermedenayni
-- (media_url'u zaten null) satiri dondurur.
-- ---------------------------------------------------------------------
create or replace function public.consume_dm_voice_once(message_id uuid)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  result public.dm_messages;
begin
  if me is null then raise exception 'unauthorized'; end if;

  select m.* into result
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = message_id
      and (c.user_a = me or c.user_b = me)
      and m.kind = 'voice'
      and m.view_once = true
      and m.from_user <> me;
  if result.id is null then raise exception 'not_found'; end if;

  if result.view_once_consumed_at is null then
    update public.dm_messages
      set view_once_consumed_at = now(), media_url = null
      where id = message_id
      returning * into result;
  end if;

  return result;
end;
$$;


-- ===================== 0039_dm_media_view_once.sql =====================
-- "Tek gorunumluk" (view-once) artik fotograf ve videoda da GERCEKTEN
-- calisiyor - 0038_dm_voice_view_once.sql'deki view_once/view_once_consumed_at
-- kolonlari zaten TUM dm_messages satirlarinda (kind'dan bagimsiz) mevcuttu,
-- burada sadece send_dm_image/send_dm_video RPC'lerine view_once parametresi
-- ekleniyor ve voice'a ozel consume_dm_voice_once'in YERINE (voice'u da
-- kapsayan) genel bir consume_dm_media_once ekleniyor.

-- send_dm_image'i view_once parametresi alacak sekilde yeniden tanimliyoruz
-- (0033_dm_message_kinds.sql'deki ile AYNI govde, sadece view_once eklendi).
create or replace function public.send_dm_image(
  to_user uuid,
  media_url text,
  is_adult boolean default false,
  caption text default null,
  view_once boolean default false
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
  message_text text;
begin
  if me is null or to_user is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  message_text := coalesce(nullif(trim(caption), ''), '📷 Fotoğraf');

  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, is_adult, kind, expires_at, view_once)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, media_url, is_adult, 'photo', new_expires_at, coalesce(send_dm_image.view_once, false))
  returning * into result;

  return result;
end;
$$;

-- send_dm_video'yu view_once parametresi alacak sekilde yeniden tanimliyoruz
-- (0034_dm_video_messages.sql'deki ile AYNI govde, sadece view_once eklendi).
create or replace function public.send_dm_video(
  to_user uuid,
  media_url text,
  duration_ms integer default null,
  caption text default null,
  view_once boolean default false
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
  message_text text;
begin
  if me is null or to_user is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  message_text := coalesce(nullif(trim(caption), ''), '🎥 Video');

  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, kind, duration_ms, expires_at, view_once)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, media_url, 'video', duration_ms, new_expires_at, coalesce(send_dm_video.view_once, false))
  returning * into result;

  return result;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: tek-gorunumluk bir mesaji (sesli/foto/video - HANGISI OLURSA) "tuket" -
-- consume_dm_voice_once (0038) ile AYNI mantik, sadece "kind = 'voice'"
-- kisitlamasi kaldirilip ucune de acildi. consume_dm_voice_once eski
-- istemciler icin dokunulmadan DURUYOR, yeni istemci (foto/video icin)
-- bunun yerine BUNU cagiriyor.
-- ---------------------------------------------------------------------
create or replace function public.consume_dm_media_once(message_id uuid)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  result public.dm_messages;
begin
  if me is null then raise exception 'unauthorized'; end if;

  select m.* into result
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = message_id
      and (c.user_a = me or c.user_b = me)
      and m.kind in ('voice', 'photo', 'video')
      and m.view_once = true
      and m.from_user <> me;
  if result.id is null then raise exception 'not_found'; end if;

  if result.view_once_consumed_at is null then
    update public.dm_messages
      set view_once_consumed_at = now(), media_url = null
      where id = message_id
      returning * into result;
  end if;

  return result;
end;
$$;


-- ===================== 0040_dm_file_caption.sql =====================
-- Kullanici: "Altta mesaj yazma ekranı olsun" - dosya gonderirken fotograf
-- gonderimindeki (send_dm_image, bkz. 0020_dm_image_caption.sql) ile AYNI
-- sekilde istege bagli bir mesaj/altyazi eklenebilsin. "caption" verilmisse
-- mesajin "text"i o olur, verilmemisse eski sabit "📎 dosya_adi" ozetine
-- geri duser - boylece eski istemciler/kayitlar bozulmaz.
create or replace function public.send_dm_file(
  to_user uuid,
  media_url text,
  file_name text,
  file_size bigint default null,
  mime_type text default null,
  caption text default null
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
  message_text text;
begin
  if me is null or to_user is null or media_url is null or trim(media_url) = '' or file_name is null or trim(file_name) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  message_text := coalesce(nullif(trim(caption), ''), '📎 ' || file_name);

  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, kind, file_name, file_size, mime_type, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, media_url, 'file', file_name, file_size, mime_type, new_expires_at)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0041_dm_contact_messages.sql =====================
-- DM'de bir arkadasin kisi kartini paylasma ("Kişi" ek menusu) - send_dm_file
-- ile AYNI engelleme/arkadaslik kurallari, ama dosya yerine PAYLASILAN
-- KULLANICININ anlik (gonderim anindaki) isim/kullanici adi/avatar'i
-- satira KENDI sutunlarinda KOPYALANIR (profil sonradan degisse/silinse
-- bile eski mesajin karti bozulmasin diye, konum/dosya mesajlarinda
-- oldugu gibi).
alter table public.dm_messages
  add column if not exists shared_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists shared_user_name text,
  add column if not exists shared_user_handle text,
  add column if not exists shared_user_avatar_url text;

alter table public.dm_messages drop constraint if exists dm_messages_kind_check;
alter table public.dm_messages
  add constraint dm_messages_kind_check check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video', 'call', 'contact'));

-- forward_dm_message (0037_dm_message_actions.sql) kind='contact' mesajlarini
-- da iletebilsin diye shared_user_* parametreleriyle genisletildi.
create or replace function public.forward_dm_message(
  to_user uuid,
  kind text,
  body text,
  media_url text default null,
  duration_ms integer default null,
  latitude double precision default null,
  longitude double precision default null,
  file_name text default null,
  file_size bigint default null,
  mime_type text default null,
  is_adult boolean default false,
  shared_user_id uuid default null,
  shared_user_name text default null,
  shared_user_handle text default null,
  shared_user_avatar_url text default null
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
begin
  if me is null or to_user is null or body is null or trim(body) = '' then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  insert into public.dm_messages (
    conversation_id, from_user, from_name, text, media_url, is_adult, kind,
    duration_ms, latitude, longitude, file_name, file_size, mime_type,
    shared_user_id, shared_user_name, shared_user_handle, shared_user_avatar_url,
    is_forwarded, expires_at
  )
  values (
    convo_id, me, coalesce(my_name, 'Kullanici'), body, media_url, is_adult, kind,
    duration_ms, latitude, longitude, file_name, file_size, mime_type,
    shared_user_id, shared_user_name, shared_user_handle, shared_user_avatar_url,
    true, new_expires_at
  )
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_dm_contact(
  to_user uuid,
  shared_user_id uuid
)
returns public.dm_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
  expiry_ms bigint;
  new_expires_at timestamptz;
  my_name text;
  result public.dm_messages;
  target_restriction text;
  are_friends boolean;
  shared_name text;
  shared_handle text;
  shared_avatar_url text;
begin
  if me is null or to_user is null or shared_user_id is null then
    raise exception 'invalid_request';
  end if;
  if public.is_blocked_either(me, to_user) then
    raise exception 'blocked';
  end if;

  select name, handle, avatar_url into shared_name, shared_handle, shared_avatar_url
  from public.profiles where id = shared_user_id;
  if shared_name is null then
    raise exception 'invalid_request';
  end if;

  a := least(me, to_user); b := greatest(me, to_user);
  are_friends := exists (select 1 from public.friendships where user_a = a and user_b = b);

  select invite_restriction into target_restriction from public.profiles where id = to_user;
  if target_restriction = 'none' then
    raise exception 'blocked';
  end if;
  if target_restriction = 'friends' and not are_friends then
    raise exception 'blocked';
  end if;

  select name into my_name from public.profiles where id = me;

  select id, expires_after_ms into convo_id, expiry_ms from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then
    insert into public.dm_conversations (user_a, user_b) values (a, b) returning id, expires_after_ms into convo_id, expiry_ms;
  end if;

  if expiry_ms is not null then
    new_expires_at := now() + (expiry_ms || ' milliseconds')::interval;
  else
    new_expires_at := null;
  end if;

  insert into public.dm_messages (
    conversation_id, from_user, from_name, text, kind,
    shared_user_id, shared_user_name, shared_user_handle, shared_user_avatar_url,
    expires_at
  )
  values (
    convo_id, me, coalesce(my_name, 'Kullanici'), '👤 ' || shared_name, 'contact',
    shared_user_id, shared_name, shared_handle, shared_avatar_url,
    new_expires_at
  )
  returning * into result;

  return result;
end;
$$;


commit;
