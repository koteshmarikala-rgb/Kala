-- Making things as a community: collections a theatre curates together, works made by several people, and showcases.

-- ---------- collections that belong to a theatre ----------
alter table public.collections add column theatre_id uuid references public.theatres on delete set null; -- Null for a personal one.
create index on public.collections (theatre_id);
alter table public.collection_items add column added_by uuid default auth.uid() references public.profiles on delete set null;
grant insert (theatre_id) on public.collections to authenticated;

-- A theatre's collection is as open as the theatre is.
create or replace function private.before_collection_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.theatre_id is not null then new.is_public := (select visibility = 'public' from public.theatres where id = new.theatre_id); end if;
  if not new.is_public then new.featured := false; end if;
  return new;
end $$;
create trigger as_open_as_theatre before insert on public.collections for each row execute function private.before_collection_change();
create function private.after_theatre_visibility() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin update public.collections set is_public = true where theatre_id = new.id; return null; end $$; -- The trigger above works out the value.
create trigger collections_follow after update of visibility on public.theatres for each row when (new.visibility <> old.visibility) execute function private.after_theatre_visibility();
-- It outlives the account of whoever started it.
create function private.before_person_goes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.collections c set owner_id = m.user_id from (select distinct on (theatre_id) theatre_id, user_id from public.theatre_members where user_id <> old.id and role <> 'removed' order by theatre_id, role, created_at) m
  where c.owner_id = old.id and c.theatre_id = m.theatre_id;
  return old;
end $$;
create trigger hand_over_collections before delete on public.profiles for each row execute function private.before_person_goes();

create function private.edits_collection(collection uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.collections c where c.id = collection and case when c.theatre_id is null then c.owner_id = auth.uid()
    else private.directs(c.theatre_id) or (c.owner_id = auth.uid() and private.in_theatre(c.theatre_id)) end) $$;
