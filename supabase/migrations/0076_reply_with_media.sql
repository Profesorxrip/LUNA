-- Yanitlarken medya gonderme: fotograf/video/ses/cikartma/dosya gibi medya
-- mesajlari kendi RPC'leriyle (send_dm_image vb.) eklenir ve bu RPC'ler
-- "yanit" bilgisi almaz. Hepsini tek tek degistirmek yerine, mesaj
-- eklendikten HEMEN SONRA yanit bilgisini baglayan iki kucuk fonksiyon:
--   attach_dm_reply    - ozel mesaj
--   attach_group_reply - grup mesaji
-- Kurallar: yalnizca mesajin SAHIBI, yalnizca yaniti HENUZ olmayan ve son
-- 2 dakika icinde gonderilmis mesaj icin calisir (eski mesajlara sonradan
-- yanit eklenemez).

create or replace function public.attach_dm_reply(
  message_id uuid,
  reply_text text,
  reply_from_name text,
  reply_kind text default null,
  reply_media_url text default null,
  reply_view_once boolean default false,
  reply_sticker_id text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  changed int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if reply_text is null or reply_from_name is null then return false; end if;
  update public.dm_messages
     set reply_to_text = left(reply_text, 1000),
         reply_to_from_name = left(reply_from_name, 200),
         reply_to_kind = reply_kind,
         reply_to_media_url = reply_media_url,
         reply_to_view_once = coalesce(reply_view_once, false),
         reply_to_sticker_id = reply_sticker_id
   where id = message_id
     and from_user = me
     and reply_to_text is null
     and created_at > now() - interval '2 minutes';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

create or replace function public.attach_group_reply(
  message_id uuid,
  reply_text text,
  reply_from_name text,
  reply_kind text default null,
  reply_media_url text default null,
  reply_view_once boolean default false,
  reply_sticker_id text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  changed int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if reply_text is null or reply_from_name is null then return false; end if;
  update public.group_messages
     set reply_to_text = left(reply_text, 1000),
         reply_to_from_name = left(reply_from_name, 200),
         reply_to_kind = reply_kind,
         reply_to_media_url = reply_media_url,
         reply_to_view_once = coalesce(reply_view_once, false),
         reply_to_sticker_id = reply_sticker_id
   where id = message_id
     and from_user = me
     and reply_to_text is null
     and created_at > now() - interval '2 minutes';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.attach_dm_reply(uuid, text, text, text, text, boolean, text) from public;
revoke all on function public.attach_group_reply(uuid, text, text, text, text, boolean, text) from public;
grant execute on function public.attach_dm_reply(uuid, text, text, text, text, boolean, text) to authenticated;
grant execute on function public.attach_group_reply(uuid, text, text, text, text, boolean, text) to authenticated;
