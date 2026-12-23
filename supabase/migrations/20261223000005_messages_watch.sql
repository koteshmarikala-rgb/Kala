-- Private messages between connected people, and Watch: the videos people have shared.

-- ---------- messages ----------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles on delete cascade,
  recipient_id uuid not null references public.profiles on delete cascade check (recipient_id <> sender_id),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
create index on public.messages (sender_id, created_at desc);
create index on public.messages (recipient_id) where read_at is null;
-- No policies and no rights on purpose: messages are only reached through the functions below, which give people their own.
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
create trigger close_reports after delete on public.messages for each row execute function private.after_work_gone();

alter table public.reports drop constraint reports_target_type_check,
  add constraint reports_target_type_check check (target_type in ('work', 'comment', 'profile', 'theatre', 'message'));

create function public.send_message(person uuid, message text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  if not exists (select 1 from private.connected_ids(me) x where x = person) then perform private.fail('not_allowed', 'You can only message people you’re connected with.'); end if;
  if (select count(*) from public.messages where sender_id = me and created_at > now() - interval '1 hour') >= 120 then
    perform private.fail('rate_limited', 'You’ve reached the limit for messages this hour. Try again later.'); end if;
  insert into public.messages (sender_id, recipient_id, body) values (me, person, btrim(message));
end $$;

create function private.message_json(m public.messages) returns jsonb language sql stable set search_path = '' as
  $$ select jsonb_build_object('id', m.id, 'mine', m.sender_id = auth.uid(), 'body', m.body, 'createdAt', m.created_at) $$;

-- Everyone the caller has written with or could write to. Someone who blocked, or is blocked, isn't listed.
create function public.conversations() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  return (with connected as materialized (select x as id from private.connected_ids(me) x),
    written as materialized (select distinct on (o.id) o.id, m as last, m.created_at from public.messages m
      cross join lateral (select case when m.sender_id = me then m.recipient_id else m.sender_id end as id) o
      where me in (m.sender_id, m.recipient_id) order by o.id, m.created_at desc),
    unread as materialized (select sender_id as id, count(*) as n from public.messages where recipient_id = me and read_at is null group by 1),
    people as (select id from connected union select id from written)
    select coalesce(jsonb_agg(jsonb_build_object('person', person.j, 'last', case when w.id is not null then private.message_json(w.last) end, 'unread', coalesce(u.n, 0), 'canSend', c.id is not null)
      order by w.created_at desc nulls last, person.j ->> 'displayName'), '[]')
    from people p left join written w using (id) left join unread u using (id) left join connected c using (id) cross join lateral (select private.person_json(p.id) as j) person
    where person.j is not null);
end $$;

-- The newest messages with one person, oldest first.
create function public.conversation(name text, most int default 60) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.need_member(); them uuid; person jsonb;
begin
  select id into them from public.profiles where username = name and id <> me;
  person := private.person_json(them);
  if person is null then perform private.fail('not_available', 'This conversation isn’t available.'); end if;
  return (with latest as (select m, m.created_at, row_number() over (order by m.created_at desc, m.id) as n from public.messages m
      where least(m.sender_id, m.recipient_id) = least(me, them) and greatest(m.sender_id, m.recipient_id) = greatest(me, them) order by m.created_at desc, m.id limit least(most, 2000) + 1)
    select jsonb_build_object('person', person, 'canSend', exists (select 1 from private.connected_ids(me) x where x = them), 'hasMore', count(*) > least(most, 2000),
      'messages', coalesce(jsonb_agg(private.message_json(m) order by n desc) filter (where n <= least(most, 2000)), '[]')) from latest);
end $$;

create function public.mark_conversation_read(person uuid) returns void language sql security definer set search_path = '' as
  $$ update public.messages set read_at = now() where recipient_id = auth.uid() and sender_id = person and read_at is null $$;

create or replace function public.badges() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'notifications', (select count(distinct case when kind in ('follow', 'like', 'collect') then kind || coalesce(work_id::text, '') || (created_at at time zone 'UTC')::date else id::text end) from public.notifications where user_id = auth.uid() and read_at is null),
    'requests', (select count(*) from public.connections c where c.recipient_id = auth.uid() and c.status = 'pending' and private.looks_pending(c)),
    'messages', (select count(distinct sender_id) from public.messages where recipient_id = auth.uid() and read_at is null and not private.blocked_with(sender_id)),
    'reports', case when private.is_admin() then (select count(*) from public.reports where status = 'open') else 0 end) $$;

