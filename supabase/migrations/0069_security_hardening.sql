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
