-- KALA for people outside the team: one choice of artist, viewer or both, shorter joining, suspensions, appeals,
-- complaints without an account, a record of every decision, and counts of use and of errors that name nobody.

-- ---------- joining ----------
-- Interests can wait. An art form can't: it's what the first page is made from.
alter table public.profiles drop constraint profiles_check1,
  add constraint profiles_ready check (not onboarded or (username is not null and btrim(display_name) <> '' and cardinality(disciplines) >= 1 and terms_accepted_at is not null));

-- new_role is what older versions of the app send. new_stage_roles is the one choice: performer (artist), audience (viewer) or both.
drop function public.complete_onboarding(text, text, text, text, text, boolean, text[], text[], boolean, text);
create function public.complete_onboarding(new_username text, new_display_name text, new_role text, new_bio text, new_city text, new_show_city boolean, new_disciplines text[], new_interests text[], adult boolean, accepted_terms text,
  new_stage_roles text[] default '{}') returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('signed_out', 'Sign in to do that.'); end if;
  if adult is not true then perform private.fail('invalid', 'KALA is for people aged 18 and over.'); end if;
  if coalesce(accepted_terms, '') = '' then perform private.fail('invalid', 'Please accept the Terms and Community Guidelines.'); end if;
  begin
    update public.profiles set username = new_username, display_name = btrim(new_display_name), role = new_role, stage_roles = coalesce(new_stage_roles, '{}'), bio = new_bio, city = btrim(new_city), show_city = new_show_city,
      disciplines = new_disciplines, interests = new_interests, terms_accepted_at = now(), terms_version = accepted_terms, onboarded = true
    where id = auth.uid() and not onboarded;
  exception when unique_violation then perform private.fail('username_taken', 'That username was just taken. Choose another.');
  end;
  return private.person_json(auth.uid());
end $$;

-- ---------- suspensions ----------
create table public.suspensions (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles on delete cascade,
  reason text not null check (reason in ('child_safety', 'sexual', 'harassment', 'stolen', 'ai_undisclosed', 'spam', 'other')),
  note text not null check (char_length(btrim(note)) between 1 and 1000), -- The person reads this.
  starts_at timestamptz not null default now(),
  ends_at timestamptz, -- Null is for good, which takes a second moderator.
  scope text not null default 'everything' check (scope in ('everything', 'posting')), -- 'posting' is the lighter one: they can look and tap a feeling, and make nothing new.
  for_good boolean not null default false, -- Asked for, until approved_by says yes.
  decided_by uuid not null,
  approved_by uuid,
  lifted_at timestamptz,
  lifted_by uuid,
  check (ends_at is not null or (for_good and approved_by is not null and approved_by <> decided_by))
);
create index on public.suspensions (person_id) where lifted_at is null;
alter table public.suspensions enable row level security; -- No policies on purpose: only the functions below reach it.
revoke all on public.suspensions from anon, authenticated;

create function private.suspended(person uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.suspensions where person_id = person and scope = 'everything' and lifted_at is null and (ends_at is null or ends_at > now())) $$;

-- Everything that already respects a block now respects a suspension too: nobody but moderators sees the person or their work.
create or replace function private.blocked_with(person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select (auth.uid() is not null and exists (select 1 from public.blocks where (blocker_id = auth.uid() and blocked_id = person) or (blocker_id = person and blocked_id = auth.uid())))
    or (person is distinct from auth.uid() and private.suspended(person) and not private.is_admin()) $$;
-- And a suspended person can't do anything that takes being a member.
create or replace function private.is_member() returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.profiles where id = auth.uid() and onboarded) and not private.suspended(auth.uid()) $$;
create or replace function private.need_member() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if private.suspended(auth.uid()) then perform private.fail('not_allowed', 'Your account is suspended. Open KALA’s website to read why, and to reply.'); end if;
  if not private.is_member() then perform private.fail('signed_out', 'Sign in to do that.'); end if;
  return auth.uid();
end $$;
create or replace function private.in_theatre(theatre uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.theatre_members where theatre_id = theatre and user_id = auth.uid() and role <> 'removed') and not private.suspended(auth.uid()) $$;
create or replace function private.directs(theatre uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() or (exists (select 1 from public.theatre_members where theatre_id = theatre and user_id = auth.uid() and role = 'director') and not private.suspended(auth.uid())) $$;
create policy "not while suspended" on public.works as restrictive for update using (not (select private.suspended(auth.uid())));
create policy "not while suspended" on public.profiles as restrictive for update using (not (select private.suspended(auth.uid())));
create policy "not while suspended" on public.collections as restrictive for update using (not (select private.suspended(auth.uid())));
create function private.before_answer() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin perform private.need_member(); return new; end $$;
create trigger members_only before update of status on public.connections for each row when (new.status = 'accepted') execute function private.before_answer();

-- Somebody who may look but not post. It sits on the tables, so no function or direct write gets past it.
create function private.may_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.suspensions where person_id = auth.uid() and scope = 'posting' and lifted_at is null and ends_at > now()) then
    perform private.fail('not_allowed', 'You can look around, but you can’t post anything for now. Open Decisions in Settings on KALA’s website to read why, and to reply.');
  end if;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['works', 'comments', 'messages', 'theatres', 'challenges', 'collections', 'updates', 'showcases', 'places', 'connections'] loop
    execute format('create trigger may_post before insert on public.%I for each statement execute function private.may_post()', t);
  end loop;
