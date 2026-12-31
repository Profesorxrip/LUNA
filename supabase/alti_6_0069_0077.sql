-- LUNA parca 6/6 (0069-0077). SIRAYLA calistirin: 1, 2, 3, 4, 5, 6.
-- Tamamini yapistirip Run. Hata olursa bu parca hicbir sey degistirmez.
begin;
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