-- ---------- reporting a message ----------
-- Only the person who received a message can report it, and moderators see that one message, never the conversation.
create or replace function public.report(kind text, target uuid, why text, message text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); owner uuid;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then perform private.fail('rate_limited', 'You’ve reached the limit for reports today. Try again later.'); end if;
  owner := case kind when 'work' then (select w.owner_id from public.works w where w.id = target and not w.hidden and private.can_see(w)) when 'comment' then (select author_id from public.comments where id = target) when 'profile' then target
    when 'message' then (select sender_id from public.messages where id = target and recipient_id = me)
    -- A theatre's report goes to its longest-serving director.
    when 'theatre' then (select m.user_id from public.theatre_members m join public.theatres t on t.id = m.theatre_id where t.id = target and not t.hidden and m.role = 'director' order by m.created_at limit 1) end;
  if owner is null or private.person_json(owner) is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  if owner = me then perform private.fail('not_allowed', 'You can’t report yourself.'); end if;
  insert into public.reports (reporter_id, owner_id, target_type, target_id, reason, note) values (me, owner, kind, target, why, btrim(message));
end $$;

create or replace function public.open_reports() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'targetType', r.target_type, 'targetId', r.target_id, 'reason', r.reason, 'note', r.note, 'createdAt', r.created_at,
      'reporter', private.person_json(r.reporter_id), 'owner', private.person_json(r.owner_id), 'work', (select private.work_json(w) from public.works w where w.id = r.target_id),
      'excerpt', coalesce((select w.title from public.works w where w.id = r.target_id), (select c.body from public.comments c where c.id = r.target_id), (select t.name from public.theatres t where t.id = r.target_id),
        (select m.body from public.messages m where m.id = r.target_id), (select p.bio from public.profiles p where p.id = r.owner_id)))
    order by r.created_at), '[]') from public.reports r where r.status = 'open');
end $$;

create or replace function public.resolve_report(report uuid, hide boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); r public.reports; w public.works; c public.comments; t public.theatres; other uuid;
begin
  select * into r from public.reports where id = report and status = 'open' for update;
  if r.id is null then return; end if;
  if hide and r.target_type = 'profile' then perform private.fail('not_allowed', 'Suspending a profile isn’t built yet.'); end if;
  if hide then
    update public.works set hidden = true where id = r.target_id returning * into w;
    select * into c from public.comments where id = r.target_id;
    update public.theatres set hidden = true where id = r.target_id returning * into t;
    perform private.notify(r.owner_id, 'content_hidden', coalesce(w.id, c.work_id), case when w.id is not null then '“' || w.title || '” was hidden after a report. You can appeal to the grievance officer.'
      when t.id is not null then 'Your theatre “' || t.name || '” was hidden after a report. You can appeal to the grievance officer.'
      when r.target_type = 'message' then 'A message you sent was removed after a report. You can appeal to the grievance officer.'
      else 'Your comment was removed after a report. You can appeal to the grievance officer.' end, true);
  end if;
  insert into public.moderation_actions (moderator_id, report_id, target_type, target_id, action, reason) values (me, r.id, r.target_type, r.target_id, case when hide then 'hide' else 'dismiss' end, r.reason);
  -- One decision settles every open report about the same thing.
  for other in update public.reports set status = case when hide then 'actioned' else 'dismissed' end where target_id = r.target_id and status = 'open' returning reporter_id loop
    perform private.notify(other, 'report_outcome', null, case when hide then 'We reviewed your report and removed the content. Thank you.'
      else 'We reviewed your report and the content stays up. It doesn’t break the Community Guidelines.' end, true);
  end loop;
  delete from public.comments where id = c.id;
  if hide then delete from public.messages where id = r.target_id; end if;
end $$;

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('exportedAt', now(),
    'profile', (select to_jsonb(p) - 'avatar_path' || jsonb_build_object('email', u.email) from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'works', coalesce((select jsonb_agg(to_jsonb(w) - 'media_path' - 'thumb_path') from public.works w where w.owner_id = auth.uid()), '[]'),
    'collections', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('works', coalesce((select jsonb_agg(w.title order by i.position) from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = c.id), '[]'))) from public.collections c where c.owner_id = auth.uid()), '[]'),
    'theatres', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'role', m.role, 'joinedAt', m.created_at)) from public.theatre_members m join public.theatres t on t.id = m.theatre_id where m.user_id = auth.uid()), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from public.comments c where c.author_id = auth.uid()), '[]'),
    'messagesSent', coalesce((select jsonb_agg(jsonb_build_object('to', p.username, 'body', m.body, 'sentAt', m.created_at) order by m.created_at) from public.messages m join public.profiles p on p.id = m.recipient_id where m.sender_id = auth.uid()), '[]')) $$;

-- ---------- watch ----------
-- Runs with the caller's own rights, so members-only, hidden and blocked videos stay out.
create function public.videos() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.work_json(w) || jsonb_build_object('mediaUrl', 'works:' || w.media_path) order by w.created_at desc), '[]')
  from public.works w where w.id in (select x.id from public.works x where x.media_kind = 'video' and not x.hidden order by x.created_at desc limit 60) $$;
create index on public.works (created_at desc) where media_kind = 'video';

-- ---------- who may call what ----------
revoke execute on function private.message_json, public.send_message, public.conversations, public.conversation, public.mark_conversation_read, public.videos from public, anon, authenticated;
grant execute on function public.send_message, public.conversations, public.conversation, public.mark_conversation_read to authenticated;
grant execute on function public.videos to anon, authenticated;
