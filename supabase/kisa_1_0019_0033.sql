begin;
alter table public.profiles
  alter column hide_adult_content set default true;
create or replace function public.send_dm_image(
  to_user uuid,
  media_url text,
  is_adult boolean default false,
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
  message_text := coalesce(nullif(trim(caption), ''), '📷 Fotoğraf');
  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, is_adult, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, media_url, is_adult, new_expires_at)
  returning * into result;
  return result;
end;
$$;
alter table public.profiles
  add column if not exists posts_visible boolean not null default true;
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text,
  image_urls text[] not null default '{}',
  location_name text,
  tagged_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists posts_user_id_idx on public.posts (user_id, created_at desc);
alter table public.posts enable row level security;
create policy "posts_select" on public.posts
  for select using (
    user_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = posts.user_id and p.posts_visible)
  );
create policy "posts_owner_insert" on public.posts
  for insert with check (user_id = auth.uid());
create policy "posts_owner_update" on public.posts
  for update using (user_id = auth.uid());
create policy "posts_owner_delete" on public.posts
  for delete using (user_id = auth.uid());
insert into storage.buckets (id, name, public)
values ('post-images', 'post-images', true)
on conflict (id) do nothing;
create policy "post_images_public_read" on storage.objects
  for select using (bucket_id = 'post-images');
create policy "post_images_owner_write" on storage.objects
  for insert with check (
    bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "post_images_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text
  );
alter table public.profiles
  add column if not exists banner_text text;
alter table public.profiles
  add column if not exists profile_location text,
  add column if not exists birthday text;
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
    coalesce((select sum(hours) from durations), 0),
    coalesce((select max(hours) from durations), 0),
    coalesce((select max(participant_count) from durations), 0),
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
    );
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
alter table public.profiles
  add column if not exists banner_url text;
insert into storage.buckets (id, name, public)
values ('banners', 'banners', true)
on conflict (id) do nothing;
create policy "banner_public_read" on storage.objects
  for select using (bucket_id = 'banners');