end $$;

-- ---------- the record of decisions ----------
alter table public.moderation_actions
  add column owner_id uuid, -- Whose work, comment or account it was about.
  add column subject text not null default '',
  add column note text not null default '',
  add column rules text not null default '2026-12-draft', -- The version of the Community Guidelines it was decided by. Change this when they change.
  drop constraint moderation_actions_action_check,
  add constraint moderation_actions_action_check check (action in ('hide', 'dismiss', 'hold', 'suspend', 'suspend_for_good', 'restrict', 'take', 'setting', 'lift', 'restore', 'uphold', 'answer_complaint'));
create index on public.moderation_actions (owner_id, created_at desc);
create index on public.moderation_actions (created_at desc);
create function private.keep_record() returns trigger language plpgsql set search_path = '' as
  $$ begin raise exception 'The record of decisions can’t be changed.'; end $$;
create trigger add_only before update or delete or truncate on public.moderation_actions for each statement execute function private.keep_record();

create table public.appeals (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null unique references public.moderation_actions,
  person_id uuid not null references public.profiles on delete cascade,
  statement text not null check (char_length(btrim(statement)) between 1 and 2000),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  restored boolean,
  answer text not null default ''
);
create index on public.appeals (created_at) where decided_at is null;
alter table public.appeals enable row level security;
revoke all on public.appeals from anon, authenticated;

-- Removed comments and messages, as they were, for appeals and legal requests. Only moderators reach them, through the functions below.
create table public.removed_content (
  id uuid primary key, -- The comment's or message's own id.
  kind text not null check (kind in ('comment', 'message')),
  owner_id uuid not null, -- Not tied to the account, so that leaving doesn't destroy what a court may ask for.
  rows jsonb not null, -- A comment comes with its replies.
  removed_at timestamptz not null default now()
);
alter table public.removed_content enable row level security;
revoke all on public.removed_content from anon, authenticated;
-- Putting something back isn't news, and isn't a new comment.
drop trigger limits on public.comments;
drop trigger tell on public.comments;
create trigger limits before insert on public.comments for each row when (coalesce(current_setting('kala.restoring', true), '') <> 'on') execute function private.before_comment();
create trigger tell after insert on public.comments for each row when (coalesce(current_setting('kala.restoring', true), '') <> 'on') execute function private.on_comment();

