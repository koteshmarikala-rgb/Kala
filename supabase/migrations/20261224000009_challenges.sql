-- Challenges: the challenge of the week, easy ways in, an example, the audience's vote and past winners.

alter table public.challenges
  add column minutes int check (minutes between 1 and 10080), -- Roughly how long an answer takes. Null when nobody said.
  add column needs text not null default '' check (char_length(needs) <= 80), -- Such as "A phone camera is enough".
  add column featured boolean not null default false, -- The challenge of the week. Set through feature_challenge().
  add column example_id uuid references public.works on delete set null; -- Set through set_example().
create unique index challenges_one_featured on public.challenges (featured) where featured;
grant insert (minutes, needs), update (minutes, needs) on public.challenges to authenticated;

create table public.votes (
  challenge_id uuid not null references public.challenges on delete cascade,
  voter_id uuid not null references public.profiles on delete cascade,
  work_id uuid not null references public.works on delete cascade,
  created_at timestamptz not null default now(),
  primary key (challenge_id, voter_id)
);
create index on public.votes (work_id);
create index on public.votes (voter_id);
alter table public.votes enable row level security;
revoke all on public.votes from anon, authenticated;
grant select on public.votes to anon, authenticated; -- The policy gives visitors who aren't signed in nothing.
create policy "own votes" on public.votes for select using (voter_id = (select auth.uid())); -- Nobody sees how anyone else voted, or who is ahead.

-- Votes are taken until two days after the last day, so that late answers get a fair chance.
create function private.votes_close(c public.challenges) returns timestamptz language sql immutable set search_path = '' as $$ select c.ends_at + interval '2 days' $$;
create function private.voter_count(challenge uuid) returns bigint language sql stable security definer set search_path = '' as $$ select count(*) from public.votes where challenge_id = challenge $$;
-- The most voted for, once voting has closed. A tie is shared, and one vote alone isn't an audience.
create function private.audience_choice(challenge uuid) returns table (work uuid, votes bigint) language sql stable security definer set search_path = '' as $$
  with tally as (select v.work_id, count(*) as n from public.votes v join public.works w on w.id = v.work_id and w.challenge_id = v.challenge_id and not w.hidden
    where v.challenge_id = challenge and exists (select 1 from public.challenges c where c.id = challenge and private.votes_close(c) <= now()) group by 1)
  select work_id, n from tally where n >= 2 and n = (select max(n) from tally) $$;

-- With no work, takes the vote back.
create function public.cast_vote(challenge uuid, work uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); c public.challenges; w public.works;
begin
  select * into c from public.challenges where id = challenge and starts_at <= now() and private.can_watch(theatre_id);
  if c.id is null then perform private.fail('not_available', 'This challenge isn’t available.'); end if;
  if private.votes_close(c) <= now() then perform private.fail('not_allowed', 'Voting has closed.'); end if;
  if c.theatre_id is not null and not c.open_to_all and not private.in_theatre(c.theatre_id) then perform private.fail('not_allowed', 'Only members of its theatre vote here. Join first.'); end if;
  if work is null then delete from public.votes where challenge_id = challenge and voter_id = me; return; end if;
  select * into w from public.works x where x.id = work and x.challenge_id = challenge and not x.hidden and private.can_see(x);
  if w.id is null then perform private.fail('not_available', 'This work isn’t in the challenge any more.'); end if;
  if w.owner_id = me then perform private.fail('not_allowed', 'You can’t vote for your own work.'); end if;
  insert into public.votes (challenge_id, voter_id, work_id) values (challenge, me, work) on conflict (challenge_id, voter_id) do update set work_id = excluded.work_id, created_at = now();
end $$;

