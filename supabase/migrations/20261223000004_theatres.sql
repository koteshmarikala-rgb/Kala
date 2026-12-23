-- KALA as a theatre: theatres with directors and members, creative challenges, interpretations
-- (answering a work with a work of your own) and written pieces.

-- ---------- theatres: a university, a company, a city, a group ----------
create table public.theatres (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('university', 'school', 'company', 'city', 'arts', 'group')),
  about text not null default '' check (char_length(about) <= 1000),
  city text not null default '' check (char_length(city) <= 60),
  visibility text not null default 'public' check (visibility in ('public', 'members')), -- Who can watch.
  needs_invite boolean not null default false, -- Who can join.
  invite_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  hidden boolean not null default false,
  created_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create unique index theatres_name on public.theatres (lower(btrim(name)));

create table public.theatre_members (
  theatre_id uuid not null references public.theatres on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  -- Someone removed keeps a row, so that they can't simply join again.
  role text not null default 'member' check (role in ('member', 'director', 'removed')),
  created_at timestamptz not null default now(),
  primary key (theatre_id, user_id)
);
create index on public.theatre_members (user_id);

-- ---------- challenges ----------
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  theatre_id uuid references public.theatres on delete cascade, -- Null when it's for everyone on KALA.
  open_to_all boolean not null default false, -- Lets people outside a public theatre take part.
  title text not null check (char_length(btrim(title)) between 1 and 80),
  brief text not null default '' check (char_length(brief) <= 1000),
  disciplines text[] not null default '{}' check (cardinality(disciplines) <= 10), -- Empty means every art form.
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on public.challenges (ends_at desc);
create index on public.challenges (theatre_id);

-- ---------- works ----------
alter table public.works
  add column body text not null default '' check (char_length(body) <= 10000),
  add column theatre_id uuid references public.theatres on delete set null,
  -- If its theatre is deleted, a members-only work is left visible to its owner alone.
  add column members_only boolean not null default false,
  add column challenge_id uuid references public.challenges on delete set null,
  add column picked boolean not null default false,
  add column interprets_id uuid references public.works on delete set null,
  alter column media_path drop not null,
  drop constraint works_media_kind_check,
  add constraint works_media_kind_check check (media_kind in ('image', 'audio', 'video', 'text')),
  -- A written piece is its words. Everything else is a file.
  add constraint works_words_or_file check (case when media_kind = 'text' then btrim(body) <> '' and media_path is null and thumb_path is null else body = '' and media_path is not null end),
  add constraint works_not_own_interpretation check (interprets_id <> id);
create index on public.works (theatre_id, created_at desc) where theatre_id is not null;
create index on public.works (challenge_id, created_at desc) where challenge_id is not null;
create index on public.works (interprets_id, created_at desc) where interprets_id is not null;

alter table public.notifications drop constraint notifications_kind_check,
  add constraint notifications_kind_check check (kind in ('follow', 'like', 'comment', 'collect', 'interpretation', 'picked', 'connection_request', 'connection_accepted', 'report_outcome', 'content_hidden'));
alter table public.reports drop constraint reports_target_type_check,
  add constraint reports_target_type_check check (target_type in ('work', 'comment', 'profile', 'theatre'));

