-- LUNA: eksik veritabani adimlari (0019-0077, 0070 haric) tek dosyada.
-- Supabase > SQL Editor'e TAMAMINI yapistirip Run'a basin.
-- Hata olursa hicbir sey degismez (hepsi tek islem).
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
