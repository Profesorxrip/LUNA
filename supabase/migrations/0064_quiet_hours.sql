-- ---------------------------------------------------------------------
-- Rahatsiz etme saatleri: Ayarlar > Bildirimler'de secilen saat araliginda
-- HICBIR bildirim (mesaj, arama, davet...) gonderilmez. Ayar
-- profiles.notification_prefs icinde durur:
--   "quietHours": {"enabled": true, "start": "23:00", "end": "08:00",
--                  "tz": "Europe/Istanbul"}
-- Saat, kullanicinin KENDI saat dilimine gore hesaplanir. Aralik gece
-- yarisini asabilir (23:00 -> 08:00). 0060'taki fonksiyonun aynisi + bu
-- kontrol.
-- ---------------------------------------------------------------------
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
  qh jsonb;
  local_t time;
  qs time;
  qe time;
begin
  if me is null or target is null or me = target then return; end if;
  a := least(me, target); b := greatest(me, target);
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

  select notification_prefs into prefs from public.profiles where id = target;

  if p_category is not null then
    pref_key := case when p_category in ('dm', 'group') then 'messages' else p_category end;
    if coalesce(prefs ->> pref_key, 'true') = 'false' then return; end if;
  end if;

  qh := prefs -> 'quietHours';
  if qh is not null and coalesce(qh ->> 'enabled', 'false') = 'true' then
    -- Bozuk bir saat / saat dilimi kaydi bildirimi ENGELLEMESIN: hata
    -- olursa rahatsiz etme saatleri yok sayilir.
    begin
      local_t := (now() at time zone coalesce(qh ->> 'tz', 'UTC'))::time;
      qs := (qh ->> 'start')::time;
      qe := (qh ->> 'end')::time;
      if (qs < qe and local_t >= qs and local_t < qe)
         or (qs > qe and (local_t >= qs or local_t < qe)) then
        return;
      end if;
    exception when others then
      null;
    end;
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