create function private.remove_content(what text, target uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if what = 'comment' then
    insert into public.removed_content (id, kind, owner_id, rows)
      select c.id, 'comment', c.author_id, (select jsonb_agg(to_jsonb(x) order by x.parent_id nulls first, x.created_at) from public.comments x where target in (x.id, x.parent_id)) from public.comments c where c.id = target on conflict do nothing;
    delete from public.comments where id = target;
  elsif what = 'message' then
    insert into public.removed_content (id, kind, owner_id, rows) select m.id, 'message', m.sender_id, jsonb_build_array(to_jsonb(m)) from public.messages m where m.id = target on conflict do nothing;
    delete from public.messages where id = target;
  end if;
end $$;
create function private.put_back(target uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.removed_content; c public.comments; x jsonb;
begin
  delete from public.removed_content where id = target returning * into r;
  if r.id is null then return; end if;
  perform set_config('kala.restoring', 'on', true);
  for x in select * from jsonb_array_elements(r.rows) loop
    if r.kind = 'message' then
      if (select count(*) from public.profiles where id in ((x ->> 'sender_id')::uuid, (x ->> 'recipient_id')::uuid)) = 2 then insert into public.messages select * from jsonb_populate_record(null::public.messages, x) on conflict do nothing; end if;
    else
      c := jsonb_populate_record(null::public.comments, x);
      -- Somebody who has since said again what they saw keeps the newer one in that place.
      if c.is_view and exists (select 1 from public.comments where work_id = c.work_id and author_id = c.author_id and is_view) then c.is_view := false; end if;
      if exists (select 1 from public.works where id = c.work_id) and exists (select 1 from public.profiles where id = c.author_id) and (c.parent_id is null or exists (select 1 from public.comments where id = c.parent_id)) then
        insert into public.comments select c.* on conflict do nothing; end if;
    end if;
  end loop;
  perform set_config('kala.restoring', '', true);
end $$;

-- ---------- complaints from people without an account ----------
create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique generated always as identity (start with 1001),
  kind text not null check (kind in ('intimate', 'order', 'copyright', 'privacy', 'other')),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  email text not null check (char_length(email) <= 200 and email ~ '^\S+@\S+\.\S+$'),
  link text not null default '' check (char_length(link) <= 500),
  details text not null check (char_length(btrim(details)) between 1 and 4000),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  answered_by uuid,
  answer text not null default '' check (char_length(answer) <= 4000)
);
create index on public.complaints (created_at) where answered_at is null;
create index on public.complaints (lower(email), created_at);
alter table public.complaints enable row level security;
revoke all on public.complaints from anon, authenticated;

create function private.tell_moderators(words text) returns void language sql security definer set search_path = '' as
  $$ insert into public.notifications (user_id, kind, body) select user_id, 'report_outcome', words from public.admins $$;

create function public.file_complaint(kind text, name text, email text, link text, details text) returns bigint language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  if (select count(*) from public.complaints c where lower(c.email) = lower(btrim(file_complaint.email)) and c.created_at > now() - interval '1 day') >= 5
    or (select count(*) from public.complaints c where c.created_at > now() - interval '1 hour') >= 100 then perform private.fail('rate_limited', 'We can’t take another complaint from here today. Your earlier ones are being read.'); end if;
  insert into public.complaints (kind, name, email, link, details) values (file_complaint.kind, btrim(file_complaint.name), btrim(file_complaint.email), btrim(file_complaint.link), btrim(file_complaint.details)) returning complaints.number into n;
  if file_complaint.kind in ('intimate', 'order') then perform private.tell_moderators(case when file_complaint.kind = 'intimate' then 'Urgent: complaint ' || n || ' is about an intimate image. Decide within 2 hours.' else 'Urgent: complaint ' || n || ' is a court or government order. Act within 3 hours.' end);
  else perform private.tell_moderators('Complaint ' || n || ' has arrived. Settle it within 7 days.'); end if;
  return n;
end $$;
-- The number and the email address together open the answer.
create function public.complaint_status(number bigint, email text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.complaints;
begin
  select * into c from public.complaints x where x.number = complaint_status.number and lower(x.email) = lower(btrim(complaint_status.email));
  if c.id is null then perform private.fail('not_available', 'No complaint has that number and email address. Check both.'); end if;
  return jsonb_build_object('number', c.number, 'kind', c.kind, 'createdAt', c.created_at, 'answeredAt', c.answered_at, 'answer', c.answer);
end $$;

-- ---------- reports ----------
alter table public.reports add column held boolean not null default false, -- The work was hidden at once, until a moderator looks.
  add column taken_by uuid references public.profiles on delete set null, add column taken_at timestamptz, add column reminded_at timestamptz;
create table public.safety_settings (only_one boolean primary key default true check (only_one), hide_at_once boolean not null default true);
insert into public.safety_settings default values;
alter table public.safety_settings enable row level security; -- No policies on purpose.
revoke all on public.safety_settings from anon, authenticated;

create function private.strikes(person uuid, why text default null) returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.moderation_actions m where m.owner_id = person and m.action = 'hide' and m.created_at > now() - interval '1 year' and (why is null or m.reason = why)
    and not exists (select 1 from public.appeals a where a.action_id = m.id and a.restored) $$;

create or replace function public.report(kind text, target uuid, why text, message text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); owner uuid; hold boolean; called text;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then perform private.fail('rate_limited', 'You’ve reached the limit for reports today. Try again later.'); end if;
  owner := case kind when 'work' then (select w.owner_id from public.works w where w.id = target and not w.hidden and private.can_see(w)) when 'comment' then (select author_id from public.comments where id = target) when 'profile' then target
    when 'message' then (select sender_id from public.messages where id = target and recipient_id = me)
    -- A theatre's report goes to its longest-serving director.
    when 'theatre' then (select m.user_id from public.theatre_members m join public.theatres t on t.id = m.theatre_id where t.id = target and not t.hidden and m.role = 'director' order by m.created_at limit 1) end;
  if owner is null or private.person_json(owner) is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  if owner = me then perform private.fail('not_allowed', 'You can’t report yourself.'); end if;
  -- Work reported for nudity or child safety is hidden at once, because the law gives two hours and moderators sleep.
  -- One person can do that three times a day, and not to work a moderator has already looked at.
  hold := (select hide_at_once from public.safety_settings) and kind = 'work' and why in ('child_safety', 'sexual') and (select count(*) from public.reports where reporter_id = me and held and created_at > now() - interval '1 day') < 3
    and not exists (select 1 from public.moderation_actions m where m.target_id = target and m.action in ('dismiss', 'restore') and m.reason in ('child_safety', 'sexual'));
  insert into public.reports (reporter_id, owner_id, target_type, target_id, reason, note, held) values (me, owner, kind, target, why, btrim(message), hold);
  if hold then
    update public.works set hidden = true where id = target returning title into called;
    insert into public.moderation_actions (target_type, target_id, owner_id, subject, action, reason) values ('work', target, owner, called, 'hold', why);
    perform private.notify(owner, 'content_hidden', target, '“' || called || '” is hidden while KALA checks a report about it. You’ll hear the outcome here.', true);
  end if;
  if why in ('child_safety', 'sexual') then perform private.tell_moderators('Urgent: something was reported for ' || case why when 'sexual' then 'nudity. Decide within 2 hours.' else 'child safety. Decide within 1 hour.' end); end if;
end $$;

create or replace function public.open_reports() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'targetType', r.target_type, 'targetId', r.target_id, 'reason', r.reason, 'note', r.note, 'createdAt', r.created_at, 'held', r.held, 'takenBy', (select display_name from public.profiles where id = r.taken_by), 'mine', r.taken_by is not distinct from auth.uid(),
      'strikes', private.strikes(r.owner_id), 'wrongReports', private.wrong_reports(r.reporter_id), 'copyrightStrikes', private.strikes(r.owner_id, 'stolen'), 'ownerSuspended', private.suspended(r.owner_id),
      'reporter', private.person_json(r.reporter_id), 'owner', private.person_json(r.owner_id), 'work', (select private.work_json(w) from public.works w where w.id = r.target_id),
      'excerpt', coalesce((select w.title from public.works w where w.id = r.target_id), (select c.body from public.comments c where c.id = r.target_id), (select t.name from public.theatres t where t.id = r.target_id),
        (select m.body from public.messages m where m.id = r.target_id), (select p.bio from public.profiles p where p.id = r.owner_id)))
    order by r.created_at), '[]') from public.reports r where r.status = 'open');