create policy "banner_owner_write" on storage.objects
  for insert with check (
    bucket_id = 'banners' and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "banner_owner_update" on storage.objects
  for update using (
    bucket_id = 'banners' and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "banner_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'banners' and (storage.foldername(name))[1] = auth.uid()::text
  );
alter table public.posts
  add column if not exists poll_question text,
  add column if not exists poll_options text[],
  add column if not exists poll_option_images text[];
create table if not exists public.post_poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index int not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_poll_votes enable row level security;
create policy "post_poll_votes_select" on public.post_poll_votes
  for select using (
    exists (
      select 1 from public.posts p
      where p.id = post_poll_votes.post_id
      and (
        p.user_id = auth.uid()
        or exists (select 1 from public.profiles pr where pr.id = p.user_id and pr.posts_visible)
      )
    )
  );
create policy "post_poll_votes_owner_insert" on public.post_poll_votes
  for insert with check (user_id = auth.uid());
create policy "post_poll_votes_owner_update" on public.post_poll_votes
  for update using (user_id = auth.uid());
create policy "post_poll_votes_owner_delete" on public.post_poll_votes
  for delete using (user_id = auth.uid());
alter table public.profiles
  add column if not exists posts_visibility text not null default 'public'
    check (posts_visibility in ('public', 'private', 'friends')),
  add column if not exists tagged_visibility text not null default 'public'
    check (tagged_visibility in ('public', 'private', 'friends')),
  add column if not exists history_visibility text not null default 'public'
    check (history_visibility in ('public', 'private', 'friends')),
  add column if not exists liked_visibility text not null default 'public'
    check (liked_visibility in ('public', 'private', 'friends'));
update public.profiles set posts_visibility = case when posts_visible then 'public' else 'private' end;
update public.profiles set history_visibility = case when (gallery_visible or videos_visible) then 'public' else 'private' end;
update public.profiles set liked_visibility = case when (gallery_visible or videos_visible) then 'public' else 'private' end;
create or replace function public.is_friend_of(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where f.user_a = least(a, b) and f.user_b = greatest(a, b)
  );
$$;
create or replace function public.can_view_section(owner uuid, visibility text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() = owner then true
    when visibility = 'public' then true
    when visibility = 'friends' then public.is_friend_of(auth.uid(), owner)
    else false
  end;
$$;
drop policy if exists "posts_select" on public.posts;
create policy "posts_select" on public.posts
  for select using (
    user_id = auth.uid()
    or public.can_view_section(user_id, (select posts_visibility from public.profiles where id = posts.user_id))
  );
drop policy if exists "post_poll_votes_select" on public.post_poll_votes;
create policy "post_poll_votes_select" on public.post_poll_votes
  for select using (
    exists (
      select 1 from public.posts p
      where p.id = post_poll_votes.post_id
      and (
        p.user_id = auth.uid()
        or public.can_view_section(p.user_id, (select posts_visibility from public.profiles where id = p.user_id))
      )
    )
  );
create or replace function public.get_user_room_history(target uuid, max_rows integer default 12)
returns table (
  event_id uuid,
  room_code text,
  media_label text,
  media_cover_url text,
  media_type text,
  media_url text,
  participant_count integer,
  created_at timestamptz
)
language plpgsql
security definer set search_path = public
stable
as $$
declare
  visibility text;
begin
  select history_visibility into visibility from public.profiles where id = target;
  if not public.can_view_section(target, visibility) then
    return;
  end if;
  return query
    select re.id, re.room_code, re.media_label, re.media_cover_url, re.media_type, re.media_url, re.participant_count, re.created_at
    from public.room_events re
    where re.user_id = target and re.event_type in ('create', 'join') and re.media_label is not null
    order by re.created_at desc
    limit max_rows;
end;
$$;
create or replace function public.get_user_liked_history(target uuid, max_rows integer default 12)
returns table (
  event_id uuid,
  room_code text,
  media_label text,
  media_cover_url text,
  media_type text,
  media_url text,
  participant_count integer,
  created_at timestamptz
)
language plpgsql
security definer set search_path = public
stable
as $$
declare
  visibility text;
begin
  select liked_visibility into visibility from public.profiles where id = target;
  if not public.can_view_section(target, visibility) then
    return;
  end if;
  return query
    select re.id, re.room_code, re.media_label, re.media_cover_url, re.media_type, re.media_url, re.participant_count, rel.created_at
    from public.room_event_likes rel
    join public.room_events re on re.id = rel.event_id
    where rel.user_id = target
    order by rel.created_at desc
    limit max_rows;
end;
$$;
alter table public.posts
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public', 'private', 'friends'));
drop policy if exists "posts_select" on public.posts;
create policy "posts_select" on public.posts
  for select using (
    user_id = auth.uid()
    or (
      public.can_view_section(user_id, (select posts_visibility from public.profiles where id = posts.user_id))
      and public.can_view_section(user_id, visibility)
    )
  );
create or replace function public.remove_my_tag(target_post_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.posts
  set tagged_user_ids = array_remove(tagged_user_ids, auth.uid())
  where id = target_post_id
    and auth.uid() = any(tagged_user_ids);
end;
$$;
grant execute on function public.remove_my_tag(uuid) to authenticated;
create table if not exists public.post_tag_visibility (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  visibility text not null default 'public' check (visibility in ('public', 'private', 'friends')),
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_tag_visibility enable row level security;
create policy "post_tag_visibility_select" on public.post_tag_visibility
  for select using (true);
create policy "post_tag_visibility_upsert" on public.post_tag_visibility
  for insert with check (user_id = auth.uid());
create policy "post_tag_visibility_update" on public.post_tag_visibility
  for update using (user_id = auth.uid());
alter table public.dm_read_state add column if not exists pinned boolean not null default false;
alter table public.dm_read_state add column if not exists muted boolean not null default false;
alter table public.dm_read_state add column if not exists archived boolean not null default false;
alter table public.dm_read_state add column if not exists manual_unread boolean not null default false;
alter table public.dm_read_state add column if not exists hidden_at timestamptz;
create or replace function public.set_dm_pinned(other_user uuid, p_pinned boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
begin
  a := least(me, other_user); b := greatest(me, other_user);
  select id into convo_id from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then return; end if;
  insert into public.dm_read_state (conversation_id, user_id, last_seen_at, pinned)
  values (convo_id, me, to_timestamp(0), p_pinned)
  on conflict (conversation_id, user_id) do update set pinned = p_pinned;
end;
$$;
create or replace function public.set_dm_muted(other_user uuid, p_muted boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
begin
  a := least(me, other_user); b := greatest(me, other_user);
  select id into convo_id from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then return; end if;
  insert into public.dm_read_state (conversation_id, user_id, last_seen_at, muted)
  values (convo_id, me, to_timestamp(0), p_muted)
  on conflict (conversation_id, user_id) do update set muted = p_muted;
end;
$$;
create or replace function public.set_dm_archived(other_user uuid, p_archived boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
begin
  a := least(me, other_user); b := greatest(me, other_user);
  select id into convo_id from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then return; end if;
  insert into public.dm_read_state (conversation_id, user_id, last_seen_at, archived)
  values (convo_id, me, to_timestamp(0), p_archived)
  on conflict (conversation_id, user_id) do update set archived = p_archived;
end;
$$;
create or replace function public.set_dm_manual_unread(other_user uuid, p_unread boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
begin
  a := least(me, other_user); b := greatest(me, other_user);
  select id into convo_id from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then return; end if;
  if p_unread then
    insert into public.dm_read_state (conversation_id, user_id, last_seen_at, manual_unread)
    values (convo_id, me, to_timestamp(0), true)
    on conflict (conversation_id, user_id) do update set manual_unread = true;
  else
    insert into public.dm_read_state (conversation_id, user_id, last_seen_at, manual_unread)
    values (convo_id, me, now(), false)
    on conflict (conversation_id, user_id) do update set manual_unread = false, last_seen_at = now();
  end if;
end;
$$;
create or replace function public.hide_dm_conversation(other_user uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  convo_id uuid;
begin
  a := least(me, other_user); b := greatest(me, other_user);
  select id into convo_id from public.dm_conversations where user_a = a and user_b = b;
  if convo_id is null then return; end if;
  insert into public.dm_read_state (conversation_id, user_id, last_seen_at, hidden_at)
  values (convo_id, me, to_timestamp(0), now())
  on conflict (conversation_id, user_id) do update set hidden_at = now();
end;
$$;
alter table public.dm_messages
  add column if not exists kind text not null default 'text',
  add column if not exists duration_ms integer,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists file_name text,
  add column if not exists file_size bigint,
  add column if not exists mime_type text;
alter table public.dm_messages
  add constraint dm_messages_kind_check check (kind in ('text', 'photo', 'voice', 'location', 'file'));
update public.dm_messages set kind = 'photo' where media_url is not null;
create or replace function public.send_dm_image(
  to_user uuid,
  media_url text,
  is_adult boolean default false,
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
  message_text := coalesce(nullif(trim(caption), ''), '📷 Fotoğraf');
  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, is_adult, kind, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), message_text, media_url, is_adult, 'photo', new_expires_at)
  returning * into result;
  return result;
end;
$$;
create or replace function public.send_dm_voice(
  to_user uuid,
  media_url text,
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
  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, kind, duration_ms, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '🎤 Sesli mesaj', media_url, 'voice', duration_ms, new_expires_at)
  returning * into result;
  return result;
end;
$$;
create or replace function public.send_dm_location(
  to_user uuid,
  latitude double precision,
  longitude double precision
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
  if me is null or to_user is null or latitude is null or longitude is null then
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
  insert into public.dm_messages (conversation_id, from_user, from_name, text, kind, latitude, longitude, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '📍 Konum', 'location', latitude, longitude, new_expires_at)
  returning * into result;
  return result;
end;
$$;
create or replace function public.send_dm_file(
  to_user uuid,
  media_url text,
  file_name text,
  file_size bigint default null,
  mime_type text default null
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
  insert into public.dm_messages (conversation_id, from_user, from_name, text, media_url, kind, file_name, file_size, mime_type, expires_at)
  values (convo_id, me, coalesce(my_name, 'Kullanici'), '📎 ' || file_name, media_url, 'file', file_name, file_size, mime_type, new_expires_at)
  returning * into result;
  return result;
end;
$$;
commit;