create function private.adds_to_collection(collection uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select private.edits_collection(collection) or exists (select 1 from public.collections c where c.id = collection and c.theatre_id is not null and private.in_theatre(c.theatre_id)) $$;

drop policy "visible collections" on public.collections;
create policy "visible collections" on public.collections for select using (case when theatre_id is null
  then owner_id = (select auth.uid()) or (is_public and not private.blocked_with(owner_id)) else private.can_watch(theatre_id) end);
drop policy "create own collection" on public.collections;
create policy "create own collection" on public.collections for insert
  with check (owner_id = (select auth.uid()) and (select private.is_member()) and (theatre_id is null or private.in_theatre(theatre_id)));
drop policy "edit own collection" on public.collections;
create policy "edit collection" on public.collections for update using (private.edits_collection(id));
drop policy "delete own collection" on public.collections;
create policy "delete collection" on public.collections for delete using (private.edits_collection(id));
drop policy "add visible works to own collection" on public.collection_items;
create policy "add visible works" on public.collection_items for insert
  with check (added_by = (select auth.uid()) and private.adds_to_collection(collection_id) and exists (select 1 from public.works w where w.id = work_id));
drop policy "remove from own collection" on public.collection_items;
create policy "remove from collection" on public.collection_items for delete
  using (private.edits_collection(collection_id) or (added_by = (select auth.uid()) and private.adds_to_collection(collection_id)));

create or replace function private.before_item() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Everyone in the theatre should be able to see what it collects.
  if exists (select 1 from public.collections c join public.works w on w.id = new.work_id where c.id = new.collection_id and c.theatre_id is not null and w.members_only and w.theatre_id is distinct from c.theatre_id) then
    perform private.fail('not_allowed', 'That work is only for the members of its own theatre, so it can’t be collected here.'); end if;
  new.position := (select coalesce(max(position), -1) + 1 from public.collection_items where collection_id = new.collection_id);
  return new;
end $$;
create or replace function private.on_item() returns trigger language plpgsql security definer set search_path = '' as $$
declare maker uuid := (select owner_id from public.works where id = new.work_id);
begin
  -- A private collection stays private: its owner's choice isn't announced.
  if exists (select 1 from public.collections c where c.id = new.collection_id and (c.is_public or exists (select 1 from public.theatre_members m where m.theatre_id = c.theatre_id and m.user_id = maker and m.role <> 'removed'))) then
    perform private.notify(maker, 'collect', new.work_id); end if;
  return null;
end $$;

create or replace function public.reorder_collection(collection uuid, works uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.edits_collection(collection) then perform private.fail('not_available', 'This content isn’t available.'); end if;
  -- Works the owner can't currently see, such as hidden ones, are allowed to be missing and go last.
  if cardinality(works) <> (select count(distinct x) from unnest(works) x) or exists (select 1 from unnest(works) x where not exists (select 1 from public.collection_items i where i.collection_id = collection and i.work_id = x))
    or exists (select 1 from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = collection and not w.hidden and private.can_see(w) and w.id <> all (works)) then
    perform private.fail('invalid', 'This collection changed. Reload it and try again.'); end if;
  update public.collection_items i set position = n.place from (
    select i2.work_id, row_number() over (order by array_position(works, i2.work_id) nulls last, i2.position) - 1 as place from public.collection_items i2 where i2.collection_id = collection) n
  where i.collection_id = collection and i.work_id = n.work_id;
end $$;

-- In a theatre's collection, each choice says something about whoever added it.
create or replace function private.collected(person uuid) returns table (work_id uuid, rank bigint) language sql stable security definer set search_path = '' as $$
  select r.work_id, min(r.n) from (
    select i.work_id, i.added_by, c.owner_id, c.theatre_id, row_number() over (partition by i.collection_id order by i.position) - 1 as n
    from public.collection_items i join public.collections c on c.id = i.collection_id
    where c.is_public or person = auth.uid()) r
  where case when r.theatre_id is null then r.owner_id = person else r.added_by = person end group by r.work_id $$;

create or replace function private.collection_json(c public.collections, reason text default null) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'ownerId', c.owner_id, 'title', c.title, 'description', c.description, 'isPublic', c.is_public, 'featured', c.featured, 'createdAt', c.created_at,
    'owner', private.person_json(c.owner_id), 'reason', reason, 'count', (select count(*) from private.works_in(c.id)),
    'theatreId', c.theatre_id, 'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = c.theatre_id),
    'canAdd', private.adds_to_collection(c.id), 'canManage', private.edits_collection(c.id),
    'covers', coalesce((select jsonb_agg('works:' || t.path order by t.place) from (select (x.w).thumb_path as path, x.place from private.works_in(c.id) x where (x.w).thumb_path is not null order by x.place limit 3) t), '[]')) $$;

create or replace function public.collection_page(collection uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare c public.collections;
begin
  select * into c from public.collections where id = collection;
  if c.id is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  return private.collection_json(c) || jsonb_build_object(
    'works', coalesce((select jsonb_agg(private.work_json(x.w) order by x.place) from private.works_in(collection) x), '[]'),
    'addedBy', case when c.theatre_id is null then '{}' else coalesce((select jsonb_object_agg(i.work_id, jsonb_build_object('id', p.id, 'name', p.display_name)) from public.collection_items i join public.profiles p on p.id = i.added_by where i.collection_id = collection), '{}') end);
end $$;

create or replace function public.my_collections(work uuid default null) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.collection_json(c) || case when work is null then '{}' else jsonb_build_object('containsWork', exists (select 1 from public.collection_items i where i.collection_id = c.id and i.work_id = work)) end
    order by c.created_at desc), '[]') from public.collections c where case when c.theatre_id is null then c.owner_id = private.need_member() else private.in_theatre(c.theatre_id) end $$;

-- ---------- works made together ----------
create table public.work_makers (
  work_id uuid not null references public.works on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (work_id, user_id)
);
create index on public.work_makers (user_id);
alter table public.work_makers enable row level security; -- No policies and no rights: only the functions below reach it.
revoke all on public.work_makers from anon, authenticated;

alter table public.notifications drop constraint notifications_kind_check,
  add constraint notifications_kind_check check (kind in ('follow', 'like', 'comment', 'collect', 'interpretation', 'picked', 'connection_request', 'connection_accepted', 'report_outcome', 'content_hidden', 'maker_request', 'maker_accepted', 'showcase'));