end $$;

-- Urgent reports by this person in the past year that turned out to be wrong, so that false ones can be reviewed.
create function private.wrong_reports(person uuid) returns bigint language sql stable security definer set search_path = '' as
  $$ select count(*) from public.reports where reporter_id = person and status = 'dismissed' and reason in ('child_safety', 'sexual') and created_at > now() - interval '1 year' $$;
-- A moderator says they're on it, so that two don't do the same work and nobody assumes somebody else is.
create function public.take_report(report uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); r public.reports;
begin
  update public.reports set taken_by = me, taken_at = now() where id = report and status = 'open' and taken_at is null returning * into r;
  if r.id is null then perform private.fail('not_available', 'Someone has already taken this report.'); end if;
  insert into public.moderation_actions (moderator_id, report_id, target_type, target_id, owner_id, subject, action, reason) values (me, r.id, r.target_type, r.target_id, r.owner_id, 'Report', 'take', r.reason);
end $$;
-- An urgent report that nobody has taken after 20 minutes goes to every moderator again, once.
create function private.remind_moderators() returns void language plpgsql security definer set search_path = '' as $$
declare late bigint;
begin
  with l as (update public.reports set reminded_at = now() where status = 'open' and taken_at is null and reminded_at is null and reason in ('child_safety', 'sexual') and created_at < now() - interval '20 minutes' returning 1) select count(*) into late from l;
  if late > 0 then perform private.tell_moderators('Urgent: nobody has taken ' || case late when 1 then 'a report' else late || ' reports' end || ' about nudity or child safety yet. Open Moderation now.'); end if;
end $$;
-- Every five minutes where the database can keep time by itself. Without that, members' visits do it.
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('remind-moderators', '*/5 * * * *', 'select private.remind_moderators()');
exception when others then raise notice 'No timer here: %', sqlerrm;
end $$;
create function public.set_hide_at_once(hide boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin();
begin
  update public.safety_settings set hide_at_once = hide where hide_at_once <> hide;
  if found then insert into public.moderation_actions (moderator_id, target_type, target_id, subject, action, reason) values (me, 'profile', me, case when hide then 'Hiding at once turned on' else 'Hiding at once turned off' end, 'setting', 'other'); end if;
end $$;

-- One decision settles every open report about the same thing.
create function private.settle_reports(target uuid, upheld boolean, words text) returns void language plpgsql security definer set search_path = '' as $$
declare other uuid;
begin
  for other in update public.reports set status = case when upheld then 'actioned' else 'dismissed' end where target_id = target and status = 'open' returning reporter_id loop
    perform private.notify(other, 'report_outcome', null, words, true);
  end loop;
end $$;

create or replace function public.resolve_report(report uuid, hide boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); r public.reports; w public.works; c public.comments; t public.theatres; about text; was_held boolean;
begin
  select * into r from public.reports where id = report and status = 'open' for update;
  if r.id is null then return; end if;
  if hide and r.target_type = 'profile' then perform private.fail('not_allowed', 'To act on a profile, suspend the person.'); end if;
  select * into w from public.works where id = r.target_id;
  select * into c from public.comments where id = r.target_id;
  select * into t from public.theatres where id = r.target_id;
  about := left(coalesce(w.title, t.name, c.body, (select body from public.messages where id = r.target_id), (select display_name from public.profiles where id = r.owner_id), ''), 200);
  was_held := exists (select 1 from public.reports where target_id = r.target_id and held and status = 'open');
  if hide then
    update public.works set hidden = true where id = r.target_id;
    update public.theatres set hidden = true where id = r.target_id;
    perform private.notify(r.owner_id, 'content_hidden', coalesce(w.id, c.work_id), case when w.id is not null then '“' || w.title || '” was hidden after a report.'
      when t.id is not null then 'Your theatre “' || t.name || '” was hidden after a report.'
      when r.target_type = 'message' then 'A message you sent was removed after a report.'
      else 'Your comment was removed after a report.' end || ' To ask for another look, open Settings on KALA’s website and choose Decisions.', true);
  elsif was_held then
    update public.works set hidden = false where id = r.target_id;
    perform private.notify(r.owner_id, 'content_hidden', w.id, '“' || w.title || '” is back. KALA checked the report, and it stays up.', true);
  end if;
  insert into public.moderation_actions (moderator_id, report_id, target_type, target_id, owner_id, subject, action, reason) values (me, r.id, r.target_type, r.target_id, r.owner_id, about, case when hide then 'hide' else 'dismiss' end, r.reason);
  perform private.settle_reports(r.target_id, hide, case when hide then 'We reviewed your report and removed the content. Thank you.' else 'We reviewed your report and the content stays up. It doesn’t break the Community Guidelines.' end);
  if hide and r.target_type in ('comment', 'message') then perform private.remove_content(r.target_type, r.target_id); end if;
end $$;

-- ---------- suspending a person ----------
-- `days` empty asks for good: it starts with 30 days, and a second moderator makes it permanent.
create function public.suspend(person uuid, why text, message text, days int default null, extent text default 'everything') returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); who text;
begin
  select display_name into who from public.profiles where id = person and onboarded;
  if who is null then perform private.fail('not_available', 'This person isn’t on KALA.'); end if;
  if exists (select 1 from public.admins where user_id = person) then perform private.fail('not_allowed', 'KALA team accounts can’t be suspended.'); end if;
  if exists (select 1 from public.suspensions s where s.person_id = person and s.lifted_at is null and (s.ends_at is null or s.ends_at > now())) then perform private.fail('not_allowed', 'This person is already suspended or stopped from posting. End that first to change it.'); end if;
  if extent = 'posting' and days is null then perform private.fail('invalid', 'Choose how many days they can’t post.'); end if;
  if days is not null and days not between 1 and 365 then perform private.fail('invalid', 'Choose between 1 day and 365 days.'); end if;
  insert into public.suspensions (person_id, scope, reason, note, ends_at, for_good, decided_by) values (person, extent, why, btrim(message), now() + make_interval(days => coalesce(days, 30)), days is null, me);
  insert into public.moderation_actions (moderator_id, target_type, target_id, owner_id, subject, action, reason, note) values (me, 'profile', person, person, who, case extent when 'posting' then 'restrict' else 'suspend' end, why, case when days is null then 'For good, if a second moderator agrees. ' else days || case days when 1 then ' day. ' else ' days. ' end end || btrim(message));
  if extent = 'posting' then perform private.notify(person, 'report_outcome', null, 'You can’t post for ' || days || case days when 1 then ' day' else ' days' end || ', but you can still look around. To read why and reply, open Settings on KALA’s website and choose Decisions.', true); end if;
  perform private.settle_reports(person, true, 'We reviewed your report and acted on the account. Thank you.');
