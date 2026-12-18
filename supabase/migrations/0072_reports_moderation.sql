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