create function public.feature_challenge(challenge uuid, featured boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('not_allowed', 'Only KALA moderators can do that.'); end if;
  if feature_challenge.featured and not exists (select 1 from public.challenges c left join public.theatres t on t.id = c.theatre_id where c.id = challenge and (c.theatre_id is null or (t.visibility = 'public' and not t.hidden))) then
    perform private.fail('not_allowed', 'The challenge of the week has to be one that everyone can see.'); end if;
  update public.challenges c set featured = false where c.featured and (c.id = challenge or feature_challenge.featured);
  if feature_challenge.featured then update public.challenges c set featured = true where c.id = challenge; end if;
end $$;

-- An answer that shows newcomers what one can look like.
create function public.set_example(challenge uuid, work uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = challenge;
  if c.id is null or not private.directs(c.theatre_id) then perform private.fail('not_allowed', 'Only the people running this can do that.'); end if;
  if work is not null and not exists (select 1 from public.works w where w.id = work and w.challenge_id = challenge and not w.hidden) then perform private.fail('not_available', 'This work isn’t in the challenge any more.'); end if;
  update public.challenges set example_id = work where id = challenge;
end $$;

create or replace function private.challenge_json(c public.challenges) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'brief', c.brief, 'disciplines', c.disciplines, 'startsAt', c.starts_at, 'endsAt', c.ends_at, 'theatreId', c.theatre_id, 'openToAll', c.open_to_all,
    'minutes', c.minutes, 'needs', c.needs, 'featured', c.featured,
    'example', (select private.work_json(w) from public.works w where w.id = c.example_id and w.challenge_id = c.id and not w.hidden),
    'voting', c.starts_at <= now() and private.votes_close(c) > now(), 'votingEndsAt', private.votes_close(c), 'voterCount', private.voter_count(c.id),
    'myVote', (select v.work_id from public.votes v where v.challenge_id = c.id and v.voter_id = auth.uid()),
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = c.theatre_id),
    'canEnter', c.theatre_id is null or c.open_to_all or private.in_theatre(c.theatre_id), 'canManage', private.directs(c.theatre_id),
    'state', case when c.starts_at > now() then 'planned' when c.ends_at > now() then 'open' else 'ended' end,
    'entryCount', (select count(*) from public.works w where w.challenge_id = c.id and not w.hidden),
    'entered', exists (select 1 from public.works w where w.challenge_id = c.id and w.owner_id = auth.uid()),
    'covers', coalesce((select jsonb_agg('works:' || t.thumb_path order by t.picked desc, t.created_at desc) from (
      select w.thumb_path, w.picked, w.created_at from public.works w where w.challenge_id = c.id and not w.hidden and w.thumb_path is not null order by w.picked desc, w.created_at desc limit 3) t), '[]')) $$;

create or replace function public.challenge_page(challenge uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = challenge;
  if c.id is null then perform private.fail('not_available', 'This challenge isn’t available.'); end if;
  return private.challenge_json(c) || jsonb_build_object(
    'audience', coalesce((select jsonb_agg(jsonb_build_object('workId', a.work, 'votes', a.votes)) from private.audience_choice(challenge) a), '[]'),
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.picked desc, w.created_at desc)
      from public.works w where w.id in (select x.id from public.works x where x.challenge_id = challenge and not x.hidden order by x.picked desc, x.created_at desc limit 200)), '[]'));
end $$;

-- Works picked by directors or by the audience in challenges that are over, newest first. Runs with the caller's rights, so what they can't see stays out.
create function private.wins(person uuid, most int) returns jsonb language sql stable set search_path = '' as $$
  with over as (select c.* from public.challenges c where c.ends_at <= now() and (person is null or exists (select 1 from public.works w where w.challenge_id = c.id and w.owner_id = person)) order by c.ends_at desc limit 40),
    chosen as (select c.id as challenge, c.title, c.ends_at, w as work, w.id, w.picked, a.votes from over c join public.works w on w.challenge_id = c.id and not w.hidden and (person is null or w.owner_id = person)
      left join lateral private.audience_choice(c.id) a on a.work = w.id where w.picked or a.votes is not null order by c.ends_at desc, a.votes desc nulls last, w.created_at desc limit most)
  select coalesce(jsonb_agg(jsonb_build_object('work', private.work_json(work), 'challenge', jsonb_build_object('id', challenge, 'title', title), 'picked', picked, 'votes', votes) order by ends_at desc, votes desc nulls last, id), '[]')
  from chosen where private.person_json((work).owner_id) is not null $$;
create function public.winners() returns jsonb language sql stable set search_path = '' as $$ select private.wins(null, 12) $$;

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
    'wins', private.wins(them, 12),
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.owner_id = them), '[]'),
    'collections', coalesce((select jsonb_agg(private.collection_json(c) order by c.created_at desc) from public.collections c where c.owner_id = them), '[]'));
end $$;

-- Someone's copy of their data includes their votes.
alter function public.export_my_data() rename to export_before_votes;
alter function public.export_before_votes() set schema private;
create function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.export_before_votes() || jsonb_build_object('votes', coalesce((select jsonb_agg(jsonb_build_object('challenge', c.title, 'work', w.title, 'votedAt', v.created_at) order by v.created_at)
    from public.votes v join public.challenges c on c.id = v.challenge_id join public.works w on w.id = v.work_id where v.voter_id = auth.uid()), '[]')) $$;

revoke execute on function private.votes_close, private.voter_count, private.audience_choice, private.wins, private.export_before_votes, public.cast_vote, public.feature_challenge, public.set_example, public.winners, public.export_my_data from public, anon, authenticated;
grant execute on function private.votes_close, private.voter_count, private.audience_choice, private.wins, public.winners to anon, authenticated;
grant execute on function public.cast_vote, public.feature_challenge, public.set_example, public.export_my_data to authenticated;
