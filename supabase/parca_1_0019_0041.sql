-- LUNA parca 1/3 (0019-0041). SIRAYLA calistirin: once 1, sonra 2, sonra 3.
-- Tamamini yapistirip Run. Hata olursa bu parca hicbir sey degistirmez.
begin;

-- ===================== 0019_hide_adult_content_default_true.sql =====================
-- "+18 icerik" yeni hesaplarda VARSAYILAN OLARAK KAPALI (gizli) olmali -
-- kullanici kendi istegiyle Profil ayarlarindan (ya da oda icinden, bkz.
-- RoomSettingsSheet.tsx) acana kadar hicbir yetiskin icerigine denk
-- gelmemeli. Mevcut kullanicilarin kendi secimlerine DOKUNULMUYOR, sadece
-- bundan sonra olusturulacak profiller icin varsayilan degisiyor (bkz.
-- 0001_init.sql handle_new_user - orada hide_adult_content acikca
-- yazilmiyor, sutun varsayilanina birakiliyor).
alter table public.profiles
  alter column hide_adult_content set default true;


-- ===================== 0020_dm_image_caption.sql =====================
-- DM gorsel mesajlarina ISTEGE BAGLI bir metin (caption) eklenebilmesi icin
-- send_dm_image'i yeniden tanimliyoruz. Caption bos/yoksa eskisi gibi sabit
-- "📷 Fotoğraf" ozetini kullanmaya devam ediyoruz (bkz. 0015_chat_media.sql).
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


-- ===================== 0021_posts.sql =====================
-- Profil ekranindaki "paylasim akisi" - kullanicinin profilinde gorunen
-- kendi gonderileri (metin + en fazla 2 fotograf + konum adi + etiketlenen
-- kisiler). gallery_photos ile AYNI kalip: ayri tablo + RLS + storage bucket,
-- dogrudan Supabase client'tan (sunucu/socket katmanindan GECMEDEN) okunup
-- yaziliyor - UserProfileScreen.tsx'teki galeri sorgusuyla birebir ayni yontem.
--
-- NOT: Anket (poll) ozelligi bu migration'a DAHIL DEGIL, ayri bir asamada
-- eklenecek.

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

-- Herkes kendi gonderilerini her zaman gorur; baskasinin gonderileri
-- SADECE o kisinin profilindeki "Paylasimlar" gozu acikca (profiles.posts_visible)
-- gorunur - gallery_visible/videos_visible ile ayni kural.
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

-- ---------------------------------------------------------------------
-- post-images storage bucket - gallery bucket'indaki ("0004_gallery_photos.sql")
-- AYNI "sadece kendi klasorune (post-images/<user_id>/...) yaz" deseni.
-- ---------------------------------------------------------------------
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


-- ===================== 0022_profile_banner.sql =====================
-- Profil ekraninin en ustundeki capraz cizgili "bayrak" bandi uzerindeki
-- buyuk kalin baslik - kullanicinin referans tasarimindaki ("BEŞİKTAŞ"
-- yazan serit) ozellik, serbest metin olarak saklaniyor (tutulan takim,
-- slogan, vs. ne yazmak isterse).

alter table public.profiles
  add column if not exists banner_text text;


-- ===================== 0023_profile_location_birthday.sql =====================
-- Profil basligi altindaki "konum" (serbest metin, GPS DEGIL - kullanicinin
-- kendi yazdigi bir yer adi, orn. "MERYEMİN KALBİ") ve "dogum tarihi" -
-- kullanicinin referans tasarimindaki pin/hediye ikonlu satirlar.

alter table public.profiles
  add column if not exists profile_location text,
  add column if not exists birthday text;


