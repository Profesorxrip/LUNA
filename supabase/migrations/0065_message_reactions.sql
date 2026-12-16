-- Mesaj tepkileri KALICI: eskiden DM ve grup tepkileri sunucuda hic
-- tutulmuyor, sadece o an cevrimici olan tarafa anlik iletiliyordu
-- (sohbetten cikip girince kayboluyor, cevrimdisi olan hic gormuyordu).
-- Artik her kullanicinin her mesaja verdigi TEK tepki burada saklanir
-- (ayni kisi ikinci kez tepki verirse eskisinin yerine gecer, emoji null
-- gelirse tepki geri alinir). Anket oylariyla (dm_poll_votes /
-- group_poll_votes) AYNI desen: tablo + sadece ilgililerin okuyabildigi
-- RLS + yazmayi yapan security definer RPC (dogrudan insert/update YOK).

create table if not exists public.dm_message_reactions (
  message_id uuid not null references public.dm_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.dm_message_reactions enable row level security;

drop policy if exists "dm_message_reactions_select_involved" on public.dm_message_reactions;
create policy "dm_message_reactions_select_involved" on public.dm_message_reactions
  for select using (
    exists (
      select 1 from public.dm_messages m
      join public.dm_conversations c on c.id = m.conversation_id
      where m.id = dm_message_reactions.message_id and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
  );

create table if not exists public.group_message_reactions (
  message_id uuid not null references public.group_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.group_message_reactions enable row level security;

drop policy if exists "group_message_reactions_select_member" on public.group_message_reactions;
create policy "group_message_reactions_select_member" on public.group_message_reactions
  for select using (
    exists (
      select 1 from public.group_messages m
      where m.id = group_message_reactions.message_id and public.is_group_member(m.group_id, auth.uid())
    )
  );

-- DM: tepki ver / degistir / geri al (new_emoji null = geri al). Sadece
-- konusmanin iki tarafindan biri cagirabilir.
create or replace function public.set_dm_reaction(target_message uuid, new_emoji text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or target_message is null then
    raise exception 'invalid_request';
  end if;
  if not exists (
    select 1 from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = target_message and (c.user_a = me or c.user_b = me)
  ) then
    raise exception 'not_allowed';
  end if;

  if new_emoji is null or new_emoji = '' then
    delete from public.dm_message_reactions where message_id = target_message and user_id = me;
  else
    insert into public.dm_message_reactions (message_id, user_id, emoji)
    values (target_message, me, new_emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  return true;
end;
$$;

-- Grup: ayni mantik, sadece grup uyesi cagirabilir.
create or replace function public.set_group_reaction(target_message uuid, new_emoji text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or target_message is null then
    raise exception 'invalid_request';
  end if;
  if not exists (
    select 1 from public.group_messages m
    where m.id = target_message and public.is_group_member(m.group_id, me)
  ) then
    raise exception 'not_allowed';
  end if;

  if new_emoji is null or new_emoji = '' then
    delete from public.group_message_reactions where message_id = target_message and user_id = me;
  else
    insert into public.group_message_reactions (message_id, user_id, emoji)
    values (target_message, me, new_emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  return true;
end;
$$;

revoke all on function public.set_dm_reaction(uuid, text) from public;
revoke all on function public.set_group_reaction(uuid, text) from public;
grant execute on function public.set_dm_reaction(uuid, text) to authenticated;
grant execute on function public.set_group_reaction(uuid, text) to authenticated;