-- ---------- who is who ----------
create function private.in_theatre(theatre uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.theatre_members where theatre_id = theatre and user_id = auth.uid() and role <> 'removed') $$;
create function private.directs(theatre uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select private.is_admin() or exists (select 1 from public.theatre_members where theatre_id = theatre and user_id = auth.uid() and role = 'director') $$;
-- Whether the caller can see what goes on inside a theatre. Everyone can see what isn't in one.
create function private.can_watch(theatre uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select theatre is null or private.directs(theatre) or exists (select 1 from public.theatres where id = theatre and not hidden and (visibility = 'public' or private.in_theatre(theatre))) $$;
create function private.can_see(w public.works) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(w.owner_id = auth.uid(), false) or private.is_admin() or (not w.hidden and not private.blocked_with(w.owner_id)
    and case when w.members_only then private.in_theatre(w.theatre_id) else private.can_watch(w.theatre_id) end) $$;
-- The code is left out of the column rights below, so this is the only way to read it.
create function private.invite_code(theatre uuid) returns text language sql stable security definer set search_path = '' as
  $$ select invite_code from public.theatres where id = theatre and (private.in_theatre(theatre) or private.is_admin()) $$;
create function private.member_count(theatre uuid) returns bigint language sql stable security definer set search_path = '' as
  $$ select count(*) from public.theatre_members where theatre_id = theatre and role <> 'removed' $$;

-- ---------- who can see and change what ----------
alter table public.theatres enable row level security;
alter table public.theatre_members enable row level security;
alter table public.challenges enable row level security;
revoke all on public.theatres, public.theatre_members, public.challenges from anon, authenticated;

grant select (id, name, kind, about, city, visibility, needs_invite, hidden, created_at) on public.theatres to anon, authenticated;
grant insert (id, name, kind, about, city, visibility, needs_invite), update (name, kind, about, city, visibility, needs_invite), delete on public.theatres to authenticated;
-- The name and description of a members-only theatre are public, so that people can find it and ask to join.
create policy "anyone finds a theatre" on public.theatres for select using (not hidden or private.directs(id));
create policy "members open theatres" on public.theatres for insert with check ((select private.is_member()));
create policy "directors edit" on public.theatres for update using (private.directs(id)) with check (private.directs(id));
create policy "directors close" on public.theatres for delete using (private.directs(id));

-- Changes go through join_theatre(), leave_theatre() and set_theatre_role(), which check the rules.
grant select on public.theatre_members to anon, authenticated; -- The policy gives visitors who aren't signed in nothing.
create policy "visible members" on public.theatre_members for select
  using (user_id = (select auth.uid()) or ((select auth.uid()) is not null and role <> 'removed' and private.can_watch(theatre_id) and not private.blocked_with(user_id)));

grant select on public.challenges to anon, authenticated;
grant insert (id, theatre_id, open_to_all, title, brief, disciplines, starts_at, ends_at), update (open_to_all, title, brief, disciplines, starts_at, ends_at), delete on public.challenges to authenticated;
-- KALA's own challenges belong to moderators, and a theatre's to its directors. Only they see planned ones.
create policy "started challenges" on public.challenges for select using (private.directs(theatre_id) or (starts_at <= now() and private.can_watch(theatre_id)));
create policy "add challenges" on public.challenges for insert with check (private.directs(theatre_id));
create policy "edit challenges" on public.challenges for update using (private.directs(theatre_id)) with check (private.directs(theatre_id));
create policy "delete challenges" on public.challenges for delete using (private.directs(theatre_id));

drop policy "visible works" on public.works;
create policy "visible works" on public.works for select
  using (owner_id = (select auth.uid()) or (select private.is_admin()) or (not hidden and not private.blocked_with(owner_id)
    and case when members_only then private.in_theatre(theatre_id) else theatre_id is null or private.can_watch(theatre_id) end));
-- "picked" is left out: only moderators and directors choose, through set_picked().
grant insert (body, theatre_id, members_only, challenge_id, interprets_id), update (body, members_only) on public.works to authenticated;

-- ---------- things that happen by themselves ----------
create function private.before_theatre() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.theatres where created_by = new.created_by and created_at > now() - interval '1 day') >= 5 then
    perform private.fail('rate_limited', 'You’ve opened several theatres today. Try again tomorrow.'); end if;
  return new;
end $$;
create trigger limits before insert on public.theatres for each row execute function private.before_theatre();
create function private.after_theatre() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin insert into public.theatre_members (theatre_id, user_id, role) values (new.id, new.created_by, 'director'); return null; end $$;
create trigger first_director after insert on public.theatres for each row when (new.created_by is not null) execute function private.after_theatre();
-- Closing a theatre to outsiders covers the work already in it, and stays that way whatever happens to the theatre.
create function private.after_theatre_closes() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin update public.works set members_only = true where theatre_id = new.id and not members_only; return null; end $$;
create trigger close_works after update of visibility on public.theatres for each row when (new.visibility = 'members' and old.visibility <> 'members') execute function private.after_theatre_closes();
create trigger close_reports after delete on public.theatres for each row execute function private.after_work_gone();

create or replace function private.on_work() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.challenges; original public.works;
begin
  if (select count(*) from public.works where owner_id = new.owner_id and created_at > now() - interval '1 day') >= 30 then
    perform private.fail('rate_limited', 'You’ve reached the limit for uploads today. Try again later.'); end if;
  if new.challenge_id is not null then
    select * into c from public.challenges where id = new.challenge_id and starts_at <= now() and private.can_watch(theatre_id);
    if c.id is null then perform private.fail('not_available', 'This challenge isn’t available.'); end if;
    if c.theatre_id is not null and not c.open_to_all and not private.in_theatre(c.theatre_id) then perform private.fail('not_allowed', 'This challenge is for members of its theatre. Join first.'); end if;
    if c.ends_at <= now() then perform private.fail('not_allowed', 'This challenge has ended.'); end if;
    if c.disciplines <> '{}' and new.discipline <> all (c.disciplines) then perform private.fail('invalid', 'This challenge is for ' || lower(array_to_string(c.disciplines, ', ')) || '.'); end if;
    new.theatre_id := c.theatre_id; -- An entry is shown where its challenge is.
  elsif new.theatre_id is not null and not private.in_theatre(new.theatre_id) then
    perform private.fail('not_allowed', 'Join this theatre to share work there.');
  end if;
  -- Work shared while a theatre is members-only stays that way, even if the theatre opens up later.
  new.members_only := new.theatre_id is not null and (new.members_only or (select visibility from public.theatres where id = new.theatre_id) = 'members');
  if new.interprets_id is not null then
    select * into original from public.works w where w.id = new.interprets_id and not w.hidden and private.can_see(w);
    if original.id is null then perform private.fail('not_available', 'The work you’re interpreting isn’t available.'); end if;
    if original.owner_id = new.owner_id then perform private.fail('not_allowed', 'Interpretations are for other people’s work.'); end if;
  end if;
  return new;
end $$;
create function private.on_work_audience() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.members_only and (select visibility from public.theatres where id = new.theatre_id) = 'members' then new.members_only := true; end if;
  return new;
end $$;
create trigger keep_audience before update of members_only on public.works for each row execute function private.on_work_audience();

create function private.after_work() returns trigger language plpgsql security definer set search_path = '' as $$
declare original public.works;
begin
  select * into original from public.works where id = new.interprets_id;
  perform private.notify(original.owner_id, 'interpretation', new.id, original.title);
  return null;
end $$;
create trigger tell after insert on public.works for each row when (new.interprets_id is not null) execute function private.after_work();

-- ---------- changes with rules ----------
create function public.join_theatre(theatre uuid, code text default '') returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); t public.theatres;
begin
  select * into t from public.theatres where id = theatre and not hidden;
  if t.id is null then perform private.fail('not_available', 'This theatre isn’t available.'); end if;
  if exists (select 1 from public.theatre_members where theatre_id = theatre and user_id = me and role = 'removed') then perform private.fail('not_allowed', 'A director removed you from this theatre, so you can’t join it.'); end if;
  if t.needs_invite and code is distinct from t.invite_code and not private.is_admin() then perform private.fail('not_allowed', 'You need an invite link from a member to join.'); end if;
  insert into public.theatre_members (theatre_id, user_id) values (theatre, me) on conflict do nothing;
