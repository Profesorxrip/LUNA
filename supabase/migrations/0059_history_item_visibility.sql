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
