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