-- Nobody's name goes on a work until they've said yes.
create function private.makers_of(work uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.person order by x.created_at), '[]') from (select private.person_json(user_id) as person, created_at from public.work_makers where work_id = work and accepted) x where x.person is not null $$;
create function private.makes(work uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.work_makers where work_id = work and user_id = auth.uid() and accepted) $$;
create function private.asked_to_make(work uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.work_makers where work_id = work and user_id = auth.uid() and not accepted) $$;
create function private.asked_makers(work uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.person_json(k.user_id) order by k.created_at), '[]') from public.work_makers k join public.works w on w.id = k.work_id where k.work_id = work and not k.accepted and w.owner_id = auth.uid() and private.person_json(k.user_id) is not null $$;
create function private.made_with(person uuid) returns setof uuid language sql stable security definer set search_path = '' as
  $$ select work_id from public.work_makers where user_id = person and accepted $$;

create function public.ask_maker(work uuid, person uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); w public.works;
begin
  select * into w from public.works where id = work and owner_id = me;
  if w.id is null then perform private.fail('not_allowed', 'Only the artist can change this work.'); end if;
  if person = me then perform private.fail('invalid', 'Your name is already on it.'); end if;
  if private.connection_state(person) <> 'connected' then perform private.fail('not_allowed', 'Connect with them first, so they know who’s asking.'); end if;
  if w.members_only and not exists (select 1 from public.theatre_members where theatre_id = w.theatre_id and user_id = person and role <> 'removed') then
    perform private.fail('not_allowed', 'Only members of its theatre can see this work, and they aren’t one yet.'); end if;
  if (select count(*) from public.work_makers where work_id = work and user_id <> person) >= 5 then perform private.fail('not_allowed', 'A work can carry six names at most.'); end if;
  insert into public.work_makers (work_id, user_id) values (work, person) on conflict do nothing;
  if found then perform private.notify(person, 'maker_request', work); end if;
