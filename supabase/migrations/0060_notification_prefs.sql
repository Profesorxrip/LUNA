-- ---------------------------------------------------------------------
-- Bildirim ayarlari artik GERCEK: Ayarlar > Bildirimler ekranindaki
-- anahtarlar eskiden sadece telefonda tutuluyordu ve sunucu push
-- gonderirken onlara HIC bakmiyordu. Artik:
--   * tercihler profiles.notification_prefs'te tutulur
--     ({"messages": false, ...} - olmayan anahtar = ACIK),
--   * sunucu push gondermeden once get_push_tokens_for_notification ile
--     kategori kapaliysa HIC token almaz,
--   * DM'i "Sessize Al"inmis bir sohbetten (dm_read_state.muted) gelen
--     mesajlar icin de push gonderilmez.
-- ---------------------------------------------------------------------

alter table public.profiles
  add column if not exists notification_prefs jsonb not null default '{}'::jsonb;

-- p_category:
--   'friendRequests' | 'roomInvites' | 'postActivity' | 'announcements' | 'calls'
--   'dm'    -> "messages" ayari + o DM sohbeti sessizdeyse gonderme
--   'group' -> "messages" ayari
--   null    -> her zaman
create or replace function public.get_push_tokens_for_notification(target uuid, p_category text)
returns setof text
language plpgsql
security definer set search_path = public
stable
as $$
declare
  me uuid := auth.uid();
  a uuid; b uuid;
  related boolean;
  prefs jsonb;
  pref_key text;
begin
  if me is null or target is null or me = target then return; end if;
  a := least(me, target); b := greatest(me, target);
  -- get_push_tokens_for_user (0001) ile AYNI iliski kurali + ayni grupta
  -- olmak (grup mesaji bildirimi icin).
  related := exists(select 1 from public.friendships where user_a = a and user_b = b)
    or exists(
      select 1 from public.friend_requests
      where (from_user = me and to_user = target) or (from_user = target and to_user = me)
    )
    or exists(select 1 from public.dm_conversations where user_a = a and user_b = b)
    or exists(
      select 1 from public.group_members gm1
      join public.group_members gm2 on gm2.group_id = gm1.group_id
      where gm1.user_id = me and gm2.user_id = target
    );
  if not related then return; end if;

  if p_category is not null then
    pref_key := case when p_category in ('dm', 'group') then 'messages' else p_category end;
    select notification_prefs into prefs from public.profiles where id = target;
    if coalesce(prefs ->> pref_key, 'true') = 'false' then return; end if;
  end if;

  if p_category = 'dm' and exists(
    select 1 from public.dm_conversations c
    join public.dm_read_state rs on rs.conversation_id = c.id and rs.user_id = target
    where c.user_a = a and c.user_b = b and rs.muted
  ) then
    return;
  end if;

  return query select token from public.push_tokens where user_id = target;
end;
$$;

revoke all on function public.get_push_tokens_for_notification(uuid, text) from public;
grant execute on function public.get_push_tokens_for_notification(uuid, text) to authenticated;
