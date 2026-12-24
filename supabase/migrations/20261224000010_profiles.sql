-- Profiles: several roles at once, a spotlight of three works, badges, and theatres shown only when their owner says so.

alter table public.profiles
  add column stage_roles text[] not null default '{}' check (stage_roles <@ array['performer', 'audience'] and cardinality(stage_roles) <= 2), -- Empty until chosen: private.person_json() goes by "role".
  add column show_theatres boolean not null default false;
grant update (stage_roles, show_theatres) on public.profiles to authenticated;

create or replace function private.person_json(person uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'username', coalesce(p.username, ''), 'displayName', p.display_name, 'role', p.role, 'bio', p.bio,
    'stageRoles', case when p.stage_roles <> '{}' then p.stage_roles when p.role = 'enthusiast' then array['audience'] else array['performer'] end, 'showTheatres', p.show_theatres,
    'city', case when p.show_city or m.me then p.city else '' end, 'showCity', p.show_city, 'link', p.link, 'disciplines', p.disciplines, 'interests', p.interests,
    'avatarUrl', 'avatars:' || p.avatar_path, 'isFounding', p.is_founding, 'isAdmin', exists (select 1 from public.admins a where a.user_id = p.id), 'onboarded', p.onboarded,
    'termsAcceptedAt', case when m.me then p.terms_accepted_at end, 'termsVersion', case when m.me then p.terms_version end,
    'mutedNotifications', case when m.me then p.muted_notifications else '{}' end, 'createdAt', p.created_at)
  from public.profiles p cross join lateral (select coalesce(p.id = auth.uid(), false) as me) m
  where p.id = person and (m.me or (p.onboarded and not private.blocked_with(p.id))) $$;

-- Viewers can be there from the beginning too.
do $$ begin execute replace(pg_get_functiondef('private.artist_match'::regproc), 'Founding creator', 'Founding member'); end $$;

-- Up to three works at the top of a profile, the member's own or other people's.
create table public.spotlight (
  user_id uuid not null references public.profiles on delete cascade,
  work_id uuid not null references public.works on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, work_id)
);
create index on public.spotlight (work_id);
alter table public.spotlight enable row level security;
revoke all on public.spotlight from anon, authenticated;
grant select on public.spotlight to anon, authenticated;
create policy "visible spotlight" on public.spotlight for select using (not private.blocked_with(user_id));

create function public.set_spotlight(work uuid, pinned boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  if not set_spotlight.pinned then delete from public.spotlight where user_id = me and work_id = work; return; end if;
  if not exists (select 1 from public.works w where w.id = work and not w.hidden and private.can_see(w)) then perform private.fail('not_available', 'This content isn’t available.'); end if;
  perform 1 from public.profiles where id = me for update; -- Two pins at once wait for each other.
  -- A pinned work that has since been hidden doesn't take up a place.
  if (select count(*) from public.spotlight s join public.works w on w.id = s.work_id where s.user_id = me and s.work_id <> work and not w.hidden and private.can_see(w)) >= 3 then
    perform private.fail('not_allowed', 'Your spotlight holds three works. Unpin one first.'); end if;
  insert into public.spotlight (user_id, work_id) values (me, work) on conflict do nothing;
end $$;
create function public.my_spotlight() returns jsonb language sql stable set search_path = '' as $$ select coalesce(jsonb_agg(s.work_id), '[]') from public.spotlight s where s.user_id = auth.uid() $$;

-- Badges count only what everyone can see, so they give nothing away about members-only theatres.
create function private.badges(person uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(b), '[]') from (
    select 'founding' as b, 1 as place where exists (select 1 from public.profiles where id = person and is_founding)
    union all select 'front_row', 2 where (select count(distinct x.work_id) from (select work_id from public.likes where user_id = person union all select work_id from public.comments where author_id = person) x
      join public.works w on w.id = x.work_id and w.owner_id <> person and not w.hidden and not w.members_only) >= 10
    union all select 'curator', 3 where exists (select 1 from public.collections c where c.owner_id = person and c.is_public
      and (select count(*) from public.collection_items i join public.works w on w.id = i.work_id and not w.hidden and not w.members_only where i.collection_id = c.id) >= 5)
    union all select 'interpreter', 4 where exists (select 1 from public.works w where w.owner_id = person and w.interprets_id is not null and not w.hidden and not w.members_only)
    union all select 'debut', 5 where exists (select 1 from public.works w where w.owner_id = person and not w.hidden and not w.members_only)
    order by place) x $$;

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
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.owner_id = them), '[]'),
    'collections', coalesce((select jsonb_agg(private.collection_json(c) order by c.created_at desc) from public.collections c where c.owner_id = them), '[]'));
end $$;

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.export_before_votes() || jsonb_build_object(
    'votes', coalesce((select jsonb_agg(jsonb_build_object('challenge', c.title, 'work', w.title, 'votedAt', v.created_at) order by v.created_at)
      from public.votes v join public.challenges c on c.id = v.challenge_id join public.works w on w.id = v.work_id where v.voter_id = auth.uid()), '[]'),
    'spotlight', coalesce((select jsonb_agg(w.title order by s.created_at) from public.spotlight s join public.works w on w.id = s.work_id where s.user_id = auth.uid()), '[]')) $$;

revoke execute on function private.badges, public.set_spotlight, public.my_spotlight from public, anon, authenticated;
grant execute on function private.badges to anon, authenticated;
grant execute on function public.set_spotlight, public.my_spotlight to authenticated;
