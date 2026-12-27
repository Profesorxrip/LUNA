-- Gruba iletilen mesajda "Iletildi" yazisi: grup mesajlarina is_forwarded
-- alani ve mesaji gonderdikten hemen sonra isaretleyen kucuk fonksiyon.
-- Kurallar: yalnizca mesajin SAHIBI, son 2 dakika icinde gonderilmis mesaj.

alter table public.group_messages
  add column if not exists is_forwarded boolean not null default false;

create or replace function public.mark_group_forwarded(message_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  changed int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  update public.group_messages
     set is_forwarded = true
   where id = message_id
     and from_user = me
     and created_at > now() - interval '2 minutes';
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.mark_group_forwarded(uuid) from public;
grant execute on function public.mark_group_forwarded(uuid) to authenticated;