end $$;

create function public.leave_theatre(theatre uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  perform 1 from public.theatres where id = theatre for update; -- Two directors leaving at once wait for each other.
  if exists (select 1 from public.theatre_members where theatre_id = theatre and user_id = me and role = 'director')
    and not exists (select 1 from public.theatre_members where theatre_id = theatre and user_id <> me and role = 'director')
    and private.member_count(theatre) > 1 then perform private.fail('not_allowed', 'You’re the only director. Make someone else a director first.'); end if;
  delete from public.theatre_members where theatre_id = theatre and user_id = me and role <> 'removed';
end $$;

create function public.set_theatre_role(theatre uuid, person uuid, new_role text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.directs(theatre) then perform private.fail('not_allowed', 'Only a director can do that.'); end if;
  if person = auth.uid() then perform private.fail('not_allowed', 'Another director has to do that for you.'); end if;
  update public.theatre_members set role = new_role where theatre_id = theatre and user_id = person;
  if not found then perform private.fail('not_available', 'They aren’t a member any more.'); end if;
end $$;

create function public.set_picked(work uuid, pick boolean) returns void language plpgsql security definer set search_path = '' as $$
declare w public.works;
begin
  select * into w from public.works where id = work and not hidden for update;
  if w.id is null or not private.directs(w.theatre_id) then perform private.fail('not_allowed', 'Only the people running this can pick works.'); end if;
  if w.theatre_id is null and w.challenge_id is null then perform private.fail('not_allowed', 'Only works in a theatre or a challenge can be picked.'); end if;
  if w.picked = pick then return; end if;
  update public.works set picked = pick where id = work;
  if pick then perform private.notify(w.owner_id, 'picked', work, coalesce((select name from public.theatres where id = w.theatre_id), 'KALA'), true);
  else delete from public.notifications where kind = 'picked' and work_id = work; end if;
end $$;

-- The person who made the original can separate an interpretation from it. The other work stays up.
create function public.unlink_interpretation(work uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.works w set interprets_id = null where w.id = work and exists (select 1 from public.works o where o.id = w.interprets_id and o.owner_id = auth.uid());
  if not found then perform private.fail('not_allowed', 'Only the person who made the original can do that.'); end if;
end $$;

create function public.set_founding(person uuid, founding boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  update public.profiles set is_founding = founding where id = person and onboarded;
end $$;

create or replace function public.reorder_collection(collection uuid, works uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.collections where id = collection and owner_id = auth.uid()) then perform private.fail('not_available', 'This content isn’t available.'); end if;
  -- Works the owner can't currently see, such as hidden ones, are allowed to be missing and go last.
  if cardinality(works) <> (select count(distinct x) from unnest(works) x) or exists (select 1 from unnest(works) x where not exists (select 1 from public.collection_items i where i.collection_id = collection and i.work_id = x))
    or exists (select 1 from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = collection and private.can_see(w) and not w.hidden and w.id <> all (works)) then
    perform private.fail('invalid', 'This collection changed. Reload it and try again.'); end if;
  update public.collection_items i set position = n.place from (
    select i2.work_id, row_number() over (order by array_position(works, i2.work_id) nulls last, i2.position) - 1 as place from public.collection_items i2 where i2.collection_id = collection) n
  where i.collection_id = collection and i.work_id = n.work_id;
end $$;

create or replace function public.report(kind text, target uuid, why text, message text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); owner uuid;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then perform private.fail('rate_limited', 'You’ve reached the limit for reports today. Try again later.'); end if;
  owner := case kind when 'work' then (select w.owner_id from public.works w where w.id = target and not w.hidden and private.can_see(w)) when 'comment' then (select author_id from public.comments where id = target) when 'profile' then target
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
      'excerpt', coalesce((select w.title from public.works w where w.id = r.target_id), (select c.body from public.comments c where c.id = r.target_id), (select t.name from public.theatres t where t.id = r.target_id), (select p.bio from public.profiles p where p.id = r.owner_id)))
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
      else 'Your comment was removed after a report. You can appeal to the grievance officer.' end, true);
  end if;
  insert into public.moderation_actions (moderator_id, report_id, target_type, target_id, action, reason) values (me, r.id, r.target_type, r.target_id, case when hide then 'hide' else 'dismiss' end, r.reason);
  -- One decision settles every open report about the same thing.
  for other in update public.reports set status = case when hide then 'actioned' else 'dismissed' end where target_id = r.target_id and status = 'open' returning reporter_id loop
    perform private.notify(other, 'report_outcome', null, case when hide then 'We reviewed your report and removed the content. Thank you.'
      else 'We reviewed your report and the content stays up. It doesn’t break the Community Guidelines.' end, true);
  end loop;
  delete from public.comments where id = c.id;
end $$;

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('exportedAt', now(),
    'profile', (select to_jsonb(p) - 'avatar_path' || jsonb_build_object('email', u.email) from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'works', coalesce((select jsonb_agg(to_jsonb(w) - 'media_path' - 'thumb_path') from public.works w where w.owner_id = auth.uid()), '[]'),
    'collections', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('works', coalesce((select jsonb_agg(w.title order by i.position) from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = c.id), '[]'))) from public.collections c where c.owner_id = auth.uid()), '[]'),
    'theatres', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'role', m.role, 'joinedAt', m.created_at)) from public.theatre_members m join public.theatres t on t.id = m.theatre_id where m.user_id = auth.uid()), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from public.comments c where c.author_id = auth.uid()), '[]')) $$;