end $$;
create function public.approve_suspension(suspension uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); s public.suspensions;
begin
  select * into s from public.suspensions where id = suspension and for_good and approved_by is null and lifted_at is null and ends_at > now() for update;
  if s.id is null then perform private.fail('not_available', 'This isn’t waiting for an answer any more.'); end if;
  if s.decided_by = me then perform private.fail('not_allowed', 'A different moderator has to agree to this.'); end if;
  update public.suspensions set approved_by = me, ends_at = null where id = s.id;
  insert into public.moderation_actions (moderator_id, target_type, target_id, owner_id, subject, action, reason, note) values (me, 'profile', s.person_id, s.person_id, (select display_name from public.profiles where id = s.person_id), 'suspend_for_good', s.reason, s.note);
end $$;
create function private.lift(person uuid, by_whom uuid) returns void language sql security definer set search_path = '' as
  $$ update public.suspensions set lifted_at = now(), lifted_by = by_whom where person_id = person and lifted_at is null and (ends_at is null or ends_at > now()) $$;
create function public.lift_suspension(person uuid, message text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); why text;
begin
  select reason into why from public.suspensions where person_id = person and lifted_at is null and (ends_at is null or ends_at > now());
  if why is null then return; end if;
  perform private.lift(person, me);
  insert into public.moderation_actions (moderator_id, target_type, target_id, owner_id, subject, action, reason, note) values (me, 'profile', person, person, (select display_name from public.profiles where id = person), 'lift', why, btrim(message));
  perform private.notify(person, 'report_outcome', null, 'You can use all of KALA again. Welcome back.', true);
end $$;

-- ---------- appeals ----------
-- ---------- choices about data ----------
-- What someone agreed to, in the words they read. Every change is a new row, and the newest counts.
create table public.choices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('usage', 'suggestions', 'marketing')),
  agreed boolean not null,
  wording text not null check (char_length(wording) between 1 and 500),
  made_at timestamptz not null default now()
);
create index on public.choices (user_id, kind, id desc);
alter table public.choices enable row level security;
revoke all on public.choices from anon, authenticated;
create function private.agreed(what text) returns boolean language sql stable security definer set search_path = '' as
  $$ select coalesce((select agreed from public.choices where user_id = auth.uid() and kind = what order by id desc limit 1), false) $$;
