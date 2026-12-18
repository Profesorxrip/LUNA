-- ---------------------------------------------------------------------
-- !!! BUNU, SUNUCUYA "SUPABASE_SERVICE_ROLE_KEY" EKLENDIKTEN SONRA CALISTIR !!!
--
-- Bildirim anahtarlarini (push token) kullanicinin kendi oturumuyla veren
-- eski fonksiyonlari kapatir (denetim listesi madde 11). Bundan sonra
-- anahtarlari yalnizca sunucu (0069'daki
-- get_push_tokens_for_notification_admin, service_role ile) okuyabilir.
--
-- Sunucuda anahtar YOKKEN calistirilirsa: uygulama calismaya devam eder
-- ama telefona bildirim GITMEZ (anahtar eklenince duzelir).
-- ---------------------------------------------------------------------
revoke all on function public.get_push_tokens_for_notification(uuid, text) from public, anon, authenticated;
revoke all on function public.get_push_tokens_for_user(uuid) from public, anon, authenticated;