-- ===================== 0024_activity_stats_full_history.sql =====================
-- Ayarlar > "Istatistikler" ekranindaki Gunluk Saatler grafigi SADECE son 9
-- gunu gosteriyordu (bkz. 0003_profile_stats_and_history.sql - days default
-- 9). Kullanici: "Girdigim her gun gozukmeli, 2 gunde olsa 2500 gunde olsa" -
-- varsayilani NULL yapip gun filtresini kaldiriyoruz, boylece "daily" artik
-- kullanicinin GERCEK oturumu olan HER gunu (hesabin yasina bakmaksizin)
-- donduruyor; "days" parametresi (gecmis uyumluluk icin) verilirse hala
-- calisir, verilmezse (ya da NULL gecilirse) tum gecmisi kapsar.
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


-- ===================== 0025_user_platform_stats.sql =====================
-- Ayarlar > "İstatistikler" ekranina "Platformlar" halka (donut) grafigi
-- icin - kullanicinin odalarda GERCEKTEN ne izledigini (YouTube/Netflix/
-- Disney+/... ya da taninmayan bir site icin "Diğer") saat bazinda
-- dondurur. get_user_activity_stats'teki (bkz. 0003_profile_stats_and_
-- history.sql) AYNI create/join + lead("leave") oturum esleme mantigini
-- kullanir, sadece gunlere degil media_type/media_url'e gore gruplar.
-- Platform-domain eslemesi mobile/src/utils/media.ts'teki EXTERNAL_PLATFORMS
-- listesiyle AYNI (kasitli olarak - kullanici arayuzunde gorduklerinin
-- aynisi burada da saniliyor).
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


-- ===================== 0026_profile_banner_photo.sql =====================
-- Kapak alani aslinda bir FOTOGRAF olarak tasarlanmisti (0022_profile_
-- banner.sql'deki referans - "BEŞİKTAŞ yazan şerit" - bir fotograf
-- uzerine yazilmis metindi, sadece metin saklanmisti). Gercek bir kapak
-- fotografi yuklenebilsin diye banner_url ekleniyor - banner_text ile
-- birlikte var olabilir (foto varsa onun UZERINE, yoksa cizgili desenin
-- uzerine yazilir).

alter table public.profiles
  add column if not exists banner_url text;

-- avatars bucket'iyla AYNI desen (0001_init.sql) - herkes okuyabilir,
-- sadece sahibi "banners/<user_id>/..." klasorune yazabilir.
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


-- ===================== 0027_post_polls.sql =====================
-- Gonderi anketleri (poll) - 0021_posts.sql'de "ayri bir asamada eklenecek"
-- diye not edilen ozellik. posts tablosuna soru+secenekler eklenir, oylar
-- AYRI bir tabloda (post_poll_votes) tutulur ki bir kullanici bir ankete
-- sadece bir kez (ya da oyunu degistirerek) oy versin - primary key
-- (post_id,user_id) bunu garanti eder.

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

-- Oy sayilari, gonderiyi gorebilen HERKESCE gorulebilir olmali (anket
-- sonuclarinin gosterilebilmesi icin) - posts_select ile AYNI gorunurluk
-- kurali uygulanir.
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


-- ===================== 0028_section_visibility.sql =====================
-- Profil sekmelerinin (Gonderiler/Etiketlenenler/Gecmis/Begenilenler) her
-- biri icin ayri Genel/Ozel/Arkadaslar gorunurlugu - eskiden bu dort bolumu
-- idare eden basit acik/kapali alanlarin (posts_visible, ve Gecmis/Begenilenler
-- icin PAYLASILAN gallery_visible/videos_visible cifti) yerine geciyor. Eski
-- alanlar veri kaybini onlemek icin SILINMIYOR, sadece artik kullanilmiyor.

alter table public.profiles
  add column if not exists posts_visibility text not null default 'public'
    check (posts_visibility in ('public', 'private', 'friends')),
  add column if not exists tagged_visibility text not null default 'public'
    check (tagged_visibility in ('public', 'private', 'friends')),
  add column if not exists history_visibility text not null default 'public'
    check (history_visibility in ('public', 'private', 'friends')),
  add column if not exists liked_visibility text not null default 'public'
    check (liked_visibility in ('public', 'private', 'friends'));