-- ---------- what the apps read ----------
create or replace function private.work_json(w public.works, reason text default null) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', w.id, 'ownerId', w.owner_id, 'title', w.title, 'description', w.description, 'discipline', w.discipline, 'tags', w.tags, 'mediaKind', w.media_kind,
    'width', w.width, 'height', w.height, 'noAiTraining', w.no_ai_training, 'ownershipConfirmed', w.ownership_confirmed, 'hidden', w.hidden, 'createdAt', w.created_at,
    'body', left(w.body, 400), 'picked', w.picked, 'challengeId', w.challenge_id, 'theatreId', w.theatre_id, 'membersOnly', w.members_only,
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = w.theatre_id),
     'interpretsId', w.interprets_id,
    'challenge', (select jsonb_build_object('id', c.id, 'title', c.title) from public.challenges c where c.id = w.challenge_id),
    'interprets', (select jsonb_build_object('id', o.id, 'title', o.title, 'by', p.display_name) from public.works o join public.profiles p on p.id = o.owner_id where o.id = w.interprets_id and not o.hidden),
    'owner', private.person_json(w.owner_id), 'thumbUrl', 'works:' || w.thumb_path,
    'likeCount', (select count(*) from public.likes l where l.work_id = w.id),
    'liked', exists (select 1 from public.likes l where l.work_id = w.id and l.user_id = auth.uid()),
    'collected', exists (select 1 from public.collection_items i join public.collections c on c.id = i.collection_id where i.work_id = w.id and c.owner_id = auth.uid()),
    'reason', reason) $$;

