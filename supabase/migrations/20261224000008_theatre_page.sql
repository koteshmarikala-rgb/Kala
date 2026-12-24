-- The theatre page: clubs inside a theatre, the star at the top, and the audience's choice.

alter table public.theatres
  add column part_of uuid references public.theatres on delete set null check (part_of <> id), -- A club belongs to a theatre. Clubs don't have clubs.
  add column star_work_id uuid references public.works on delete set null,
  add column star_challenge_id uuid references public.challenges on delete set null;
create index on public.theatres (part_of) where part_of is not null;
grant select (part_of, star_work_id, star_challenge_id), insert (part_of) on public.theatres to anon, authenticated;
revoke insert (part_of) on public.theatres from anon;

-- Every university can have its own "Dance Club".
drop index public.theatres_name;
create unique index theatres_name on public.theatres (coalesce(part_of, '00000000-0000-0000-0000-000000000000'), lower(btrim(name)));

-- The clubs of a members-only theatre are only shown to its members, and to the club's own.
drop policy "anyone finds a theatre" on public.theatres;
create policy "anyone finds a theatre" on public.theatres for select
  using (private.directs(id) or (not hidden and (part_of is null or private.can_watch(part_of) or private.in_theatre(id))));

create or replace function private.before_theatre() returns trigger language plpgsql security definer set search_path = '' as $$
declare home public.theatres;
begin
  if (select count(*) from public.theatres where created_by = new.created_by and created_at > now() - interval '1 day') >= 5 then
    perform private.fail('rate_limited', 'You’ve opened several theatres today. Try again tomorrow.'); end if;
  if new.part_of is not null then
    select * into home from public.theatres where id = new.part_of and not hidden for share; -- So it can't close to outsiders halfway through.
    if home.id is null then perform private.fail('not_available', 'This theatre isn’t available.'); end if;
    if not private.in_theatre(home.id) then perform private.fail('not_allowed', 'Join this theatre to start a club in it.'); end if;
    if home.part_of is not null then perform private.fail('not_allowed', 'A club can’t have clubs of its own.'); end if;
    if home.visibility = 'members' then new.visibility := 'members'; end if;
  end if;
  return new;
end $$;

create function private.before_theatre_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare plain text := btrim(new.name); n int := 1;
begin
  -- What happens in the clubs of a members-only theatre stays with members too.
  if new.part_of is not null and (select visibility from public.theatres where id = new.part_of) = 'members' then new.visibility := 'members'; end if;
  -- A club that goes its own way may find its name taken.
  if old.part_of is not null and new.part_of is null then
    while exists (select 1 from public.theatres where part_of is null and id <> new.id and lower(btrim(name)) = lower(btrim(new.name))) loop
      n := n + 1; new.name := left(plain, 74) || ' (' || n || ')';
    end loop;
  end if;
  return new;
end $$;
create trigger club_rules before update of visibility, part_of on public.theatres for each row execute function private.before_theatre_change();

create or replace function private.after_theatre_closes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.works set members_only = true where theatre_id = new.id and not members_only;
  update public.theatres set visibility = 'members' where part_of = new.id and visibility <> 'members';
  return null;
end $$;

-- Joining a club joins its theatre too, unless that needs an invite.
create or replace function public.join_theatre(theatre uuid, code text default '') returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); t public.theatres; home public.theatres;
begin
  select * into t from public.theatres where id = theatre and not hidden;
  if t.id is null then perform private.fail('not_available', 'This theatre isn’t available.'); end if;
  if exists (select 1 from public.theatre_members where theatre_id = theatre and user_id = me and role = 'removed') then perform private.fail('not_allowed', 'A director removed you from this theatre, so you can’t join it.'); end if;
  if t.needs_invite and code is distinct from t.invite_code and not private.is_admin() then perform private.fail('not_allowed', 'You need an invite link from a member to join.'); end if;
  if t.part_of is not null and not private.in_theatre(t.part_of) then
    select * into home from public.theatres where id = t.part_of;
    if home.hidden then perform private.fail('not_available', 'This theatre isn’t available.'); end if;
    if exists (select 1 from public.theatre_members where theatre_id = home.id and user_id = me and role = 'removed') then perform private.fail('not_allowed', 'A director removed you from ' || home.name || ', so you can’t join its clubs.'); end if;
    if home.needs_invite and not private.is_admin() then perform private.fail('not_allowed', 'Join ' || home.name || ' first. This club is part of it.'); end if;
    insert into public.theatre_members (theatre_id, user_id) values (home.id, me) on conflict do nothing;
  end if;
  insert into public.theatre_members (theatre_id, user_id) values (theatre, me) on conflict do nothing;