-- Eski basit acik/kapali tercihlerden veri tasi (true->public, false->private) -
-- Gecmis ve Begenilenler eskiden AYNI cift (gallery_visible OR videos_visible)
-- tarafindan idare ediliyordu, o yuzden ikisi de ayni baslangic degerini alir.
update public.profiles set posts_visibility = case when posts_visible then 'public' else 'private' end;
update public.profiles set history_visibility = case when (gallery_visible or videos_visible) then 'public' else 'private' end;
update public.profiles set liked_visibility = case when (gallery_visible or videos_visible) then 'public' else 'private' end;

-- Iki kullanicinin arkadas olup olmadigini kontrol eden ortak yardimci -
-- friendships tablosu (user_a < user_b) PK'siyla tek satir = arkadaslik.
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

-- "owner" kisinin bir bolumu "visibility" tercihiyle, su an giris yapmis
-- kullaniciya (auth.uid()) gosterip gostermeyecegini hesaplayan ortak kural -
-- posts RLS'inden de, get_user_room_history/get_user_liked_history
-- fonksiyonlarindan da cagrilir.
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

-- posts RLS (0021) - eskiden sadece "posts_visible" acik mi diye bakiyordu,
-- simdi 3'lu posts_visibility'e gore can_view_section kullaniyor.
drop policy if exists "posts_select" on public.posts;
create policy "posts_select" on public.posts
  for select using (
    user_id = auth.uid()
    or public.can_view_section(user_id, (select posts_visibility from public.profiles where id = posts.user_id))
  );

-- post_poll_votes RLS (0027) AYNI posts_select kuralina atifta bulunuyordu -
-- oradaki posts_visible kontrolu de guncellenir.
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

-- get_user_room_history (Gecmis) / get_user_liked_history (Begenilenler) -
-- artik PAYLASILAN gallery_visible/videos_visible yerine kendi BAGIMSIZ
-- alanlarini (history_visibility / liked_visibility) kullaniyor.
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


-- ===================== 0029_post_visibility.sql =====================
-- Her GONDERININ KENDI Genel/Ozel/Arkadaslar secimi - 0028_section_
-- visibility.sql'deki posts_visibility ile KARISTIRILMAMALI: o profildeki
-- TUM "Gonderiler" sekmesinin gorunurlugu, bu ise composer'daki "GENEL"
-- rozetinden secilen, HER gonderiye ozel gorunurluk.

alter table public.posts
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public', 'private', 'friends'));

