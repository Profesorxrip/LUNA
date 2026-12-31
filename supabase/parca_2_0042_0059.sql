-- LUNA parca 2/3 (0042-0059). SIRAYLA calistirin: once 1, sonra 2, sonra 3.
-- Tamamini yapistirip Run. Hata olursa bu parca hicbir sey degistirmez.
begin;
-- ===================== 0042_dm_polls.sql =====================
-- DM'de anket ("Anket" ek menusu) - posts tablosundaki anket (bkz.
-- 0027_post_polls.sql) ile AYNI ayrim: soru+secenekler mesajin KENDISINDE,
-- oylar AYRI bir tabloda (dm_poll_votes) - bir kullanici bir ankete SADECE
-- bir kez (ya da oyunu degistirerek) oy versin diye primary key
-- (message_id,user_id). DM'ye ozgu fark: konusma SADECE iki kisi oldugu
-- icin oylar GERCEK ZAMANLI olarak karsi tarafa da anlik yansitiliyor
-- (bkz. server/src/index.ts "dm:votePoll"/"dm:pollVote").
alter table public.dm_messages
  add column if not exists poll_question text,
  add column if not exists poll_options text[];

alter table public.dm_messages drop constraint if exists dm_messages_kind_check;
alter table public.dm_messages
  add constraint dm_messages_kind_check check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video', 'call', 'contact', 'poll'));

