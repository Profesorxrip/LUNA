-- LUNA parca 3/6 (0042-0049). SIRAYLA calistirin: 1, 2, 3, 4, 5, 6.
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


commit;
