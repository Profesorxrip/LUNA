-- Ayarlar > Oda Ayarlari: kullanicinin KENDI actigi odalarin baslangic
-- degerleri (gizlilik, kontrol modu, sesli sohbet acik/kapali). Bos (null)
-- ise eski davranis: herkese acik + lider kontrolu + sesli sohbet kapali.
-- "Sohbeti cevir" icin zaten default_auto_translate, "yetiskin icerigini
-- gizle" icin hide_adult_content sutunu var; ses seviyeleri cihazda durur.
alter table public.profiles
  add column if not exists room_defaults jsonb;
