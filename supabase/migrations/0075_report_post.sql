-- 0075: Tek bir PAYLASIM (profil gonderisi) sikayet edilebilsin.
-- submit_report_v2'ye 'post' eklendi: paylasimin yazisi ve fotograflari
-- veritabanindan KENDISI kopyalanir (uydurulamaz); paylasim sonradan silinse
-- bile kopya sikayette kalir. Sikayet edilen kisi her zaman paylasimin sahibi.

create or replace function public.submit_report_v2(
  p_target_user uuid default null,
  p_category text default 'other',
  p_details text default '',
  p_context_type text default null,
  p_context_id text default null,
  p_evidence jsonb default null
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_category text := case when p_category in ('harassment', 'spam', 'inappropriate', 'fakeAccount', 'other') then p_category else 'other' end;
  v_details text := left(trim(coalesce(p_details, '')), 500);
  v_evidence jsonb := p_evidence;
  v_target uuid := p_target_user;
  v_msg_id uuid;
  v_id uuid;
  r record;
begin
  if me is null then raise exception 'invalid_request'; end if;
  if v_evidence is not null and length(v_evidence::text) > 6000 then v_evidence := null; end if;

  if p_context_type in ('dm_message', 'group_message', 'post') then
    begin
      v_msg_id := p_context_id::uuid;
    exception when others then
      v_msg_id := null;
    end;
  end if;

  if p_context_type = 'dm_message' and v_msg_id is not null then
    select m.from_user, m.from_name, m.text, m.created_at into r
    from public.dm_messages m
    join public.dm_conversations c on c.id = m.conversation_id
    where m.id = v_msg_id and (c.user_a = me or c.user_b = me);
    if found then
      v_evidence := jsonb_build_object('verified', true, 'fromUser', r.from_user, 'fromName', r.from_name, 'text', r.text, 'sentAt', r.created_at);
      v_target := coalesce(v_target, r.from_user);
    end if;
  elsif p_context_type = 'group_message' and v_msg_id is not null then
    select m.from_user, m.from_name, m.text, m.created_at, m.group_id into r
    from public.group_messages m
    where m.id = v_msg_id
      and exists (select 1 from public.group_members gm where gm.group_id = m.group_id and gm.user_id = me);
    if found then
      v_evidence := jsonb_build_object('verified', true, 'fromUser', r.from_user, 'fromName', r.from_name, 'text', r.text, 'sentAt', r.created_at, 'groupId', r.group_id);
      v_target := coalesce(v_target, r.from_user);
    end if;
  elsif p_context_type = 'post' and v_msg_id is not null then
    select po.user_id, pr.name as from_name, po.text, po.image_urls, po.poll_question, po.location_name, po.created_at into r
    from public.posts po
    left join public.profiles pr on pr.id = po.user_id
    where po.id = v_msg_id;
    if found then
      v_evidence := jsonb_build_object(
        'verified', true, 'fromUser', r.user_id, 'fromName', r.from_name,
        'text', nullif(concat_ws(E'\n', nullif(r.text, ''), nullif(r.poll_question, '')), ''),
        'imageUrls', to_jsonb(coalesce(r.image_urls, '{}'::text[])),
        'locationName', r.location_name, 'sentAt', r.created_at
      );
      v_target := r.user_id;
    end if;
  end if;

  insert into public.reports (reporter, target_user, reason, category, context_type, context_id, evidence)
  values (
    me, v_target,
    case when v_details = '' then v_category else v_details end,
    v_category, left(p_context_type, 40), left(p_context_id, 200), v_evidence
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_report_v2(uuid, text, text, text, text, jsonb) from public;
grant execute on function public.submit_report_v2(uuid, text, text, text, text, jsonb) to authenticated;
