-- ---------------------------------------------------------------------
-- Mesaj listesi hizlandirma.
--
-- Eskiden liste her acildiginda sunucu, kullanicinin TUM sohbetlerindeki
-- ve gruplarindaki TUM mesajlari cekip sadece sonuncusunu kullaniyordu.
-- Bu fonksiyonlar ayni bilgiyi (her sohbetin son mesaji + okunmamis sayisi)
-- veritabaninda hesaplayip sadece gereken satirlari doner.
--
-- Hepsi SECURITY INVOKER: mevcut satir guvenligi (RLS) aynen gecerlidir,
-- ustune "sadece benim sohbetlerim" filtresi de acikca yazilmistir.
-- ---------------------------------------------------------------------

-- Her kisi sohbetimin (benden silinmemis) en son mesaji.
create or replace function public.get_my_dm_last_messages()
returns setof public.dm_messages
language sql
stable
security invoker set search_path = public
as $$
  select distinct on (m.conversation_id) m.*
  from public.dm_messages m
  join public.dm_conversations c on c.id = m.conversation_id
  where (c.user_a = auth.uid() or c.user_b = auth.uid())
    and not (auth.uid() = any (m.deleted_for))
  order by m.conversation_id, m.created_at desc;
$$;

-- Her kisi sohbetimde, en son baktigimdan sonra KARSI TARAFIN yazdigi
-- (benden silinmemis) mesaj sayisi. Hic bakmadiysam hepsi sayilir.
create or replace function public.get_my_dm_unread_counts()
returns table (conversation_id uuid, unread_count integer)
language sql
stable
security invoker set search_path = public
as $$
  select m.conversation_id, count(*)::integer
  from public.dm_messages m
  join public.dm_conversations c on c.id = m.conversation_id
  left join public.dm_read_state rs on rs.conversation_id = c.id and rs.user_id = auth.uid()
  where (c.user_a = auth.uid() or c.user_b = auth.uid())
    and m.from_user <> auth.uid()
    and not (auth.uid() = any (m.deleted_for))
    and (rs.last_seen_at is null or m.created_at > rs.last_seen_at)
  group by m.conversation_id;
$$;

-- Uyesi oldugum her grubun (benden silinmemis) en son mesaji.
create or replace function public.get_my_group_last_messages()
returns setof public.group_messages
language sql
stable
security invoker set search_path = public
as $$
  select distinct on (m.group_id) m.*
  from public.group_messages m
  join public.group_members gm on gm.group_id = m.group_id and gm.user_id = auth.uid()
  where not (auth.uid() = any (m.deleted_for))
  order by m.group_id, m.created_at desc;
$$;

revoke all on function public.get_my_dm_last_messages() from public, anon;
revoke all on function public.get_my_dm_unread_counts() from public, anon;
revoke all on function public.get_my_group_last_messages() from public, anon;
grant execute on function public.get_my_dm_last_messages() to authenticated;
grant execute on function public.get_my_dm_unread_counts() to authenticated;
grant execute on function public.get_my_group_last_messages() to authenticated;

-- "Okunmamis" sayimi karsi tarafin mesajlarini zamana gore taradigi icin.
create index if not exists dm_messages_convo_sender_time_idx
  on public.dm_messages (conversation_id, from_user, created_at);