create function private.challenge_json(c public.challenges) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'brief', c.brief, 'disciplines', c.disciplines, 'startsAt', c.starts_at, 'endsAt', c.ends_at, 'theatreId', c.theatre_id, 'openToAll', c.open_to_all,
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = c.theatre_id),
    'canEnter', c.theatre_id is null or c.open_to_all or private.in_theatre(c.theatre_id), 'canManage', private.directs(c.theatre_id),
    'state', case when c.starts_at > now() then 'planned' when c.ends_at > now() then 'open' else 'ended' end,
    'entryCount', (select count(*) from public.works w where w.challenge_id = c.id and not w.hidden),
    'entered', exists (select 1 from public.works w where w.challenge_id = c.id and w.owner_id = auth.uid()),
    'covers', coalesce((select jsonb_agg('works:' || t.thumb_path order by t.picked desc, t.created_at desc) from (
      select w.thumb_path, w.picked, w.created_at from public.works w where w.challenge_id = c.id and not w.hidden and w.thumb_path is not null order by w.picked desc, w.created_at desc limit 3) t), '[]')) $$;

-- Open ones first, the soonest to end at the top, then past ones, newest first.
create function public.challenges() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.challenge_json(c) order by c.ends_at <= now(), abs(extract(epoch from c.ends_at - now()))), '[]') from public.challenges c $$;

create function public.challenge_page(challenge uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = challenge;
  if c.id is null then perform private.fail('not_available', 'This challenge isn’t available.'); end if;
  return private.challenge_json(c) || jsonb_build_object('works', coalesce((select jsonb_agg(private.work_json(w) order by w.picked desc, w.created_at desc)
    from public.works w where w.id in (select x.id from public.works x where x.challenge_id = challenge and not x.hidden order by x.picked desc, x.created_at desc limit 200)), '[]'));
end $$;

create function private.theatre_json(theatre uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'about', t.about, 'city', t.city, 'visibility', t.visibility, 'needsInvite', t.needs_invite, 'hidden', t.hidden,
    'role', (select m.role from public.theatre_members m where m.theatre_id = t.id and m.user_id = auth.uid() and m.role <> 'removed'),
    'canManage', private.directs(t.id), 'canWatch', private.can_watch(t.id), 'memberCount', private.member_count(t.id), 'inviteCode', private.invite_code(t.id),
    'covers', coalesce((select jsonb_agg('works:' || x.thumb_path order by x.picked desc, x.created_at desc) from (
      select w.thumb_path, w.picked, w.created_at from public.works w where w.theatre_id = t.id and not w.hidden and w.thumb_path is not null order by w.picked desc, w.created_at desc limit 3) x), '[]'))
  from public.theatres t where t.id = theatre $$;

create function public.theatres() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.theatre_json(t.id) order by private.in_theatre(t.id) desc, private.member_count(t.id) desc, t.name), '[]') from public.theatres t $$;