end $$;

-- Someone removed from a theatre is removed from its clubs. If that leaves a club without a director, whoever removed them takes over.
create or replace function public.set_theatre_role(theatre uuid, person uuid, new_role text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.directs(theatre) then perform private.fail('not_allowed', 'Only a director can do that.'); end if;
  if person = auth.uid() then perform private.fail('not_allowed', 'Another director has to do that for you.'); end if;
  update public.theatre_members set role = new_role where theatre_id = theatre and user_id = person;
  if not found then perform private.fail('not_available', 'They aren’t a member any more.'); end if;
  if new_role = 'removed' then
    with gone as (update public.theatre_members m set role = 'removed' from public.theatres c
      where c.id = m.theatre_id and c.part_of = theatre and m.user_id = person and m.role <> 'removed' returning m.theatre_id)
    insert into public.theatre_members (theatre_id, user_id, role)
      select g.theatre_id, auth.uid(), 'director' from gone g where not exists (select 1 from public.theatre_members x where x.theatre_id = g.theatre_id and x.user_id <> person and x.role = 'director')
      on conflict (theatre_id, user_id) do update set role = 'director';
  end if;
end $$;

-- A theatre's directors can take a club off its page. The club carries on by itself.
create function public.release_club(club uuid) returns void language plpgsql security definer set search_path = '' as $$
declare home uuid := (select part_of from public.theatres where id = club);
begin
  if home is null or not private.directs(home) then perform private.fail('not_allowed', 'Only a director can do that.'); end if;
  update public.theatres set part_of = null where id = club;
end $$;

-- One work or one challenge stands at the top of the page. With neither, the app chooses.
create function public.set_star(theatre uuid, work uuid default null, challenge uuid default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.directs(theatre) then perform private.fail('not_allowed', 'Only a director can do that.'); end if;
  if work is not null and not exists (select 1 from public.works w where w.id = work and w.theatre_id = theatre and not w.hidden)
    or challenge is not null and not exists (select 1 from public.challenges c where c.id = challenge and c.theatre_id = theatre) then perform private.fail('not_available', 'That isn’t in this theatre any more.'); end if;
  update public.theatres set star_work_id = work, star_challenge_id = case when work is null then challenge end where id = theatre;
  if work is not null then perform public.set_picked(work, true); end if;
end $$;

create or replace function private.theatre_json(theatre uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'about', t.about, 'city', t.city, 'visibility', t.visibility, 'needsInvite', t.needs_invite, 'hidden', t.hidden,
    'partOf', (select jsonb_build_object('id', h.id, 'name', h.name, 'joined', private.in_theatre(h.id), 'needsInvite', h.needs_invite) from public.theatres h where h.id = t.part_of),
    'role', (select m.role from public.theatre_members m where m.theatre_id = t.id and m.user_id = auth.uid() and m.role <> 'removed'),
    'canManage', private.directs(t.id), 'canWatch', private.can_watch(t.id), 'memberCount', private.member_count(t.id), 'inviteCode', private.invite_code(t.id),
    'covers', coalesce((select jsonb_agg('works:' || x.thumb_path order by x.picked desc, x.created_at desc) from (
      select w.thumb_path, w.picked, w.created_at from public.works w where w.theatre_id = t.id and not w.hidden and w.thumb_path is not null order by w.picked desc, w.created_at desc limit 3) x), '[]'))
  from public.theatres t where t.id = theatre $$;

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
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.id in (
      select x.id from public.works x where x.theatre_id = theatre and not x.hidden order by x.picked desc, x.created_at desc limit 200)), '[]'),
    'people', case when auth.uid() is null then '[]' else coalesce((select jsonb_agg(jsonb_build_object('person', private.person_json(m.user_id), 'role', m.role) order by m.role, m.created_at) from (
      select x.user_id, x.role, x.created_at from public.theatre_members x where x.theatre_id = theatre and x.role <> 'removed' order by x.role, x.created_at limit 200) m), '[]') end);
end $$;

revoke execute on function private.before_theatre_change, public.release_club, public.set_star from public, anon, authenticated;
grant execute on function public.release_club, public.set_star to authenticated;