create function public.set_choice(kind text, agreed boolean, wording text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('signed_out', 'Sign in to do that.'); end if;
  if (select count(*) from public.choices c where c.user_id = auth.uid() and c.made_at > now() - interval '1 day') >= 50 then perform private.fail('rate_limited', 'Try again tomorrow.'); end if;
  insert into public.choices (user_id, kind, agreed, wording) values (auth.uid(), set_choice.kind, set_choice.agreed, btrim(set_choice.wording));
end $$;

create or replace function public.me() returns jsonb language sql stable set search_path = '' as
  $$ select private.person_json(auth.uid()) || jsonb_build_object('suspended', private.suspended(auth.uid()), 'countUse', private.agreed('usage')) $$;
-- What KALA decided about the caller, and why. Open to a suspended person.
create function public.my_standing() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'suspension', (select jsonb_build_object('scope', s.scope, 'reason', s.reason, 'note', s.note, 'since', s.starts_at, 'until', s.ends_at) from public.suspensions s where s.person_id = auth.uid() and s.lifted_at is null and (s.ends_at is null or s.ends_at > now()) limit 1),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'action', m.action, 'targetType', m.target_type, 'subject', m.subject, 'reason', m.reason, 'createdAt', m.created_at,
        'appeal', (select jsonb_build_object('statement', a.statement, 'createdAt', a.created_at, 'decidedAt', a.decided_at, 'restored', a.restored, 'answer', a.answer) from public.appeals a where a.action_id = m.id)) order by m.created_at desc)
      from public.moderation_actions m where m.owner_id = auth.uid() and m.action in ('hide', 'suspend', 'suspend_for_good', 'restrict') and m.created_at > now() - interval '180 days'), '[]')) $$;
create function public.appeal(decision uuid, words text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.moderation_actions;
begin
  select * into m from public.moderation_actions where id = decision and owner_id = auth.uid() and action in ('hide', 'suspend', 'suspend_for_good', 'restrict') and created_at > now() - interval '180 days';
  if m.id is null then perform private.fail('not_available', 'This decision can’t be appealed any more.'); end if;
  insert into public.appeals (action_id, person_id, statement) values (m.id, auth.uid(), btrim(words)) on conflict do nothing;
  if not found then perform private.fail('not_allowed', 'You’ve already replied to this decision.'); end if;
  perform private.tell_moderators('Someone asked for another look at a decision.');
end $$;
-- Whoever took the decision, or agreed to it, can never decide the appeal. With one moderator in all of KALA, appeals wait for a second.
create function private.may_review(decision uuid) returns boolean language sql stable security definer set search_path = '' as $$
  with took_part as (select m.moderator_id as id from public.moderation_actions m where m.id = decision
    union select s.approved_by from public.moderation_actions m join public.suspensions s on s.person_id = m.owner_id and s.lifted_at is null where m.id = decision and m.target_type = 'profile')
  select private.is_admin() and not exists (select 1 from took_part where id = auth.uid()) $$;
create function public.decide_appeal(appeal uuid, restore boolean, words text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); a public.appeals; m public.moderation_actions;
begin
  select * into a from public.appeals where id = appeal and decided_at is null for update;
  if a.id is null then return; end if;
  select * into m from public.moderation_actions where id = a.action_id;
  if not private.may_review(m.id) then perform private.fail('not_allowed', 'You took this decision, so a different moderator has to look again.'); end if;
  if btrim(coalesce(words, '')) = '' then perform private.fail('invalid', 'Write a line about why. The person reads it.'); end if;
  if restore then
    if m.target_type = 'work' then update public.works set hidden = false where id = m.target_id;
    elsif m.target_type = 'theatre' then update public.theatres set hidden = false where id = m.target_id;
    elsif m.target_type = 'profile' then perform private.lift(m.target_id, me);
    else perform private.put_back(m.target_id); end if;
  end if;
  update public.appeals set decided_at = now(), decided_by = me, restored = restore, answer = left(btrim(words), 2000) where id = a.id;
  insert into public.moderation_actions (moderator_id, target_type, target_id, owner_id, subject, action, reason, note) values (me, m.target_type, m.target_id, m.owner_id, m.subject, case when restore then 'restore' else 'uphold' end, m.reason, left(btrim(words), 2000));
  perform private.notify(a.person_id, 'report_outcome', null, case when restore then 'We looked again and changed our decision about ' else 'We looked again and kept our decision about ' end || case m.target_type when 'profile' then 'your account' else '“' || left(m.subject, 60) || '”' end || ': ' || left(btrim(words), 500), true);
end $$;

-- ---------- the moderators' desk ----------
create function public.moderation_desk() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return jsonb_build_object('hideAtOnce', (select hide_at_once from public.safety_settings),
    'appeals', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'person', private.person_json(a.person_id), 'action', m.action, 'targetType', m.target_type, 'targetId', m.target_id, 'subject', m.subject, 'reason', m.reason, 'note', m.note, 'decidedAt', m.created_at,
        'decidedBy', (select display_name from public.profiles where id = m.moderator_id), 'statement', a.statement, 'createdAt', a.created_at, 'mayDecide', private.may_review(m.id)) order by a.created_at)
      from public.appeals a join public.moderation_actions m on m.id = a.action_id where a.decided_at is null), '[]'),
    'toApprove', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'person', private.person_json(s.person_id), 'reason', s.reason, 'note', s.note, 'until', s.ends_at, 'mine', s.decided_by = auth.uid()) order by s.starts_at)
      from public.suspensions s where s.for_good and s.approved_by is null and s.lifted_at is null and s.ends_at > now()), '[]'),
    'complaints', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'number', c.number, 'kind', c.kind, 'name', c.name, 'email', c.email, 'link', c.link, 'details', c.details, 'createdAt', c.created_at) order by c.created_at) from public.complaints c where c.answered_at is null), '[]'));