create function public.theatre_page(theatre uuid) returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.theatres where id = theatre) then perform private.fail('not_available', 'This theatre isn’t available.'); end if;
  return private.theatre_json(theatre) || jsonb_build_object(
    'challenges', coalesce((select jsonb_agg(private.challenge_json(c) order by c.ends_at desc) from public.challenges c where c.theatre_id = theatre), '[]'),
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.id in (
      select x.id from public.works x where x.theatre_id = theatre and not x.hidden order by x.picked desc, x.created_at desc limit 200)), '[]'),
    'people', case when auth.uid() is null then '[]' else coalesce((select jsonb_agg(jsonb_build_object('person', private.person_json(m.user_id), 'role', m.role) order by m.role, m.created_at) from (
      select x.user_id, x.role, x.created_at from public.theatre_members x where x.theatre_id = theatre and x.role <> 'removed' order by x.role, x.created_at limit 200) m), '[]') end);
end $$;

create or replace function public.work_page(work uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare w public.works;
begin
  select * into w from public.works where id = work;
  if w.id is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  return private.work_json(w) || jsonb_build_object(
    'mediaUrl', 'works:' || w.media_path, 'body', w.body,
    'original', (select private.work_json(o) from public.works o where o.id = w.interprets_id and not o.hidden),
    'interpretations', coalesce((select jsonb_agg(private.work_json(o) order by o.created_at desc) from public.works o where o.id in (
      select x.id from public.works x where x.interprets_id = work and not x.hidden order by x.created_at desc limit 60)), '[]'),
    'commentCount', (select count(*) from public.comments c where c.work_id = work and (c.parent_id is null or exists (select 1 from public.comments p where p.id = c.parent_id))),
    'comments', coalesce((select jsonb_agg(private.comment_json(c) || jsonb_build_object('replies', coalesce(
        (select jsonb_agg(private.comment_json(r) || '{"replies": []}' order by r.created_at) from public.comments r where r.parent_id = c.id), '[]')) order by c.created_at)
      from public.comments c where c.work_id = work and c.parent_id is null), '[]'),
    'inCollections', coalesce((select jsonb_agg(private.collection_json(c)) from public.collections c where c.id in (
      select i.collection_id from public.collection_items i join public.collections x on x.id = i.collection_id where i.work_id = work and x.is_public limit 4)), '[]'),
    'moreByOwner', coalesce((select jsonb_agg(private.work_json(o) order by o.created_at desc) from public.works o where o.id in (
      select x.id from public.works x where x.owner_id = w.owner_id and x.id <> work and not x.hidden order by x.created_at desc limit 4)), '[]'));
end $$;

create or replace function public.home_sections() returns jsonb language plpgsql stable set search_path = '' as $$
declare me uuid := private.need_member();
begin
  return (with shown as materialized (select w.id, w.owner_id, w.created_at, w.interprets_id from public.works w where not w.hidden and w.owner_id <> me),
    following as (select s.id, s.created_at from shown s where s.owner_id in (select followed_id from public.follows where follower_id = me union select private.connected_ids(me)) order by 2 desc limit 6),
    fresh as (select s.id, s.created_at from shown s where s.created_at > now() - interval '7 days'
      and (select count(*) from public.works e where e.owner_id = s.owner_id and e.created_at < s.created_at) < 3 order by 2 desc limit 6),
    trending as (select s.id, sum(e.n) as n from shown s join (select work_id, 1 as n from public.likes where created_at > now() - interval '7 days'
      union all select work_id, 2 from public.collection_items where created_at > now() - interval '7 days') e on e.work_id = s.id group by 1 order by 2 desc, 1 limit 6),
    pairs as (select s.id, s.interprets_id, s.created_at from shown s join public.works o on o.id = s.interprets_id and not o.hidden order by s.created_at desc limit 4),
    mine as materialized (select theatre_id from public.theatre_members where user_id = me and role <> 'removed'),
    nearby as (select w.id, w.created_at from public.works w where w.theatre_id in (select theatre_id from mine) and w.owner_id <> me and not w.hidden order by 2 desc limit 9)
    select jsonb_build_object(
      'following', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from following f join public.works w on w.id = f.id), '[]'),
      'newArtists', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from fresh f join public.works w on w.id = f.id), '[]'),
      'trending', coalesce((select jsonb_agg(private.work_json(w) order by t.n desc, t.id) from trending t join public.works w on w.id = t.id), '[]'),
      'challenges', coalesce((select jsonb_agg(private.challenge_json(c) order by c.ends_at) from public.challenges c
        where c.starts_at <= now() and c.ends_at > now() and (c.theatre_id is null or c.theatre_id in (select theatre_id from mine))), '[]'),
      'theatres', coalesce((select jsonb_agg(private.theatre_json(theatre_id)) from mine), '[]'),
      'fromTheatres', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from nearby n join public.works w on w.id = n.id), '[]'),
      'interpretations', coalesce((select jsonb_agg(jsonb_build_object('original', private.work_json(o), 'answer', private.work_json(a)) order by p.created_at desc)
        from pairs p join public.works o on o.id = p.interprets_id join public.works a on a.id = p.id), '[]')));
