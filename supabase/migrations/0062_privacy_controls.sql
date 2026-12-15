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