end $$;
create function public.answer_maker(work uuid, accept boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  if not private.asked_to_make(work) then perform private.fail('not_available', 'This request isn’t open any more.'); end if;
  if not accept then delete from public.work_makers where work_id = work and user_id = me; return; end if;
  update public.work_makers set accepted = true where work_id = work and user_id = me;
  delete from public.votes where work_id = work and voter_id = me; -- Nobody votes for their own work.
  perform private.notify((select owner_id from public.works where id = work), 'maker_accepted', work);
end $$;
create function public.remove_maker(work uuid, person uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if person <> private.need_member() and not exists (select 1 from public.works where id = work and owner_id = auth.uid()) then perform private.fail('not_allowed', 'Only the artist can change this work.'); end if;
  delete from public.work_makers where work_id = work and user_id = person;
end $$;

-- Makers know what their own work means.
create or replace function private.meaning_of(work uuid) returns text language sql stable security definer set search_path = '' as
  $$ select m.body from public.meanings m join public.works w on w.id = m.work_id where m.work_id = work and private.can_see(w) and (w.owner_id = auth.uid() or private.makes(work) or private.answered(work)) $$;
create or replace function private.before_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare parent public.comments;
begin
  if (select count(*) from public.comments where author_id = new.author_id and created_at > now() - interval '1 hour') >= 60 then
    perform private.fail('rate_limited', 'You’ve reached the limit for comments this hour. Try again later.'); end if;
  if new.is_view then
    if new.parent_id is not null then perform private.fail('invalid', 'Please check what you entered.'); end if;
    if exists (select 1 from public.works where id = new.work_id and owner_id = new.author_id) or private.makes(new.work_id) then perform private.fail('not_allowed', 'This is your own work. Add what it means to you instead.'); end if;
    if exists (select 1 from public.comments where work_id = new.work_id and author_id = new.author_id and is_view) then perform private.fail('invalid', 'You’ve already said what you see in this.'); end if;
  end if;
  if new.parent_id is not null then
    select * into parent from public.comments where id = new.parent_id and work_id = new.work_id;
    if parent.id is null or private.blocked_with(parent.author_id) then perform private.fail('not_available', 'This content isn’t available.'); end if;
    if parent.parent_id is not null then perform private.fail('invalid', 'You can only reply to a top-level comment.'); end if;
  end if;
  return new;
end $$;

create or replace function public.cast_vote(challenge uuid, work uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); c public.challenges; w public.works;
begin
  select * into c from public.challenges where id = challenge and starts_at <= now() and private.can_watch(theatre_id);
  if c.id is null then perform private.fail('not_available', 'This challenge isn’t available.'); end if;
  if private.votes_close(c) <= now() then perform private.fail('not_allowed', 'Voting has closed.'); end if;
  if c.theatre_id is not null and not c.open_to_all and not private.in_theatre(c.theatre_id) then perform private.fail('not_allowed', 'Only members of its theatre vote here. Join first.'); end if;
  if work is null then delete from public.votes where challenge_id = challenge and voter_id = me; return; end if;
  select * into w from public.works x where x.id = work and x.challenge_id = challenge and not x.hidden and private.can_see(x);
  if w.id is null then perform private.fail('not_available', 'This work isn’t in the challenge any more.'); end if;
  if w.owner_id = me or private.makes(work) then perform private.fail('not_allowed', 'You can’t vote for your own work.'); end if;
  insert into public.votes (challenge_id, voter_id, work_id) values (challenge, me, work) on conflict (challenge_id, voter_id) do update set work_id = excluded.work_id, created_at = now();
end $$;

-- ---------- showcases ----------
create table public.showcases (
  id uuid primary key default gen_random_uuid(),
  theatre_id uuid not null references public.theatres on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  statement text not null default '' check (char_length(statement) <= 1000),
  opens_at timestamptz not null,
  closes_at timestamptz check (closes_at > opens_at), -- Null when it stays open.
  created_at timestamptz not null default now()
);
create index on public.showcases (theatre_id, opens_at desc);
create table public.showcase_works (
  showcase_id uuid not null references public.showcases on delete cascade,
  work_id uuid not null references public.works on delete cascade,
  label text not null default '' check (char_length(label) <= 300), -- The words beside it on the wall.
  position int not null default 0,
  primary key (showcase_id, work_id)
);
create index on public.showcase_works (work_id);
alter table public.showcases enable row level security;
alter table public.showcase_works enable row level security;
revoke all on public.showcases, public.showcase_works from anon, authenticated;
grant select on public.showcases, public.showcase_works to anon, authenticated;
grant delete on public.showcases, public.showcase_works to authenticated; -- Everything else goes through save_showcase().
create policy "open showcases" on public.showcases for select using (private.can_watch(theatre_id) and (opens_at <= now() or private.directs(theatre_id)));
create policy "directors close showcases" on public.showcases for delete using (private.directs(theatre_id));
create policy "works on show" on public.showcase_works for select using (exists (select 1 from public.showcases s where s.id = showcase_id));
create policy "artists take their work down" on public.showcase_works for delete using (exists (select 1 from public.works w where w.id = work_id and w.owner_id = (select auth.uid())));

create function private.rooms_in(showcase uuid) returns table (w public.works, label text, place int) language sql stable set search_path = '' as
  $$ select w, x.label, x.position from public.showcase_works x join public.works w on w.id = x.work_id where x.showcase_id = showcase and not w.hidden $$;
create function private.showcase_json(s public.showcases) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'statement', s.statement, 'opensAt', s.opens_at, 'closesAt', s.closes_at,
    'state', case when s.opens_at > now() then 'planned' when s.closes_at <= now() then 'past' else 'open' end,
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = s.theatre_id), 'canManage', private.directs(s.theatre_id),
    'count', (select count(*) from private.rooms_in(s.id)),
    'covers', coalesce((select jsonb_agg('works:' || t.path order by t.place) from (select (x.w).thumb_path as path, x.place from private.rooms_in(s.id) x where (x.w).thumb_path is not null order by x.place limit 3) t), '[]')) $$;
create function public.showcases() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.showcase_json(s) order by s.opens_at desc), '[]') from public.showcases s where s.id in (
    select x.id from public.showcases x where x.opens_at <= now() and (x.closes_at is null or x.closes_at > now()) and exists (select 1 from private.rooms_in(x.id)) order by x.opens_at desc limit 12) $$;
