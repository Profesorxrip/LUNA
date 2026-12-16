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