end $$;
create function public.answer_complaint(complaint uuid, words text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); c public.complaints;
begin
  if btrim(coalesce(words, '')) = '' then perform private.fail('invalid', 'Write what was decided. The person reads it.'); end if;
  update public.complaints set answered_at = now(), answered_by = me, answer = btrim(words) where id = complaint and answered_at is null returning * into c;
  if c.id is null then return; end if;
  insert into public.moderation_actions (moderator_id, target_type, target_id, subject, action, reason, note) values (me, 'complaint', c.id, 'Complaint ' || c.number, 'answer_complaint', c.kind, left(btrim(words), 2000));
end $$;
create function public.find_members(q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare term text := lower(btrim(q));
begin
  perform private.need_admin();
  if char_length(term) < 2 then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('person', private.person_json(x.id), 'joinedAt', x.terms_accepted_at, 'lastSignIn', x.last_sign_in_at, 'emailConfirmed', x.email_confirmed_at is not null, 'strikes', private.strikes(x.id), 'wrongReports', private.wrong_reports(x.id),
      'suspension', (select jsonb_build_object('scope', s.scope, 'reason', s.reason, 'note', s.note, 'since', s.starts_at, 'until', s.ends_at) from public.suspensions s where s.person_id = x.id and s.lifted_at is null and (s.ends_at is null or s.ends_at > now()) limit 1)) order by x.username), '[]')
    -- An address finds its owner only when it's typed in full, and is never shown.
    from (select p.id, p.username, p.terms_accepted_at, u.last_sign_in_at, u.email_confirmed_at from public.profiles p join auth.users u on u.id = p.id
      where p.onboarded and (starts_with(p.username, ltrim(term, '@')) or strpos(lower(p.display_name), term) > 0 or lower(u.email) = term) order by p.username limit 20) x);
end $$;
create function public.decision_log(most int default 100) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'action', m.action, 'targetType', m.target_type, 'subject', m.subject, 'reason', m.reason, 'note', m.note, 'rules', m.rules, 'createdAt', m.created_at,
      'moderator', case when m.moderator_id is not null then coalesce((select display_name from public.profiles where id = m.moderator_id), 'Someone who has left') end, 'owner', (select display_name from public.profiles where id = m.owner_id)) order by m.created_at desc), '[]')
    from (select * from public.moderation_actions order by created_at desc limit least(most, 500)) m);
end $$;

create or replace function public.badges() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'notifications', (select count(distinct case when kind in ('follow', 'like', 'collect') then kind || coalesce(work_id::text, '') || (created_at at time zone 'UTC')::date else id::text end) from public.notifications where user_id = auth.uid() and read_at is null),
    'requests', (select count(*) from public.connections c where c.recipient_id = auth.uid() and c.status = 'pending' and private.looks_pending(c)),
    'messages', (select count(distinct sender_id) from public.messages where recipient_id = auth.uid() and read_at is null and not private.blocked_with(sender_id)),
    'reports', case when private.is_admin() then (select count(*) from public.reports where status = 'open') + (select count(*) from public.appeals where decided_at is null) + (select count(*) from public.complaints where answered_at is null)
      + (select count(*) from public.suspensions where for_good and approved_by is null and lifted_at is null and ends_at > now() and decided_by <> auth.uid()) else 0 end) $$;

-- ---------- counts of use, and errors ----------
-- How many times something happened in a day. There's no column for who.
create table public.use_counts (day date not null, event text not null check (event ~ '^[a-z_]{2,40}$'), platform text not null check (platform in ('web', 'android', 'ios')), n bigint not null, primary key (day, event, platform));
create table public.client_errors (
  day date not null, platform text not null check (platform in ('web', 'android', 'ios')), message text not null check (char_length(message) <= 300), place text not null check (char_length(place) <= 100), version text not null check (char_length(version) <= 40),
  n bigint not null default 1, last_at timestamptz not null default now(), primary key (day, platform, message, place, version)
);
alter table public.use_counts enable row level security;
alter table public.client_errors enable row level security;
revoke all on public.use_counts, public.client_errors from anon, authenticated;
create function public.record_use(events jsonb, platform text) returns void language plpgsql security definer set search_path = '' as $$
declare today date := private.india_day(now());
begin
  if jsonb_typeof(events) <> 'object' or (select count(*) from jsonb_object_keys(events)) > 40 or (select count(*) from public.use_counts u where u.day = today) > 300 then return; end if;
  insert into public.use_counts as u (day, event, platform, n)
    select today, e.key, record_use.platform, least(e.value::bigint, 200) from jsonb_each_text(events) e where e.key ~ '^[a-z_]{2,40}$' and e.value ~ '^[1-9][0-9]{0,5}$'
    on conflict on constraint use_counts_pkey do update set n = u.n + excluded.n;