create function public.showcase_page(showcase uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare s public.showcases;
begin
  select * into s from public.showcases where id = showcase;
  if s.id is null then perform private.fail('not_available', 'This showcase isn’t available.'); end if;
  return private.showcase_json(s) || jsonb_build_object('rooms', coalesce((select jsonb_agg(jsonb_build_object('work', private.work_json(x.w) || jsonb_build_object('body', (x.w).body), 'mediaUrl', 'works:' || (x.w).media_path, 'label', x.label) order by x.place) from private.rooms_in(showcase) x), '[]'));
end $$;

create function public.save_showcase(showcase uuid, theatre uuid, new_title text, new_statement text, opens timestamptz, closes timestamptz, rooms jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.showcases; before uuid[]; x record;
begin
  if theatre is null or not private.directs(theatre) then perform private.fail('not_allowed', 'Only a director can do that.'); end if;
  if closes <= opens then perform private.fail('invalid', 'The last day can’t be before the first.'); end if;
  if coalesce(jsonb_array_length(rooms), 0) not between 1 and 40 then perform private.fail('invalid', 'Choose between 1 and 40 works.'); end if;
  if exists (select 1 from jsonb_array_elements(rooms) r left join public.works w on w.id = (r ->> 'workId')::uuid where w.id is null or w.hidden or not private.can_see(w) or (w.members_only and w.theatre_id is distinct from theatre)) then
    perform private.fail('not_available', 'One of these works can’t be shown here any more.'); end if;
  if showcase is null then
    insert into public.showcases (theatre_id, title, statement, opens_at, closes_at) values (theatre, btrim(new_title), new_statement, opens, closes) returning * into s;
  else
    update public.showcases set title = btrim(new_title), statement = new_statement, opens_at = opens, closes_at = closes where id = showcase and theatre_id = theatre returning * into s;
    if s.id is null then perform private.fail('not_available', 'This showcase isn’t available.'); end if;
  end if;
  before := array(select work_id from public.showcase_works where showcase_id = s.id);
  delete from public.showcase_works where showcase_id = s.id;
  insert into public.showcase_works (showcase_id, work_id, label, position) select s.id, (r ->> 'workId')::uuid, coalesce(r ->> 'label', ''), n from jsonb_array_elements(rooms) with ordinality t(r, n);
  for x in select k.work_id, w.owner_id as person from public.showcase_works k join public.works w on w.id = k.work_id where k.showcase_id = s.id and k.work_id <> all (before)
    union select k.work_id, m.user_id from public.showcase_works k join public.work_makers m on m.work_id = k.work_id and m.accepted where k.showcase_id = s.id and k.work_id <> all (before) loop
    perform private.notify(x.person, 'showcase', x.work_id, s.title);
  end loop;
  return s.id;
end $$;

-- ---------- pages that now know about all of this ----------
create or replace function private.work_json(w public.works, reason text default null) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', w.id, 'ownerId', w.owner_id, 'title', w.title, 'description', w.description, 'discipline', w.discipline, 'tags', w.tags, 'mediaKind', w.media_kind,
    'width', w.width, 'height', w.height, 'noAiTraining', w.no_ai_training, 'ownershipConfirmed', w.ownership_confirmed, 'hidden', w.hidden, 'createdAt', w.created_at,
    'body', left(w.body, 400), 'picked', w.picked, 'challengeId', w.challenge_id, 'theatreId', w.theatre_id, 'membersOnly', w.members_only,
    'wantsFeedback', w.wants_feedback, 'hasMeaning', private.has_meaning(w.id), 'answered', private.answered(w.id),
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = w.theatre_id),
    'interpretsId', w.interprets_id,
    'challenge', (select jsonb_build_object('id', c.id, 'title', c.title) from public.challenges c where c.id = w.challenge_id),
    'interprets', (select jsonb_build_object('id', o.id, 'title', o.title, 'by', p.display_name) from public.works o join public.profiles p on p.id = o.owner_id where o.id = w.interprets_id and not o.hidden),
    'owner', private.person_json(w.owner_id), 'makers', private.makers_of(w.id), 'thumbUrl', 'works:' || w.thumb_path,
    'likeCount', (select count(*) from public.likes l where l.work_id = w.id),
    'liked', exists (select 1 from public.likes l where l.work_id = w.id and l.user_id = auth.uid()),
    'feeling', (select l.feeling from public.likes l where l.work_id = w.id and l.user_id = auth.uid()),
    'collected', exists (select 1 from public.collection_items i join public.collections c on c.id = i.collection_id where i.work_id = w.id and (i.added_by = auth.uid() or (c.owner_id = auth.uid() and c.theatre_id is null))),
    'reason', reason) $$;

