-- ---------------------------------------------------------------------
-- Hesap silinirken kullanicinin YUKLEDIGI dosyalar da silinsin diye
-- (bkz. server/src/index.ts "account:delete" -> purgeUserStorage).
-- Diger kovalarda (avatars, gallery, post-images, banners) sahibin kendi
-- klasorunu silme izni zaten vardi; chat-media'da yoktu.
-- ---------------------------------------------------------------------
drop policy if exists "chat_media_owner_delete" on storage.objects;
create policy "chat_media_owner_delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text
  );