-- posts_select (0021, 0028'de guncellenmisti) artik HEM profilin genel
-- Gonderiler sekni izni (posts_visibility) HEM de gonderinin kendi
-- gorunurlugunu (visibility) birlikte kontrol eder.
drop policy if exists "posts_select" on public.posts;
create policy "posts_select" on public.posts
  for select using (
    user_id = auth.uid()
    or (
      public.can_view_section(user_id, (select posts_visibility from public.profiles where id = posts.user_id))
      and public.can_view_section(user_id, visibility)
    )
  );


-- ===================== 0030_remove_post_tag.sql =====================
-- Etiketlenen kullanicinin "Etiketler" sekmesindeki bir gonderiden KENDI
-- etiketini kaldirmasi - gonderinin sahibi degilse 0021'deki
-- "posts_owner_update" (user_id = auth.uid()) RLS politikasi bu satiri
-- gormesine bile izin verse de UPDATE'i reddeder. Bu yuzden SADECE
-- auth.uid()'i tagged_user_ids dizisinden cikarabilen, baska hicbir
-- sutuna ya da baska bir kullanicinin etiketine dokunamayan guvenli bir
-- SECURITY DEFINER fonksiyon.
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


-- ===================== 0031_tag_visibility.sql =====================
-- "Etiketler" sekmesindeki bir gonderi SENIN degil, SENI etiketleyen
-- baskasinin gonderisi - bu yuzden gonderinin KENDI gorunurlugunu (posts.
-- visibility, yazarin sectigi) DEGISTIREMEZSIN. Burada ayri bir kavram:
-- "bu etiketlenmemin BENIM profilimde kimlere gorunecegi" - her etiketlenen
-- kullanicinin KENDI gonderi-etiket cifti icin sectigi, yazarin
-- gorunurlugunden BAGIMSIZ bir ayar.
create table if not exists public.post_tag_visibility (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  visibility text not null default 'public' check (visibility in ('public', 'private', 'friends')),
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.post_tag_visibility enable row level security;

-- Profilindeki "Etiketler" sekmesini kim gorebiliyorsa (can_view_section
-- zaten client tarafinda bu satirlari 0028'deki profiles.tagged_visibility
-- ile birlikte filtreler) bu ayari da OKUYABILIR - sadece kendi etiketini
-- YAZABILIR/GUNCELLEYEBILIR.
create policy "post_tag_visibility_select" on public.post_tag_visibility
  for select using (true);

create policy "post_tag_visibility_upsert" on public.post_tag_visibility
  for insert with check (user_id = auth.uid());

create policy "post_tag_visibility_update" on public.post_tag_visibility
  for update using (user_id = auth.uid());


-- ===================== 0032_dm_conversation_state.sql =====================
-- ---------------------------------------------------------------------
-- DM listesi uzun-basma menusu (Sabitle/Sessize Al/Arsivle/Sil) icin
-- kisiye OZEL (sadece BANA ait, karsi tarafi etkilemeyen) durum alanlari.
-- dm_read_state zaten (conversation_id, user_id) bazinda kisiye ozel bir
-- tablo oldugu icin oraya eklendi.
-- ---------------------------------------------------------------------
alter table public.dm_read_state add column if not exists pinned boolean not null default false;
alter table public.dm_read_state add column if not exists muted boolean not null default false;
alter table public.dm_read_state add column if not exists archived boolean not null default false;
alter table public.dm_read_state add column if not exists manual_unread boolean not null default false;
-- "Sohbeti sil" - karsi tarafi etkilemeyen, SADECE benim listemden gizleyen
-- yumusak silme. hidden_at'tan SONRA gelen yeni bir mesaj sohbeti otomatik
-- geri getirir (bkz. dm.ts listConversations filtresi).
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

-- p_unread true -> "Okunmadi olarak isaretle" (gercek last_seen_at'e
-- DOKUNMAZ, zaten okunmus eski mesajlarin ustune manuel bir "okunmadi"
-- rozeti bindirir). p_unread false -> "Okundu olarak isaretle", mark_dm_seen
-- ile AYNI sekilde last_seen_at'i simdiye ceker.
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


-- ===================== 0033_dm_message_kinds.sql =====================
-- DM'de foto disinda sesli mesaj / konum / genel dosya gonderebilmek icin -
-- hepsi "chat-media" bucket'ini (foto ile AYNI owner-write/public-read
-- deseni, bkz. 0015_chat_media.sql) kullanir, konum haric (o sadece iki
-- sayi, hic dosya yuklenmez).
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

-- Var olan satirlar: media_url dolu olan HER satir (0015'ten beri) zaten
-- bir fotografti - gecmise donuk olarak isaretliyoruz.
update public.dm_messages set kind = 'photo' where media_url is not null;

-- send_dm_image'i de ARTIK kind='photo' yazacak sekilde yeniden tanimliyoruz
-- (0020_dm_image_caption.sql ile AYNI govde, sadece kind eklendi).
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

-- send_dm_image'in sesli mesaj icin kardesi - ayni engelleme/arkadaslik
-- kurallari, sabit bir ozet metni ("🎤 Sesli mesaj").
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

-- Konum paylasimi - dosya yok, sadece iki koordinat. "Gercek canli oda
-- haritasi" (room:location, bkz. rooms.ts) ile KARISTIRILMASIN: bu TEK
-- SEFERLIK, kalici bir mesaj (anlik konumun bir "fotografi" gibi).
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

-- Genel dosya (pdf/zip/vb.) - client "chat-media" bucket'ina kendisi yukler
-- (foto ile ayni), buraya sadece ortaya cikan public URL + dosya bilgisi gelir.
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
