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