create table if not exists public.dm_poll_votes (
  message_id uuid not null references public.dm_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index int not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.dm_poll_votes enable row level security;

create policy "dm_poll_votes_select_involved" on public.dm_poll_votes
  for select using (
    exists (
      select 1 from public.dm_messages m
      join public.dm_conversations c on c.id = m.conversation_id
      where m.id = dm_poll_votes.message_id and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
  );

-- forward_dm_message (0037/0041) kind='poll' mesajlarini da iletebilsin diye
-- poll_question/poll_options parametreleriyle genisletildi - iletilen anket
-- KENDI oylarini TASIMAZ (yeni bir mesaj, 0 oyla baslar), SADECE soru/
-- secenekler kopyalanir.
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
  shared_user_avatar_url text default null,
  poll_question text default null,
  poll_options text[] default null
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
    poll_question, poll_options,
    is_forwarded, expires_at
  )
  values (
    convo_id, me, coalesce(my_name, 'Kullanici'), body, media_url, is_adult, kind,
    duration_ms, latitude, longitude, file_name, file_size, mime_type,
    shared_user_id, shared_user_name, shared_user_handle, shared_user_avatar_url,
    poll_question, poll_options,
    true, new_expires_at
  )
  returning * into result;

  return result;
end;
$$;

-- Anketi gonder - send_dm_location ile AYNI engelleme/arkadaslik kurallari.
-- En az 2, en fazla 10 secenek; bos/tek secenekli anket reddedilir.
create or replace function public.send_dm_poll(
  to_user uuid,
  question text,
  options text[]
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
  if me is null or to_user is null or question is null or trim(question) = '' then
    raise exception 'invalid_request';
  end if;
  if options is null or array_length(options, 1) is null or array_length(options, 1) < 2 or array_length(options, 1) > 10 then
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

  insert into public.dm_messages (conversation_id, from_user, from_name, text, kind, poll_question, poll_options, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '📊 ' || question, 'poll', question, options, new_expires_at)
  returning * into result;

  return result;
end;
$$;

-- Oy ver/degistir - mesajin GERCEKTEN bu konusmaya ait bir anket olup
-- olmadigini VE cagiranin bu konusmanin tarafi olup olmadigini dogrular.
-- Guncel oy sayilarini (her secenek icin) jsonb olarak dondurur ki istemci
-- hem kendi hem (socket event'iyle) karsi tarafin ekranini GUNCEL tutabilsin.
create or replace function public.vote_dm_poll(
  message_id uuid,
  option_index int
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  options text[];
  n int;
  tally jsonb;
begin
  if me is null then raise exception 'unauthorized'; end if;

  select m.poll_options into options
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = vote_dm_poll.message_id and m.kind = 'poll' and (c.user_a = me or c.user_b = me);
  if options is null then raise exception 'not_found'; end if;

  n := coalesce(array_length(options, 1), 0);
  if option_index < 0 or option_index >= n then raise exception 'invalid_request'; end if;

  insert into public.dm_poll_votes (message_id, user_id, option_index)
  values (vote_dm_poll.message_id, me, option_index)
  on conflict (message_id, user_id) do update set option_index = excluded.option_index, created_at = now();

  select jsonb_agg(cnt order by idx) into tally
  from (
    select gs.idx, count(v.user_id) as cnt
    from generate_series(0, n - 1) as gs(idx)
    left join public.dm_poll_votes v on v.message_id = vote_dm_poll.message_id and v.option_index = gs.idx
    group by gs.idx
  ) t;

  return jsonb_build_object('votes', coalesce(tally, '[]'::jsonb));
end;
$$;


-- ===================== 0043_dm_music_messages.sql =====================
-- DM'de muzik paylasma ("Müzik" ek menusu) - send_dm_file ile TAMAMEN AYNI
-- sutunlari (media_url/file_name/file_size/mime_type) kullanir, sadece
-- kind='music' ve varsayilan metin onekiyle ("🎵") farkli - istemci bu
-- kind icin FileMessageBubble yerine MusicMessageBubble'i (play/pause,
-- indirme degil) gosterir.
alter table public.dm_messages drop constraint if exists dm_messages_kind_check;
alter table public.dm_messages
  add constraint dm_messages_kind_check check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video', 'call', 'contact', 'poll', 'music'));

create or replace function public.send_dm_music(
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

  message_text := coalesce(nullif(trim(caption), ''), '🎵 ' || file_name);

  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, kind, file_name, file_size, mime_type, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, media_url, 'music', file_name, file_size, mime_type, new_expires_at)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0044_dm_poll_option_images.sql =====================
-- DM anketine secenek fotografi ekleme - gonderi anketindeki (bkz.
-- UserProfileScreen.tsx composerPollOptionImages / 0027_post_polls.sql
-- poll_option_images) AYNI ozellik: her secenegin KENDI (opsiyonel)
-- fotografi olabilir, dizi poll_options ile AYNI uzunlukta (resmi
-- olmayan secenekte o indexte null).
alter table public.dm_messages
  add column if not exists poll_option_images text[];

create or replace function public.send_dm_poll(
  to_user uuid,
  question text,
  options text[],
  option_images text[] default null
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
  if me is null or to_user is null or question is null or trim(question) = '' then
    raise exception 'invalid_request';
  end if;
  if options is null or array_length(options, 1) is null or array_length(options, 1) < 2 or array_length(options, 1) > 10 then
    raise exception 'invalid_request';
  end if;
  if option_images is not null and array_length(option_images, 1) is distinct from array_length(options, 1) then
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

  insert into public.dm_messages (conversation_id, from_user, from_name, text, kind, poll_question, poll_options, poll_option_images, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '📊 ' || question, 'poll', question, options, option_images, new_expires_at)
  returning * into result;

  return result;
end;
$$;

-- forward_dm_message'i poll_option_images'i da tasiyacak sekilde genislet.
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
  shared_user_avatar_url text default null,
  poll_question text default null,
  poll_options text[] default null,
  poll_option_images text[] default null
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
    poll_question, poll_options, poll_option_images,
    is_forwarded, expires_at
  )
  values (
    convo_id, me, coalesce(my_name, 'Kullanici'), body, media_url, is_adult, kind,
    duration_ms, latitude, longitude, file_name, file_size, mime_type,
    shared_user_id, shared_user_name, shared_user_handle, shared_user_avatar_url,
    poll_question, poll_options, poll_option_images,
    true, new_expires_at
  )
  returning * into result;

  return result;
end;
$$;


-- ===================== 0045_dm_sticker_messages.sql =====================
-- Kullanici: "Etiket değil çıkartmaymış onun adı... WhatsApp'ta telegram'da
-- yapılan böyle gif gibi minik etiketler var ya onlar" - GERCEK (bundle
-- edilmis, acik lisansli - bkz. mobile/assets/stickers/openmoji/CREDITS.md)
-- gorsel cikartmalar. Cikartmalar HER istemcide AYNI bundle edilmis dosyalar
-- oldugu icin (kullanicinin kendi yukledigi bir foto/dosya DEGIL) media_url
-- YOK - sadece sabit paketteki cikartmayi tanimlayan "sticker_id" tasinir,
-- alici taraf KENDI bundle'indaki ayni id'li dosyayi gosterir (bkz.
-- mobile/src/data/stickerPacks.ts).
alter table public.dm_messages
  add column if not exists sticker_id text;

alter table public.dm_messages drop constraint if exists dm_messages_kind_check;
alter table public.dm_messages
  add constraint dm_messages_kind_check check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video', 'call', 'contact', 'poll', 'music', 'sticker'));

create or replace function public.send_dm_sticker(
  to_user uuid,
  sticker_id text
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
  if me is null or to_user is null or sticker_id is null or trim(sticker_id) = '' then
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

  insert into public.dm_messages (conversation_id, from_user, from_name, text, kind, sticker_id, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '🏷️ Çıkartma', 'sticker', sticker_id, new_expires_at)
  returning * into result;

  return result;
end;
$$;

-- forward_dm_message'i sticker_id'yi de tasiyacak sekilde genislet.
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
  shared_user_avatar_url text default null,
  poll_question text default null,
  poll_options text[] default null,
  poll_option_images text[] default null,
  sticker_id text default null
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
    poll_question, poll_options, poll_option_images, sticker_id,
    is_forwarded, expires_at
  )
  values (
    convo_id, me, coalesce(my_name, 'Kullanici'), body, media_url, is_adult, kind,
    duration_ms, latitude, longitude, file_name, file_size, mime_type,
    shared_user_id, shared_user_name, shared_user_handle, shared_user_avatar_url,
    poll_question, poll_options, poll_option_images, sticker_id,
    true, new_expires_at
  )
  returning * into result;

  return result;
end;
$$;


-- ===================== 0046_dm_custom_stickers.sql =====================
-- Kullanici: "Çıkartma oluşturma şeysi de olmalı" (WhatsApp'taki gibi) -
-- kullanicinin KENDI yukledigi bir cikartma artik bundle edilmis sabit bir
-- dosya DEGIL, gercek bir medya (chat-media bucket'ina yuklenmis bir foto
-- gibi). Bu yuzden send_dm_sticker artik media_url da kabul ediyor -
-- ya sticker_id (bundle edilmis hazir paket) YA DA media_url (kullanicinin
-- kendi olusturdugu) dolu olmali, ikisi birden olamaz/gerekmez.
create or replace function public.send_dm_sticker(
  to_user uuid,
  sticker_id text default null,
  media_url text default null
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
  if me is null or to_user is null then
    raise exception 'invalid_request';
  end if;
  if (sticker_id is null or trim(sticker_id) = '') and (media_url is null or trim(media_url) = '') then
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

  insert into public.dm_messages (conversation_id, from_user, from_name, text, kind, sticker_id, media_url, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '🏷️ Çıkartma', 'sticker', sticker_id, media_url, new_expires_at)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0047_groups.sql =====================
-- ---------------------------------------------------------------------
-- Grup sohbeti - ilk surum (SADECE metin mesaji). DM'in dm_conversations/
-- dm_messages ciftiyle AYNI desen, ama iki yerine N kullanici: uyelik ayri
-- bir tabloda (group_members) tutulur.
-- ---------------------------------------------------------------------
create table if not exists public.group_conversations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  avatar_url text,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.group_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_conversations(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  from_name text not null default 'Kullanici',
  text text not null check (char_length(text) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists group_messages_group_idx on public.group_messages (group_id, created_at);
create index if not exists group_members_user_idx on public.group_members (user_id);

alter table public.group_conversations enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;

-- group_members KENDI ICINDE "uye miyim" diye sorgulanirsa RLS kendi
-- kendine referans verip sonsuz donguye girer - bu yuzden SECURITY DEFINER
-- bir fonksiyonla (RLS'i atlayarak) kontrol ediyoruz, tipki
-- is_blocked_either'in dm tarafinda yaptigi gibi.
create or replace function public.is_group_member(gid uuid, uid uuid)
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select exists (
    select 1 from public.group_members where group_id = gid and user_id = uid
  );
$$;

create policy "group_conversations_select_member" on public.group_conversations
  for select using (public.is_group_member(id, auth.uid()));

create policy "group_members_select_member" on public.group_members
  for select using (public.is_group_member(group_id, auth.uid()));

create policy "group_messages_select_member" on public.group_messages
  for select using (public.is_group_member(group_id, auth.uid()));

-- ---------------------------------------------------------------------
-- RPC: grup olustur (beni + secilen uyeleri ekler)
-- ---------------------------------------------------------------------
create or replace function public.create_group(group_name text, member_ids uuid[])
returns public.group_conversations
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
  result public.group_conversations;
  mid uuid;
begin
  if me is null or trim(group_name) = '' then
    raise exception 'invalid_request';
  end if;
  if member_ids is null or array_length(member_ids, 1) is null or array_length(member_ids, 1) = 0 then
    raise exception 'invalid_request';
  end if;
  if array_length(member_ids, 1) > 200 then
    raise exception 'too_many_members';
  end if;

  insert into public.group_conversations (name, created_by) values (left(trim(group_name), 60), me)
  returning * into result;
  gid := result.id;

  insert into public.group_members (group_id, user_id) values (gid, me);
  foreach mid in array member_ids loop
    if mid is not null and mid <> me then
      insert into public.group_members (group_id, user_id) values (gid, mid)
      on conflict do nothing;
    end if;
  end loop;

  return result;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: grup fotografini ayarla - SADECE olusturan kisi.
-- ---------------------------------------------------------------------
create or replace function public.set_group_avatar(gid uuid, url text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  update public.group_conversations set avatar_url = url
  where id = gid and created_by = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: grup mesaji gonder (SADECE uyeler)
-- ---------------------------------------------------------------------
create or replace function public.send_group_message(gid uuid, body text)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null or trim(body) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text)
  values (gid, me, coalesce(my_name, 'Kullanici'), left(trim(body), 1000))
  returning * into result;

  return result;
end;
$$;


-- ===================== 0048_group_media_messages.sql =====================
-- Grup sohbetine fotograf/kamera ve sesli mesaj - dm_messages'in kind/
-- media_url/is_adult/duration_ms kolonlariyla AYNI desen (bkz.
-- 0033_dm_message_kinds.sql), ilk surumde sadece "text" oldugu icin
-- group_messages'ta bu kolonlar hic yoktu.
alter table public.group_messages
  add column if not exists kind text not null default 'text',
  add column if not exists media_url text,
  add column if not exists is_adult boolean not null default false,
  add column if not exists duration_ms integer;

-- "text" alanindaki uzunluk kisitlamasi fotograf/ses icin kullanilan sabit
-- yer tutucu metinlerle (orn. "📷 Fotoğraf") hala uyumlu, degistirmeye
-- gerek yok.

create or replace function public.send_group_image(
  gid uuid,
  media_url text,
  is_adult boolean default false,
  caption text default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  message_text text;
  result public.group_messages;
begin
  if me is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;
  message_text := coalesce(nullif(trim(caption), ''), '📷 Fotoğraf');

  insert into public.group_messages (group_id, from_user, from_name, text, media_url, is_adult, kind)
  values (gid, me, coalesce(my_name, 'Kullanici'), message_text, media_url, is_adult, 'photo')
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_group_voice(
  gid uuid,
  media_url text,
  duration_ms integer default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text, media_url, kind, duration_ms)
  values (gid, me, coalesce(my_name, 'Kullanici'), '🎤 Sesli mesaj', media_url, 'voice', duration_ms)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0049_group_voice_view_once.sql =====================
-- Grup sesli/fotograf mesajina "tek görünümlük" (view-once) - dm_messages'in
-- view_once/view_once_consumed_at kolonlariyla AYNI desen (bkz.
-- 0038_dm_voice_view_once.sql / 0039_dm_media_view_once.sql).
alter table public.group_messages
  add column if not exists view_once boolean not null default false,
  add column if not exists view_once_consumed_at timestamptz;

create or replace function public.send_group_image(
  gid uuid,
  media_url text,
  is_adult boolean default false,
  caption text default null,
  view_once boolean default false
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  message_text text;
  result public.group_messages;
begin
  if me is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;
  message_text := coalesce(nullif(trim(caption), ''), '📷 Fotoğraf');

  insert into public.group_messages (group_id, from_user, from_name, text, media_url, is_adult, kind, view_once)
  values (gid, me, coalesce(my_name, 'Kullanici'), message_text, media_url, is_adult, 'photo', coalesce(send_group_image.view_once, false))
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_group_voice(
  gid uuid,
  media_url text,
  duration_ms integer default null,
  view_once boolean default false
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text, media_url, kind, duration_ms, view_once)
  values (gid, me, coalesce(my_name, 'Kullanici'), '🎤 Sesli mesaj', media_url, 'voice', duration_ms, coalesce(send_group_voice.view_once, false))
  returning * into result;

  return result;
end;
$$;

-- DM'deki consume_dm_media_once ile AYNI mantik - SADECE grupta "iki taraf"
-- degil "ben haricindeki herhangi biri" oldugu icin kontrol
-- is_group_member'a dayaniyor. ILK kim acarsa (gonderen HARIC) media_url
-- HERKES icin temizlenir - gruptaki paylasimin "bir kere gorulup kaybolmasi"
-- (kullanicinin "birebir kişi mesajının aynısı" istegi).
create or replace function public.consume_group_media_once(message_id uuid)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  result public.group_messages;
begin
  if me is null then raise exception 'unauthorized'; end if;

  select m.* into result
    from public.group_messages m
    where m.id = message_id
      and public.is_group_member(m.group_id, me)
      and m.kind in ('voice', 'photo')
      and m.view_once = true
      and m.from_user <> me;
  if result.id is null then raise exception 'not_found'; end if;

  if result.view_once_consumed_at is null then
    update public.group_messages
      set view_once_consumed_at = now(), media_url = null
      where id = message_id
      returning * into result;
  end if;

  return result;
end;
$$;


-- ===================== 0050_group_message_kinds2.sql =====================
-- Grup sohbetine DM'deki geri kalan mesaj turleri: konum, genel dosya,
-- muzik, kisi karti, anket (+secenek fotograflari), cikartma (bundle
-- edilmis VEYA kullanicinin kendi yuklediği) ve video. Hepsi DM'in
-- 0033/0034/0041/0042/0043/0044/0045/0046 migration'lariyla AYNI desen -
-- sadece to_user/friendship/engelleme kontrolleri yerine is_group_member
-- kullanilir, N kisi oldugu icin "kisi" paylasimi/anket oylari da N kisiye
-- gore calisir.
alter table public.group_messages
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists file_name text,
  add column if not exists file_size bigint,
  add column if not exists mime_type text,
  add column if not exists shared_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists shared_user_name text,
  add column if not exists shared_user_handle text,
  add column if not exists shared_user_avatar_url text,
  add column if not exists poll_question text,
  add column if not exists poll_options text[],
  add column if not exists poll_option_images text[],
  add column if not exists sticker_id text;

alter table public.group_messages drop constraint if exists group_messages_kind_check;
alter table public.group_messages
  add constraint group_messages_kind_check
  check (kind in ('text', 'photo', 'voice', 'location', 'file', 'video', 'contact', 'poll', 'music', 'sticker'));

create table if not exists public.group_poll_votes (
  message_id uuid not null references public.group_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index int not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.group_poll_votes enable row level security;

create policy "group_poll_votes_select_member" on public.group_poll_votes
  for select using (
    exists (
      select 1 from public.group_messages m
      where m.id = group_poll_votes.message_id and public.is_group_member(m.group_id, auth.uid())
    )
  );

create or replace function public.send_group_location(gid uuid, latitude double precision, longitude double precision)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null or latitude is null or longitude is null then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text, kind, latitude, longitude)
  values (gid, me, coalesce(my_name, 'Kullanici'), '📍 Konum', 'location', latitude, longitude)
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_group_file(
  gid uuid,
  media_url text,
  file_name text,
  file_size bigint default null,
  mime_type text default null,
  caption text default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  message_text text;
  result public.group_messages;
begin
  if me is null or media_url is null or trim(media_url) = '' or file_name is null or trim(file_name) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;
  message_text := coalesce(nullif(trim(caption), ''), '📎 ' || file_name);

  insert into public.group_messages (group_id, from_user, from_name, text, media_url, kind, file_name, file_size, mime_type)
  values (gid, me, coalesce(my_name, 'Kullanici'), message_text, media_url, 'file', file_name, file_size, mime_type)
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_group_music(
  gid uuid,
  media_url text,
  file_name text,
  file_size bigint default null,
  mime_type text default null,
  caption text default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  message_text text;
  result public.group_messages;
begin
  if me is null or media_url is null or trim(media_url) = '' or file_name is null or trim(file_name) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;
  message_text := coalesce(nullif(trim(caption), ''), '🎵 ' || file_name);

  insert into public.group_messages (group_id, from_user, from_name, text, media_url, kind, file_name, file_size, mime_type)
  values (gid, me, coalesce(my_name, 'Kullanici'), message_text, media_url, 'music', file_name, file_size, mime_type)
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_group_contact(gid uuid, shared_user_id uuid)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  shared_name text;
  shared_handle text;
  shared_avatar_url text;
  result public.group_messages;
begin
  if me is null or shared_user_id is null then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name, handle, avatar_url into shared_name, shared_handle, shared_avatar_url
  from public.profiles where id = shared_user_id;
  if shared_name is null then
    raise exception 'invalid_request';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (
    group_id, from_user, from_name, text, kind,
    shared_user_id, shared_user_name, shared_user_handle, shared_user_avatar_url
  )
  values (
    gid, me, coalesce(my_name, 'Kullanici'), '👤 ' || shared_name, 'contact',
    shared_user_id, shared_name, shared_handle, shared_avatar_url
  )
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_group_poll(
  gid uuid,
  question text,
  options text[],
  option_images text[] default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null or question is null or trim(question) = '' then
    raise exception 'invalid_request';
  end if;
  if options is null or array_length(options, 1) is null or array_length(options, 1) < 2 or array_length(options, 1) > 10 then
    raise exception 'invalid_request';
  end if;
  if option_images is not null and array_length(option_images, 1) is distinct from array_length(options, 1) then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text, kind, poll_question, poll_options, poll_option_images)
  values (gid, me, coalesce(my_name, 'Kullanici'), '📊 ' || question, 'poll', question, options, option_images)
  returning * into result;

  return result;
end;
$$;

-- Oy ver/degistir - DM'den FARKLI olarak grupta N kisi oldugu icin guncel
-- sayilari HER SEFERINDE group_poll_votes'tan yeniden hesapliyoruz (bkz.
-- group.ts attachPollExtras - DM'deki "sadece 2 oy olabilir" varsayimi
-- gecerli degil).
create or replace function public.vote_group_poll(message_id uuid, option_index int)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  options text[];
  n int;
  tally jsonb;
begin
  if me is null then raise exception 'unauthorized'; end if;

  select m.poll_options into options
    from public.group_messages m
    where m.id = vote_group_poll.message_id and m.kind = 'poll' and public.is_group_member(m.group_id, me);
  if options is null then raise exception 'not_found'; end if;

  n := coalesce(array_length(options, 1), 0);
  if option_index < 0 or option_index >= n then raise exception 'invalid_request'; end if;

  insert into public.group_poll_votes (message_id, user_id, option_index)
  values (vote_group_poll.message_id, me, option_index)
  on conflict (message_id, user_id) do update set option_index = excluded.option_index, created_at = now();

  select jsonb_agg(cnt order by idx) into tally
  from (
    select gs.idx, count(v.user_id) as cnt
    from generate_series(0, n - 1) as gs(idx)
    left join public.group_poll_votes v on v.message_id = vote_group_poll.message_id and v.option_index = gs.idx
    group by gs.idx
  ) t;

  return jsonb_build_object('votes', coalesce(tally, '[]'::jsonb));
end;
$$;

create or replace function public.send_group_sticker(
  gid uuid,
  sticker_id text default null,
  media_url text default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null then
    raise exception 'invalid_request';
  end if;
  if (sticker_id is null or trim(sticker_id) = '') and (media_url is null or trim(media_url) = '') then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text, kind, sticker_id, media_url)
  values (gid, me, coalesce(my_name, 'Kullanici'), '🏷️ Çıkartma', 'sticker', sticker_id, media_url)
  returning * into result;

  return result;
end;
$$;

create or replace function public.send_group_video(
  gid uuid,
  media_url text,
  duration_ms integer default null,
  caption text default null,
  view_once boolean default false
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  message_text text;
  result public.group_messages;
begin
  if me is null or media_url is null or trim(media_url) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;
  message_text := coalesce(nullif(trim(caption), ''), '🎥 Video');

  insert into public.group_messages (group_id, from_user, from_name, text, media_url, kind, duration_ms, view_once)
  values (gid, me, coalesce(my_name, 'Kullanici'), message_text, media_url, 'video', duration_ms, view_once)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0051_group_message_actions.sql =====================
-- Grupta basili tutma menusu (Yanitla/Sabitle/Ilet/Sil) - DM'in 0036/0037
-- migration'lariyla AYNI desen. "Ilet" icin ayri bir RPC YOK: grup mesaji
-- kisiye (DM'e) iletilirken var olan forward_dm_message RPC'si (0037)
-- dogrudan kullanilir (bkz. mobile GroupChatScreen.tsx forwardToUsers) -
-- iletilen icerik zaten KENDI basina yeni bir DM mesaji, grup tarafinda
-- ekstra bir kayit gerekmiyor.
alter table public.group_messages
  add column if not exists reply_to_text text,
  add column if not exists reply_to_from_name text,
  add column if not exists reply_to_kind text,
  add column if not exists reply_to_media_url text,
  add column if not exists deleted_for_everyone boolean not null default false,
  add column if not exists deleted_for uuid[] not null default '{}';

create table if not exists public.group_pinned_messages (
  group_id uuid not null references public.group_conversations(id) on delete cascade,
  message_id uuid not null references public.group_messages(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  pinned_at timestamptz not null default now(),
  primary key (group_id, message_id)
);

alter table public.group_pinned_messages enable row level security;

create policy "group_pinned_messages_select_member" on public.group_pinned_messages
  for select using (public.is_group_member(group_id, auth.uid()));

-- send_group_message'i (0047) yanitlama parametreleriyle genisletiyoruz -
-- DM'deki send_dm (0036) ile AYNI govde.
create or replace function public.send_group_message(
  gid uuid,
  body text,
  reply_text text default null,
  reply_from_name text default null,
  reply_kind text default null,
  reply_media_url text default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null or trim(body) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text, reply_to_text, reply_to_from_name, reply_to_kind, reply_to_media_url)
  values (gid, me, coalesce(my_name, 'Kullanici'), left(trim(body), 1000), reply_text, reply_from_name, reply_kind, reply_media_url)
  returning * into result;

  return result;
end;
$$;

create or replace function public.delete_group_message_for_everyone(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select from_user into owner from public.group_messages where id = message_id;
  if owner is null then raise exception 'not_found'; end if;
  if owner <> me then raise exception 'forbidden'; end if;
  update public.group_messages set deleted_for_everyone = true where id = message_id;
end;
$$;

create or replace function public.delete_group_message_for_me(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select m.group_id into gid
    from public.group_messages m
    where m.id = message_id and public.is_group_member(m.group_id, me);
  if gid is null then raise exception 'not_found'; end if;
  update public.group_messages
    set deleted_for = array_append(deleted_for, me)
    where id = message_id and not (me = any(deleted_for));
end;
$$;

create or replace function public.pin_group_message(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select m.group_id into gid
    from public.group_messages m
    where m.id = message_id and public.is_group_member(m.group_id, me);
  if gid is null then raise exception 'not_found'; end if;
  insert into public.group_pinned_messages (group_id, message_id, pinned_by)
    values (gid, message_id, me)
    on conflict (group_id, message_id) do nothing;
end;
$$;

create or replace function public.unpin_group_message(message_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'unauthorized'; end if;
  delete from public.group_pinned_messages pm
    where pm.message_id = unpin_group_message.message_id
      and public.is_group_member(pm.group_id, me);
end;
$$;

-- consume_group_media_once (0049) sadece 'voice'/'photo' kabul ediyordu -
-- video icin de (bkz. 0050_group_message_kinds2.sql send_group_video)
-- tek-gorunumluk destegi eklenince genisletiliyor.
create or replace function public.consume_group_media_once(message_id uuid)
returns public.group_messages
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); result public.group_messages;
begin
  if me is null then raise exception 'unauthorized'; end if;
  select m.* into result from public.group_messages m
    where m.id = message_id and public.is_group_member(m.group_id, me)
      and m.kind in ('voice', 'photo', 'video') and m.view_once = true and m.from_user <> me;
  if result.id is null then raise exception 'not_found'; end if;
  if result.view_once_consumed_at is null then
    update public.group_messages set view_once_consumed_at = now(), media_url = null
      where id = message_id returning * into result;
  end if;
  return result;
end;
$$;


-- ===================== 0052_group_reply_viewonce.sql =====================
-- Grupta bir mesaja yanit verirken, yanitlanan mesaj tek-gorunumluk
-- (view-once) ise cevap alintisinda (hem balon ici hem yazarken alttaki
-- cubukta) gercek icerigin SIZMAMASI icin - mobile tarafi artik gercek
-- mediaUrl'i reply olusturulurken HIC gondermiyor (bkz. GroupChatScreen.tsx
-- startReply), bunun yerine sadece "bu bir view-once'du" bilgisini (+ GIF
-- etiketlemesi icin stickerId) tasiyoruz ki cevap bloğu da foto/video/gif/
-- ses balonlarindaki AYNI rozet+etiket gorunumunu kullanabilsin.
alter table public.group_messages
  add column if not exists reply_to_view_once boolean not null default false,
  add column if not exists reply_to_sticker_id text;

create or replace function public.send_group_message(
  gid uuid,
  body text,
  reply_text text default null,
  reply_from_name text default null,
  reply_kind text default null,
  reply_media_url text default null,
  reply_view_once boolean default false,
  reply_sticker_id text default null
)
returns public.group_messages
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_name text;
  result public.group_messages;
begin
  if me is null or trim(body) = '' then
    raise exception 'invalid_request';
  end if;
  if not public.is_group_member(gid, me) then
    raise exception 'not_member';
  end if;

  select name into my_name from public.profiles where id = me;

  insert into public.group_messages (group_id, from_user, from_name, text, reply_to_text, reply_to_from_name, reply_to_kind, reply_to_media_url, reply_to_view_once, reply_to_sticker_id)
  values (gid, me, coalesce(my_name, 'Kullanici'), left(trim(body), 1000), reply_text, reply_from_name, reply_kind, reply_media_url, coalesce(reply_view_once, false), reply_sticker_id)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0053_dm_reply_viewonce.sql =====================
-- 0052_group_reply_viewonce.sql'in DM esdegeri: DM'de bir mesaja yanit
-- verirken, yanitlanan mesaj tek-gorunumluk (view-once) ise cevap
-- alintisinda (hem balon ici hem yazarken alttaki cubukta) gercek icerigin
-- SIZMAMASI icin - mobile tarafi artik gercek mediaUrl'i reply olusturulurken
-- HIC gondermiyor (bkz. DMScreen.tsx startReply), bunun yerine sadece "bu bir
-- view-once'du" bilgisini (+ GIF etiketlemesi icin stickerId) tasiyoruz ki
-- cevap bloğu da foto/video/gif/ses balonlarindaki AYNI rozet+etiket
-- gorunumunu kullanabilsin.
alter table public.dm_messages
  add column if not exists reply_to_view_once boolean not null default false,
  add column if not exists reply_to_sticker_id text;

-- send_dm'in (0036_dm_reply_rich.sql'deki) AYNI govdesi - sadece iki yeni
-- parametre eklendi ve insert'e eklendi.
create or replace function public.send_dm(
  to_user uuid,
  body text,
  reply_text text default null,
  reply_from_name text default null,
  reply_kind text default null,
  reply_media_url text default null,
  reply_view_once boolean default false,
  reply_sticker_id text default null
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

  insert into public.dm_messages (conversation_id, from_user, from_name, text, reply_to_text, reply_to_from_name, reply_to_kind, reply_to_media_url, reply_to_view_once, reply_to_sticker_id, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), left(trim(body), 1000), reply_text, reply_from_name, reply_kind, reply_media_url, coalesce(reply_view_once, false), reply_sticker_id, new_expires_at)
  returning * into result;

  return result;
end;
$$;


-- ===================== 0054_group_rename.sql =====================
-- ---------------------------------------------------------------------
-- RPC: grup ismini degistir - set_group_avatar (0047_groups.sql) ile AYNI
-- kisitlama: SADECE olusturan kisi (created_by). GroupInfoScreen.tsx'teki
-- "ismi/ppyi degistirince kaydet" ozelligi icin.
-- ---------------------------------------------------------------------
create or replace function public.rename_group(gid uuid, new_name text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if trim(new_name) = '' then
    raise exception 'invalid_request';
  end if;
  update public.group_conversations set name = left(trim(new_name), 60)
  where id = gid and created_by = auth.uid();
end;
$$;


-- ===================== 0055_group_admin_management.sql =====================
-- ---------------------------------------------------------------------
-- Grup uye yonetimi: yonetici (admin) rolu + uye cikarma. Kullanici: "Uc
-- noktaya basinca kurucu [...] Yonetici Yap / Gruptan Cikar [...] Hepsini
-- yapalim". Kurucu (group_conversations.created_by) HER ZAMAN ustun -
-- baska bir yonetici tarafindan asla yonetici konumundan alinamaz/
-- cikarilamaz. Sade/duz bir yonetici modeli: HERHANGI bir yonetici sade bir
-- uyeyi yonetici yapabilir/cikarabilir, ama baska bir yoneticiyi
-- yoneticilikten almak/cikarmak icin SADECE kurucu yetkili (yoneticiler
-- birbirine dokunamaz - rooms.ts'teki moderator/lider ayrimiyla AYNI ruh).
-- ---------------------------------------------------------------------
alter table public.group_members add column if not exists is_admin boolean not null default false;

create or replace function public.is_group_admin(gid uuid, uid uuid)
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select exists (
    select 1 from public.group_conversations gc where gc.id = gid and gc.created_by = uid
  ) or exists (
    select 1 from public.group_members gm where gm.group_id = gid and gm.user_id = uid and gm.is_admin
  );
$$;

create or replace function public.set_group_member_admin(gid uuid, target_user uuid, admin boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  creator uuid;
begin
  select created_by into creator from public.group_conversations where id = gid;
  if creator is null then
    raise exception 'not_found';
  end if;
  if target_user = creator then
    raise exception 'cannot_modify_creator';
  end if;
  if admin then
    if not public.is_group_admin(gid, me) then
      raise exception 'not_authorized';
    end if;
  else
    -- Yoneticilikten ALMAK (demote) - yoneticiler birbirine dokunamaz,
    -- SADECE kurucu.
    if me <> creator then
      raise exception 'not_authorized';
    end if;
  end if;
  update public.group_members set is_admin = admin where group_id = gid and user_id = target_user;
end;
$$;

create or replace function public.remove_group_member(gid uuid, target_user uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  creator uuid;
  target_is_admin boolean;
begin
  select created_by into creator from public.group_conversations where id = gid;
  if creator is null then
    raise exception 'not_found';
  end if;
  if target_user = creator then
    raise exception 'cannot_remove_creator';
  end if;
  if not public.is_group_admin(gid, me) then
    raise exception 'not_authorized';
  end if;
  select is_admin into target_is_admin from public.group_members where group_id = gid and user_id = target_user;
  if target_is_admin and me <> creator then
    raise exception 'not_authorized';
  end if;
  delete from public.group_members where group_id = gid and user_id = target_user;
end;
$$;


-- ===================== 0056_profile_name_handle_limits.sql =====================
-- Gorunen isim en fazla 30, kullanici adi (handle) 3-20 karakter.
-- Kullanici adi sadece kucuk Ingilizce harf, rakam, "_" ve "." icerebilir
-- ve HERKESTE FARKLI olmali. Dogum tarihi "YYYY-AA-GG" biciminde, gercek
-- bir tarih olmali (uygulama 15 yas sinirini ayrica kontrol ediyor).
--
-- CHECK constraint yerine trigger kullaniliyor: bu sinirdan ONCE kaydedilmis
-- uzun isimli kullanicilarin profili, isim/kullanici adi DISINDA bir alani
-- (ornegin avatar) guncellendiginde hata vermesin. Kural sadece isim veya
-- kullanici adi yeni yazilirken / degistirilirken uygulanir.

create or replace function public.enforce_profile_name_handle_limits()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' or new.name is distinct from old.name then
    if char_length(new.name) > 30 then
      raise exception 'name_too_long' using errcode = 'check_violation';
    end if;
  end if;

  if new.handle is not null and (tg_op = 'INSERT' or new.handle is distinct from old.handle) then
    if new.handle !~ '^[a-z0-9_.]{3,20}$' then
      raise exception 'invalid_handle' using errcode = 'check_violation';
    end if;
  end if;

  if new.birthday is not null and (tg_op = 'INSERT' or new.birthday is distinct from old.birthday) then
    if new.birthday !~ '^\d{4}-\d{2}-\d{2}$'
       or to_char(to_date(new.birthday, 'YYYY-MM-DD'), 'YYYY-MM-DD') <> new.birthday
       or to_date(new.birthday, 'YYYY-MM-DD') > current_date
       or to_date(new.birthday, 'YYYY-MM-DD') < date '1900-01-01' then
      raise exception 'invalid_birthday' using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_name_handle_limits on public.profiles;
create trigger profiles_name_handle_limits
  before insert or update on public.profiles
  for each row execute procedure public.enforce_profile_name_handle_limits();

-- Yeni kayitta isim e-posta adresinin "@" oncesinden alinir; bu 30
-- karakterden uzun olabilecegi icin kirpiliyor (yoksa kayit hata verirdi).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(split_part(new.email, '@', 1), 'Kullanici'), 30))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Kullanici adi benzersiz olmali. Bu kural gelmeden ONCE ayni kullanici
-- adini alan birden fazla hesap varsa, index olusturulamasin diye hata
-- vermemesi icin EN ESKI hesap adini korur, digerlerinin kullanici adi
-- bosaltilir - o kisiler uygulamaya bir sonraki giriste Profili Duzenle
-- sayfasinda yeni bir kullanici adi secmek zorunda kalir.
update public.profiles p
set handle = null
where p.handle is not null
  and exists (
    select 1 from public.profiles q
    where lower(q.handle) = lower(p.handle)
      and (q.created_at < p.created_at or (q.created_at = p.created_at and q.id < p.id))
  );

create unique index if not exists profiles_handle_unique
  on public.profiles (lower(handle))
  where handle is not null;


-- ===================== 0057_search_users.sql =====================
-- Arkadaslar / Davet Et ekranlarindaki arama cubugu icin TUM kullanicilarda
-- arama: isim ya da kullanici adiyla (basindaki "@" olsa da olmasa da).
-- Kendini ve arasinda engelleme olan (iki yonde de) kisileri dondurmez.
-- En fazla 20 sonuc; once kullanici adi tam eslesen, sonra kullanici adi
-- yazilanla baslayan, sonra isminde gecen kisiler.

create or replace function public.search_users(q text)
returns table (id uuid, name text, handle text, avatar_url text)
language plpgsql
stable
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  term text := lower(trim(both from coalesce(q, '')));
  pattern text;
begin
  if me is null then return; end if;
  term := regexp_replace(term, '^@', '');
  if char_length(term) < 2 then return; end if;
  -- LIKE icindeki ozel karakterler (% _ \) duz metin olarak aransin
  pattern := replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_');

  return query
    select p.id, p.name, p.handle, p.avatar_url
    from public.profiles p
    where p.id <> me
      and not public.is_blocked_either(me, p.id)
      and (
        lower(p.handle) like pattern || '%'
        or lower(p.name) like '%' || pattern || '%'
      )
    order by
      (lower(p.handle) = term) desc,
      (lower(p.handle) like pattern || '%') desc,
      p.name asc
    limit 20;
end;
$$;

grant execute on function public.search_users(text) to authenticated;


-- ===================== 0058_profile_bio_limit.sql =====================
-- Biyografi en fazla 150 karakter (Instagram/TikTok gibi uygulamalardaki
-- yaygin sinir). Uygulama da ayni siniri koyuyor (BIO_MAX).
--
-- 0056'daki isim/kullanici adi kuraliyla AYNI desen: CHECK constraint yerine
-- trigger. Bu sinirdan ONCE yazilmis uzun biyografiler oldugu gibi kalir;
-- profilin baska bir alani (ornegin avatar) guncellendiginde hata vermez.
-- Kural sadece biyografi yeni yazilirken / degistirilirken uygulanir.

create or replace function public.enforce_profile_bio_limit()
returns trigger
language plpgsql
as $$
begin
  if new.bio is not null and (tg_op = 'INSERT' or new.bio is distinct from old.bio) then
    if char_length(new.bio) > 150 then
      raise exception 'bio_too_long' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_bio_limit on public.profiles;
create trigger profiles_bio_limit
  before insert or update on public.profiles
  for each row execute procedure public.enforce_profile_bio_limit();


-- ===================== 0059_history_item_visibility.sql =====================
-- Profildeki Gecmis / Begenilenler kartlarinin "..." menusu - her kaydin
-- KENDI gorunurlugu (Genel/Arkadaslar/Sadece ben) ve "Gecmisten kaldir" /
-- "Begenilerden kaldir" artik veritabanina kaydediliyor. Eskiden sadece
-- ekranda degisiyor, profil yeniden acilinca eski haline donuyordu.

-- Gecmis kaydi: gorunurluk + gizlendi (kaldirildi) bilgisi. Kayit SILINMIYOR,
-- cunku istatistikler (izleme saatleri, platform dagilimi) ayni olaylari
-- kullaniyor - sadece Gecmis sekmesinde artik gosterilmiyor.
alter table public.room_events
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public', 'private', 'friends')),
  add column if not exists hidden_from_history boolean not null default false;

-- Begeni kaydi: gorunurluk. "Begenilerden kaldir" begeninin kendisini siler.
alter table public.room_event_likes
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public', 'private', 'friends'));

-- Donus tipi degistigi (visibility eklendi) icin once eski fonksiyonlar
-- kaldirilmali - "create or replace" donus tipini degistiremiyor.
drop function if exists public.get_user_room_history(uuid, integer);
drop function if exists public.get_user_liked_history(uuid, integer);

create function public.get_user_room_history(target uuid, max_rows integer default 12)
returns table (
  event_id uuid,
  room_code text,
  media_label text,
  media_cover_url text,
  media_type text,
  media_url text,
  participant_count integer,
  created_at timestamptz,
  visibility text
)
language plpgsql
security definer set search_path = public
stable
as $$
declare
  section_visibility text;
begin
  select history_visibility into section_visibility from public.profiles where id = target;
  if not public.can_view_section(target, section_visibility) then
    return;
  end if;
  return query
    select re.id, re.room_code, re.media_label, re.media_cover_url, re.media_type, re.media_url, re.participant_count, re.created_at, re.visibility
    from public.room_events re
    where re.user_id = target
      and re.event_type in ('create', 'join')
      and re.media_label is not null
      and not re.hidden_from_history
      and public.can_view_section(target, re.visibility)
    order by re.created_at desc
    limit max_rows;
end;
$$;

create function public.get_user_liked_history(target uuid, max_rows integer default 12)
returns table (
  event_id uuid,
  room_code text,
  media_label text,
  media_cover_url text,
  media_type text,
  media_url text,
  participant_count integer,
  created_at timestamptz,
  visibility text
)
language plpgsql
security definer set search_path = public
stable
as $$
declare
  section_visibility text;
begin
  select liked_visibility into section_visibility from public.profiles where id = target;
  if not public.can_view_section(target, section_visibility) then
    return;
  end if;
  return query
    select re.id, re.room_code, re.media_label, re.media_cover_url, re.media_type, re.media_url, re.participant_count, rel.created_at, rel.visibility
    from public.room_event_likes rel
    join public.room_events re on re.id = rel.event_id
    where rel.user_id = target
      and public.can_view_section(target, rel.visibility)
    order by rel.created_at desc
    limit max_rows;
end;
$$;

grant execute on function public.get_user_room_history(uuid, integer) to anon, authenticated;
grant execute on function public.get_user_liked_history(uuid, integer) to anon, authenticated;

-- Kendi Gecmis kaydinin gorunurlugunu degistir / Gecmisten kaldir.
-- Sadece kaydin SAHIBI degistirebilir (auth.uid() kontrolu).
create or replace function public.set_history_item_visibility(event uuid, new_visibility text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
begin
  if new_visibility not in ('public', 'private', 'friends') then
    return false;
  end if;
  update public.room_events set visibility = new_visibility
  where id = event and user_id = auth.uid();
  return found;
end;
$$;

create or replace function public.hide_history_item(event uuid)
returns boolean
language plpgsql
security definer set search_path = public
as $$
begin
  update public.room_events set hidden_from_history = true
  where id = event and user_id = auth.uid();
  return found;
end;
$$;

-- Kendi begenisinin gorunurlugunu degistir. (Kaldirmak icin mevcut
-- "room_event_likes_owner_delete" kurali ile begeni satiri silinir.)
create or replace function public.set_liked_item_visibility(event uuid, new_visibility text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
begin
  if new_visibility not in ('public', 'private', 'friends') then
    return false;
  end if;
  update public.room_event_likes set visibility = new_visibility
  where event_id = event and user_id = auth.uid();
  return found;
end;
$$;

grant execute on function public.set_history_item_visibility(uuid, text) to authenticated;
grant execute on function public.hide_history_item(uuid) to authenticated;
grant execute on function public.set_liked_item_visibility(uuid, text) to authenticated;


commit;
