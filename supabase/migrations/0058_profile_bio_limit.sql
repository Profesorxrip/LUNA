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