create or replace function public.work_page(work uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare w public.works;
begin
  select * into w from public.works where id = work;
  if w.id is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  return private.work_json(w) || jsonb_build_object(
    'mediaUrl', 'works:' || w.media_path, 'body', w.body,
    'feelings', coalesce((select jsonb_agg(jsonb_build_object('feeling', f.feeling, 'count', f.n) order by f.n desc, f.feeling) from (
      select l.feeling, count(*) as n from public.likes l where l.work_id = work and l.feeling is not null group by 1) f), '[]'),
    'meaning', private.meaning_of(work),
    'myView', (select private.thread_json(c) from public.comments c where c.work_id = work and c.is_view and c.author_id = auth.uid()),
    -- What others saw waits too, so that everyone looks with their own eyes first.
    'views', coalesce((select jsonb_agg(private.thread_json(c) order by c.created_at desc) from public.comments c
      where c.work_id = work and c.is_view and c.author_id is distinct from auth.uid() and (w.owner_id = auth.uid() or private.makes(work) or private.answered(work))), '[]'),
    'viewCount', (select count(*) from public.comments c where c.work_id = work and c.is_view),
    'isMaker', private.makes(work), 'askedToMake', private.asked_to_make(work), 'asked', private.asked_makers(work),
    'showcases', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title) order by s.opens_at desc) from public.showcases s where s.id in (select x.showcase_id from public.showcase_works x where x.work_id = work)), '[]'),
    'original', (select private.work_json(o) from public.works o where o.id = w.interprets_id and not o.hidden),
    'interpretations', coalesce((select jsonb_agg(private.work_json(o) order by o.created_at desc) from public.works o where o.id in (
      select x.id from public.works x where x.interprets_id = work and not x.hidden order by x.created_at desc limit 60)), '[]'),
    'commentCount', (select count(*) from public.comments c where c.work_id = work and not c.is_view and (c.parent_id is null or exists (select 1 from public.comments p where p.id = c.parent_id and not p.is_view))),
    'comments', coalesce((select jsonb_agg(private.thread_json(c) order by c.created_at) from public.comments c where c.work_id = work and c.parent_id is null and not c.is_view), '[]'),
    'inCollections', coalesce((select jsonb_agg(private.collection_json(c)) from public.collections c where c.id in (
      select i.collection_id from public.collection_items i join public.collections x on x.id = i.collection_id where i.work_id = work and x.is_public limit 4)), '[]'),
    'moreByOwner', coalesce((select jsonb_agg(private.work_json(o) order by o.created_at desc) from public.works o where o.id in (
      select x.id from public.works x where x.owner_id = w.owner_id and x.id <> work and not x.hidden order by x.created_at desc limit 4)), '[]'));
end $$;

create or replace function public.theatre_page(theatre uuid) returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.theatres where id = theatre) then perform private.fail('not_available', 'This theatre isn’t available.'); end if;
  return private.theatre_json(theatre) || jsonb_build_object(
    'star', (select case when t.star_work_id is not null then jsonb_build_object('kind', 'work', 'id', t.star_work_id) when t.star_challenge_id is not null then jsonb_build_object('kind', 'challenge', 'id', t.star_challenge_id) end from public.theatres t where t.id = theatre),
    -- Appreciated by the most people this week. Nobody's own appreciation of their own work counts.
    'loved', coalesce((select jsonb_agg(private.work_json(w) order by x.n desc, w.created_at desc) from (
      select l.work_id, count(*) as n from public.likes l join public.works o on o.id = l.work_id
      where o.theatre_id = theatre and not o.hidden and l.user_id <> o.owner_id and l.created_at > now() - interval '7 days' group by 1 order by 2 desc, max(o.created_at) desc limit 3) x join public.works w on w.id = x.work_id), '[]'),
    'clubs', coalesce((select jsonb_agg(private.theatre_json(c.id) order by private.member_count(c.id) desc, c.name) from public.theatres c where c.part_of = theatre), '[]'),
    'challenges', coalesce((select jsonb_agg(private.challenge_json(c) order by c.ends_at desc) from public.challenges c where c.theatre_id = theatre), '[]'),
    'collections', coalesce((select jsonb_agg(private.collection_json(c) order by c.created_at desc) from public.collections c where c.theatre_id = theatre), '[]'),
    'showcases', coalesce((select jsonb_agg(private.showcase_json(s) order by s.opens_at desc) from public.showcases s where s.theatre_id = theatre), '[]'),
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.id in (
      select x.id from public.works x where x.theatre_id = theatre and not x.hidden order by x.picked desc, x.created_at desc limit 200)), '[]'),
    'people', case when auth.uid() is null then '[]' else coalesce((select jsonb_agg(jsonb_build_object('person', private.person_json(m.user_id), 'role', m.role) order by m.role, m.created_at) from (
      select x.user_id, x.role, x.created_at from public.theatre_members x where x.theatre_id = theatre and x.role <> 'removed' order by x.role, x.created_at limit 200) m), '[]') end);
