-- Launch numbers: who comes back, and who arrived from a shared link. Days are counted in India's time zone.

create table public.visits (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  primary key (user_id, day)
);
create index on public.visits (day);
create table public.arrivals (
  user_id uuid primary key references public.profiles on delete cascade,
  via text not null check (via in ('work', 'collection', 'challenge', 'theatre', 'direct'))
);
-- No policies and no rights on purpose: people only add their own through the functions below, and moderators only see totals.
alter table public.visits enable row level security;
alter table public.arrivals enable row level security;
revoke all on public.visits, public.arrivals from anon, authenticated;

create function private.india_day(at timestamptz) returns date language sql stable set search_path = '' as $$ select (at at time zone 'Asia/Kolkata')::date $$;

-- Notes that the caller used KALA today, once a day. Days older than a year are forgotten.
create function public.record_visit() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  insert into public.visits (user_id, day) values (me, private.india_day(now())) on conflict do nothing;
  if found then delete from public.visits where day < private.india_day(now()) - 365; end if;
end $$;

-- Called once, right after joining. Later calls change nothing.
create function public.record_arrival(via text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  insert into public.arrivals (user_id, via) select me, record_arrival.via from public.profiles p where p.id = me and p.terms_accepted_at > now() - interval '1 hour' on conflict do nothing;
end $$;

-- Totals only, without KALA's own moderators. Each "of" counts just the people who have been here long enough to tell.
create function public.launch_numbers() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := private.india_day(now()); this_week date := today - (extract(isodow from today)::int + 2) % 7; -- Weeks start on Friday.
begin
  perform private.need_admin();
  return (with people as materialized (
      select p.id, p.role = 'enthusiast' as viewer, p.terms_accepted_at as at, private.india_day(p.terms_accepted_at) as joined
      from public.profiles p where p.onboarded and not exists (select 1 from public.admins a where a.user_id = p.id)),
    facts as materialized (select p.*,
        exists (select 1 from public.works w where w.owner_id = p.id and w.created_at < p.at + interval '7 days') as published,
        exists (select 1 from public.follows f where f.follower_id = p.id and f.created_at < p.at + interval '7 days')
          or exists (select 1 from public.comments c where c.author_id = p.id and c.created_at < p.at + interval '7 days')
          or exists (select 1 from public.collections c join public.collection_items i on i.collection_id = c.id where c.owner_id = p.id and i.created_at < p.at + interval '7 days') as joined_in,
        exists (select 1 from public.visits v where v.user_id = p.id and v.day between p.joined + 1 and p.joined + 7) as back7,
        exists (select 1 from public.visits v where v.user_id = p.id and v.day >= p.joined + 30) as back30,
        exists (select 1 from public.visits v where v.user_id = p.id and v.day > today - 7) as active,
        exists (select 1 from public.works w where w.owner_id = p.id and w.challenge_id is not null and w.created_at > now() - interval '7 days') as entered,
        exists (select 1 from public.works w where w.owner_id = p.id) as posted
      from people p),
    grouped as (select g.viewer, jsonb_build_object(
        'joined', count(f.id),
        'acted', jsonb_build_object('n', count(*) filter (where joined + 7 < today and (published or (g.viewer and joined_in))), 'of', count(*) filter (where joined + 7 < today)),
        'back7', jsonb_build_object('n', count(*) filter (where joined + 7 < today and back7), 'of', count(*) filter (where joined + 7 < today)),
        'back30', jsonb_build_object('n', count(*) filter (where joined + 30 < today and back30), 'of', count(*) filter (where joined + 30 < today)),
        'entered', jsonb_build_object('n', count(*) filter (where active and entered), 'of', count(*) filter (where active)),
        'posted', jsonb_build_object('n', count(*) filter (where posted), 'of', count(f.id))) as j
      from (values (false), (true)) g(viewer) left join facts f on f.viewer = g.viewer group by g.viewer),
    entries as materialized (select w.id, w.created_at from public.works w where w.challenge_id is not null and not w.hidden)
    select jsonb_build_object(
      'creators', (select j from grouped where not viewer), 'viewers', (select j from grouped where viewer),
      'shared', (select jsonb_build_object('n', count(*) filter (where a.via <> 'direct'), 'of', count(*)) from public.arrivals a join people p on p.id = a.user_id),
      'answered', (select jsonb_build_object('n', count(*) filter (where exists (select 1 from public.works x where x.interprets_id = e.id and not x.hidden)), 'of', count(*)) from entries e),
      'works', (select count(*) from public.works where not hidden),
      'weeks', (select coalesce(jsonb_agg(jsonb_build_object('start', s.day,
          'joined', (select count(*) from people p where p.joined between s.day and s.day + 6),
          'active', (select count(distinct v.user_id) from public.visits v join people p on p.id = v.user_id where v.day between s.day and s.day + 6),
          'entries', (select count(*) from entries e where private.india_day(e.created_at) between s.day and s.day + 6),
          'interpretations', (select count(*) from public.works w where w.interprets_id is not null and not w.hidden and private.india_day(w.created_at) between s.day and s.day + 6)) order by s.day desc), '[]')
        from (select this_week - 7 * n as day from generate_series(0, 7) n) s)));
end $$;

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('exportedAt', now(),
    'profile', (select to_jsonb(p) - 'avatar_path' || jsonb_build_object('email', u.email) from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'works', coalesce((select jsonb_agg(to_jsonb(w) - 'media_path' - 'thumb_path') from public.works w where w.owner_id = auth.uid()), '[]'),
    'collections', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('works', coalesce((select jsonb_agg(w.title order by i.position) from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = c.id), '[]'))) from public.collections c where c.owner_id = auth.uid()), '[]'),
    'theatres', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'role', m.role, 'joinedAt', m.created_at)) from public.theatre_members m join public.theatres t on t.id = m.theatre_id where m.user_id = auth.uid()), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from public.comments c where c.author_id = auth.uid()), '[]'),
    'messagesSent', coalesce((select jsonb_agg(jsonb_build_object('to', p.username, 'body', m.body, 'sentAt', m.created_at) order by m.created_at) from public.messages m join public.profiles p on p.id = m.recipient_id where m.sender_id = auth.uid()), '[]'),
    'daysVisited', coalesce((select jsonb_agg(v.day order by v.day) from public.visits v where v.user_id = auth.uid()), '[]'),
    'arrivedFrom', (select a.via from public.arrivals a where a.user_id = auth.uid())) $$;

revoke execute on function private.india_day, public.record_visit, public.record_arrival, public.launch_numbers from public, anon, authenticated;
grant execute on function public.record_visit, public.record_arrival, public.launch_numbers to authenticated;