end $$;

create or replace function public.profile_page(name text) returns jsonb language plpgsql stable set search_path = '' as $$
declare them uuid; me uuid := auth.uid(); match jsonb;
begin
  select id into them from public.profiles where username = name and onboarded;
  if them is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  if private.is_member() and them <> me then match := private.artist_match(them, private.own_tags(me) || private.engaged_tags(me), private.engaged_tags(me)); end if;
  return private.artist_json(them, match) || jsonb_build_object(
    'isMe', coalesce(them = me, false),
    'followingCount', (select count(*) from public.follows where follower_id = them),
    'connectionCount', (select count(*) from private.connected_ids(them)),
    'mutuals', coalesce((select jsonb_agg(private.person_json(x)) from private.connected_ids(them) x where me is not null and them <> me and x in (select private.connected_ids(me))), '[]'),
    'theatres', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name) from public.theatre_members m join public.theatres t on t.id = m.theatre_id where m.user_id = them), '[]'),
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.owner_id = them), '[]'),
    'collections', coalesce((select jsonb_agg(private.collection_json(c) order by c.created_at desc) from public.collections c where c.owner_id = them), '[]'));
end $$;

-- Interpreting a work is a sign of taste, like collecting or commenting on it.
-- Members-only works never shape what other people are told about someone's taste.
create or replace function private.engaged_tags(person uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct t), '{}') from public.works w cross join unnest(w.tags) t
  where (not w.members_only or person = auth.uid()) and w.id in (select work_id from private.collected(person) union select work_id from public.likes where user_id = person union select work_id from public.comments where author_id = person
    union select interprets_id from public.works where owner_id = person and interprets_id is not null) $$;
create or replace function private.own_tags(person uuid) returns text[] language sql stable security definer set search_path = '' as
  $$ select coalesce(array_agg(distinct t), '{}') from public.works w cross join unnest(w.tags) t where w.owner_id = person and (not w.members_only or person = auth.uid()) $$;

-- ---------- who may call what ----------
revoke execute on function private.in_theatre, private.directs, private.can_watch, private.can_see, private.invite_code, private.member_count, private.before_theatre, private.after_theatre, private.after_theatre_closes, private.on_work_audience, private.after_work,
  private.challenge_json, private.theatre_json, public.join_theatre, public.leave_theatre, public.set_theatre_role, public.set_picked, public.unlink_interpretation, public.set_founding,
  public.challenges, public.challenge_page, public.theatres, public.theatre_page from public, anon, authenticated;
grant execute on function private.in_theatre, private.directs, private.can_watch, private.can_see, private.invite_code, private.member_count, private.challenge_json, private.theatre_json,
  public.challenges, public.challenge_page, public.theatres, public.theatre_page to anon, authenticated;
grant execute on function public.join_theatre, public.leave_theatre, public.set_theatre_role, public.set_picked, public.unlink_interpretation, public.set_founding to authenticated;
