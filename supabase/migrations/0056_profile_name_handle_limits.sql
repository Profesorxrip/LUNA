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