end $$;

create or replace function public.profile_page(name text) returns jsonb language plpgsql stable set search_path = '' as $$
declare them uuid; me uuid := auth.uid(); match jsonb; person jsonb;
begin
  select id into them from public.profiles where username = name and onboarded;
  if them is not null then person := private.person_json(them); end if;
  if person is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  if private.is_member() and them <> me then match := private.artist_match(them, private.own_tags(me) || private.engaged_tags(me), private.engaged_tags(me)); end if;
  return private.artist_json(them, match) || jsonb_build_object(
    'isMe', coalesce(them = me, false),
    'followingCount', (select count(*) from public.follows where follower_id = them),
    'connectionCount', (select count(*) from private.connected_ids(them)),
    'mutuals', coalesce((select jsonb_agg(private.person_json(x)) from private.connected_ids(them) x where me is not null and them <> me and x in (select private.connected_ids(me))), '[]'),
    'theatres', case when them = me or (person ->> 'showTheatres')::boolean then coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'role', m.role) order by t.part_of is not null, t.name)
      from public.theatre_members m join public.theatres t on t.id = m.theatre_id where m.user_id = them and m.role <> 'removed'), '[]') else '[]' end,
    'spotlight', coalesce((select jsonb_agg(private.work_json(x.w) order by x.at) from (select w, s.created_at as at from public.spotlight s join public.works w on w.id = s.work_id and not w.hidden
      where s.user_id = them and private.person_json(w.owner_id) is not null order by s.created_at limit 3) x), '[]'),
    'badges', private.badges(them),
    'wins', private.wins(them, 12),
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.owner_id = them or w.id in (select private.made_with(them))), '[]'),
    'collections', coalesce((select jsonb_agg(private.collection_json(c) order by c.created_at desc) from public.collections c where c.owner_id = them and c.theatre_id is null), '[]'));
end $$;

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.export_before_votes() || jsonb_build_object(
    'votes', coalesce((select jsonb_agg(jsonb_build_object('challenge', c.title, 'work', w.title, 'votedAt', v.created_at) order by v.created_at)
      from public.votes v join public.challenges c on c.id = v.challenge_id join public.works w on w.id = v.work_id where v.voter_id = auth.uid()), '[]'),
    'spotlight', coalesce((select jsonb_agg(w.title order by s.created_at) from public.spotlight s join public.works w on w.id = s.work_id where s.user_id = auth.uid()), '[]'),
    'feelings', coalesce((select jsonb_agg(jsonb_build_object('work', w.title, 'feeling', l.feeling, 'at', l.created_at) order by l.created_at) from public.likes l join public.works w on w.id = l.work_id where l.user_id = auth.uid()), '[]'),
    'madeTogether', coalesce((select jsonb_agg(w.title) from public.work_makers k join public.works w on w.id = k.work_id where k.user_id = auth.uid() and k.accepted), '[]'),
    'addedToTheatreCollections', coalesce((select jsonb_agg(jsonb_build_object('collection', c.title, 'work', w.title, 'at', i.created_at) order by i.created_at) from public.collection_items i join public.collections c on c.id = i.collection_id join public.works w on w.id = i.work_id where i.added_by = auth.uid() and c.theatre_id is not null), '[]'),
    'meanings', coalesce((select jsonb_agg(jsonb_build_object('work', w.title, 'meaning', m.body)) from public.meanings m join public.works w on w.id = m.work_id where w.owner_id = auth.uid()), '[]')) $$;

revoke execute on function private.after_theatre_visibility, private.before_person_goes, private.edits_collection, private.adds_to_collection, private.makers_of, private.makes, private.asked_to_make, private.asked_makers, private.made_with,
  private.rooms_in, private.showcase_json, public.ask_maker, public.answer_maker, public.remove_maker, public.showcases, public.showcase_page, public.save_showcase from public, anon, authenticated;
grant execute on function private.edits_collection, private.adds_to_collection, private.makers_of, private.makes, private.asked_to_make, private.asked_makers, private.made_with, private.rooms_in, private.showcase_json, public.showcases, public.showcase_page to anon, authenticated;
grant execute on function public.ask_maker, public.answer_maker, public.remove_maker, public.save_showcase to authenticated;