end $$;
create function public.record_error(message text, place text, version text, platform text) returns void language plpgsql security definer set search_path = '' as $$
declare today date := private.india_day(now());
begin
  if (select count(*) from public.client_errors e where e.day = today) > 200 then return; end if; -- A flood of made-up errors stops here.
  insert into public.client_errors as e (day, platform, message, place, version) values (today, record_error.platform, left(record_error.message, 300), left(record_error.place, 100), left(record_error.version, 40))
    on conflict on constraint client_errors_pkey do update set n = e.n + 1, last_at = now();
end $$;
create function public.use_numbers() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := private.india_day(now());
begin
  perform private.need_admin();
  return jsonb_build_object(
    'events', (select coalesce(jsonb_agg(jsonb_build_object('event', event, 'week', week, 'before', before) order by week desc, event), '[]') from (select event, coalesce(sum(n) filter (where day > today - 7), 0) as week, coalesce(sum(n) filter (where day <= today - 7), 0) as before from public.use_counts where day > today - 14 group by 1) x),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('message', message, 'place', place, 'platform', platform, 'version', version, 'n', n, 'lastAt', last_at) order by last_at desc), '[]')
      from (select message, place, platform, version, sum(n) as n, max(last_at) as last_at from public.client_errors where day > today - 7 group by 1, 2, 3, 4 order by max(last_at) desc limit 50) x));
end $$;

-- The launch numbers: a feeling is a viewer's first step, and the one choice decides who counts as a viewer.
do $$
declare f text := pg_get_functiondef('public.launch_numbers()'::regprocedure); g text;
begin
  g := replace(f, 'p.role = ''enthusiast'' as viewer', 'not (''performer'' = any (case when p.stage_roles <> ''{}'' then p.stage_roles when p.role = ''enthusiast'' then array[''audience''] else array[''performer''] end)) as viewer');
  if g = f then raise exception 'launch_numbers has changed'; end if;
  f := replace(g, 'or exists (select 1 from public.comments c where c.author_id = p.id', 'or exists (select 1 from public.likes l where l.user_id = p.id and l.created_at < p.at + interval ''7 days'')
          or exists (select 1 from public.comments c where c.author_id = p.id');
  if g = f then raise exception 'launch_numbers has changed'; end if;
  execute f;
end $$;

-- ---------- tidying up ----------
-- What was removed is kept for 180 days, which the IT Rules ask for. A lawyer should confirm the period.
create function private.tidy() returns void language sql security definer set search_path = '' as $$
  delete from public.removed_content r where r.removed_at < now() - interval '180 days' and not exists (select 1 from public.appeals a join public.moderation_actions m on m.id = a.action_id where m.target_id = r.id and a.decided_at is null);
  delete from public.client_errors where day < current_date - 30;
  delete from public.use_counts where day < current_date - 400 $$;
create or replace function public.record_visit() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  insert into public.visits (user_id, day) values (me, private.india_day(now())) on conflict do nothing;
  if found then delete from public.visits where day < private.india_day(now()) - 365; perform private.tidy(); end if;
  perform private.remind_moderators();
end $$;


alter function public.export_my_data() rename to export_before_decisions;
alter function public.export_before_decisions() set schema private;
create function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.export_before_decisions() || jsonb_build_object('decisions', public.my_standing(),
    'choices', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'agreed', agreed, 'wording', wording, 'at', made_at) order by id) from public.choices where user_id = auth.uid()), '[]'),
    'complaints', coalesce((select jsonb_agg(jsonb_build_object('number', c.number, 'kind', c.kind, 'details', c.details, 'sentAt', c.created_at, 'answer', c.answer) order by c.created_at) from public.complaints c join auth.users u on lower(u.email) = lower(c.email) where u.id = auth.uid() and u.email_confirmed_at is not null), '[]')) $$;

-- ---------- who may call what ----------
revoke execute on function public.complete_onboarding, public.file_complaint, public.complaint_status, public.suspend, public.approve_suspension, public.lift_suspension, public.my_standing, public.appeal, public.decide_appeal, public.moderation_desk,
  public.answer_complaint, public.find_members, public.decision_log, public.record_use, public.record_error, public.use_numbers, public.export_my_data, public.take_report, public.set_hide_at_once, public.set_choice,
  private.suspended, private.before_answer, private.keep_record, private.remove_content, private.put_back, private.tell_moderators, private.strikes, private.settle_reports, private.lift, private.may_review, private.may_post, private.remind_moderators, private.agreed, private.wrong_reports, private.tidy, private.export_before_decisions from public, anon, authenticated;
grant execute on function private.suspended, private.agreed, public.file_complaint, public.complaint_status, public.record_use, public.record_error to anon, authenticated;
grant execute on function public.complete_onboarding, public.suspend, public.approve_suspension, public.lift_suspension, public.my_standing, public.appeal, public.decide_appeal, public.moderation_desk, public.answer_complaint,
  public.find_members, public.decision_log, public.use_numbers, public.export_my_data, public.take_report, public.set_hide_at_once, public.set_choice to authenticated;
