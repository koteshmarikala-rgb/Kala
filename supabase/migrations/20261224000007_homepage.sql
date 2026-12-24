-- The homepage: news from theatres and from KALA, what's happening in a member's theatres and city, and this week's trends.

create table public.updates (
  id uuid primary key default gen_random_uuid(),
  theatre_id uuid references public.theatres on delete cascade, -- Null when it's from KALA itself.
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null default 'update' check (kind in ('update', 'news')), -- 'news' is a link to a story on another website.
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  link text not null default '' check (link = '' or (link ~ '^https?://[^[:space:]]+$' and char_length(link) <= 500)),
  created_at timestamptz not null default now(),
  constraint updates_news_is_a_link check (kind = 'update' or (theatre_id is null and link <> '' and char_length(body) <= 200))
);
create index on public.updates (theatre_id, created_at desc);
alter table public.updates enable row level security;
revoke all on public.updates from anon, authenticated;
grant select on public.updates to anon, authenticated;
grant insert (id, theatre_id, kind, body, link), delete on public.updates to authenticated;
-- A theatre's updates are for whoever can watch it. Directors write them, and only moderators write KALA's.
create policy "visible updates" on public.updates for select using (theatre_id is null or private.can_watch(theatre_id));
create policy "directors post" on public.updates for insert with check (private.directs(theatre_id));
create policy "directors remove" on public.updates for delete using (private.directs(theatre_id));

create function private.before_update_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.updates where author_id = new.author_id and created_at > now() - interval '1 day') >= 20 then
    perform private.fail('rate_limited', 'You’ve posted a lot today. Try again tomorrow.'); end if;
  return new;
end $$;
create trigger limits before insert on public.updates for each row execute function private.before_update_post();

create function private.update_json(u public.updates) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'kind', u.kind, 'body', u.body, 'link', u.link, 'createdAt', u.created_at, 'author', private.person_json(u.author_id),
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = u.theatre_id), 'canDelete', private.directs(u.theatre_id)) $$;

-- One theatre's updates, or KALA's own when no theatre is given.
create function public.updates_from(theatre uuid default null) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.update_json(u) order by u.created_at desc) filter (where private.person_json(u.author_id) is not null), '[]')
  from (select * from public.updates x where x.theatre_id is not distinct from updates_from.theatre order by x.created_at desc limit 40) u $$;

-- Runs with the caller's own rights, so hidden, members-only and blocked things stay out.
create function public.happenings() returns jsonb language plpgsql stable set search_path = '' as $$
declare me uuid := private.need_member(); my_city text := btrim(private.city_of(me));
begin
  return (with mine as materialized (select theatre_id as id from public.theatre_members where user_id = me and role <> 'removed'),
    recent as materialized (select w.id, w.theatre_id, w.owner_id, w.created_at, w.interprets_id, w.tags, w.created_at > now() - interval '7 days' as fresh
      from public.works w where not w.hidden and w.created_at > now() - interval '14 days'),
    posts as materialized (select u, u.kind, u.created_at from public.updates u where u.created_at > now() - interval '30 days' and (u.theatre_id is null or u.theatre_id in (select id from mine)) and private.person_json(u.author_id) is not null),
    activity as (
      select x.* from (
        select case when r.interprets_id is null then 'work' else 'interpretation' end as kind, r.created_at as at, r.id, r.owner_id as person, r.theatre_id as theatre from recent r where r.theatre_id in (select id from mine) and r.owner_id <> me
        union all select 'challenge', c.starts_at, c.id, null, c.theatre_id from public.challenges c where c.theatre_id in (select id from mine) and c.starts_at between now() - interval '14 days' and now()
        union all select 'joined', m.created_at, m.user_id, m.user_id, m.theatre_id from public.theatre_members m where m.theatre_id in (select id from mine) and m.user_id <> me and m.role <> 'removed' and m.created_at > now() - interval '14 days') x
      where x.person is null or private.person_json(x.person) is not null order by x.at desc limit 8),
    around as (
      select x.* from (
        select case when r.interprets_id is null then 'work' else 'interpretation' end as kind, r.created_at as at, r.id, r.owner_id as person, r.theatre_id as theatre from recent r left join public.theatres t on t.id = r.theatre_id
          where r.owner_id <> me and (r.theatre_id is null or r.theatre_id not in (select id from mine)) and (lower(btrim(t.city)) = lower(my_city) or lower(btrim(private.city_of(r.owner_id))) = lower(my_city))
        union all select 'challenge', c.starts_at, c.id, null, c.theatre_id from public.challenges c join public.theatres t on t.id = c.theatre_id
          where lower(btrim(t.city)) = lower(my_city) and t.id not in (select id from mine) and c.starts_at between now() - interval '14 days' and now()
        union all select 'theatre', t.created_at, t.id, null, t.id from public.theatres t where not t.hidden and lower(btrim(t.city)) = lower(my_city) and t.id not in (select id from mine) and t.created_at > now() - interval '30 days') x
      where my_city <> '' and (x.person is null or private.person_json(x.person) is not null) order by x.at desc limit 8),
    touched as materialized (select id from recent where fresh union select work_id from public.likes where created_at > now() - interval '7 days' union select work_id from public.collection_items where created_at > now() - interval '7 days'),
    tags as (select t as tag, count(*) as n from touched x join public.works w on w.id = x.id and not w.hidden cross join unnest(w.tags) t group by 1 having count(*) >= 2 order by 2 desc, 1 limit 8),
    busy as (select e.id, count(*) as n from (select theatre_id as id from recent where fresh and theatre_id is not null
        union all select theatre_id from public.theatre_members where role <> 'removed' and created_at > now() - interval '7 days') e join public.theatres t on t.id = e.id and not t.hidden group by 1 order by 2 desc, 1 limit 3)
    select jsonb_build_object(
      'updates', (select coalesce(jsonb_agg(private.update_json(p.u) order by p.created_at desc), '[]') from (select * from posts where kind = 'update' order by created_at desc limit 5) p),
      'news', (select coalesce(jsonb_agg(private.update_json(p.u) order by p.created_at desc), '[]') from (select * from posts where kind = 'news' order by created_at desc limit 5) p),
      'activity', (select coalesce(jsonb_agg(private.happening_json(a.kind, a.at, a.id, a.person, a.theatre) order by a.at desc), '[]') from activity a),
      'city', my_city,
      'around', (select coalesce(jsonb_agg(private.happening_json(a.kind, a.at, a.id, a.person, a.theatre) order by a.at desc), '[]') from around a),
      'tags', (select coalesce(jsonb_agg(jsonb_build_object('tag', tag, 'count', n) order by n desc, tag), '[]') from tags),
      'busyTheatres', (select coalesce(jsonb_agg(private.theatre_json(id) order by n desc, id), '[]') from busy)));
end $$;
create function private.happening_json(kind text, at timestamptz, subject uuid, person uuid, theatre uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', kind || ':' || subject || ':' || coalesce(theatre::text, ''), 'kind', kind, 'at', at, 'person', private.person_json(person),
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = theatre),
    'work', case when kind in ('work', 'interpretation') then (select private.work_json(w) from public.works w where w.id = subject) end,
    'challenge', case when kind = 'challenge' then (select jsonb_build_object('id', c.id, 'title', c.title) from public.challenges c where c.id = subject) end) $$;

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('exportedAt', now(),
    'profile', (select to_jsonb(p) - 'avatar_path' || jsonb_build_object('email', u.email) from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'works', coalesce((select jsonb_agg(to_jsonb(w) - 'media_path' - 'thumb_path') from public.works w where w.owner_id = auth.uid()), '[]'),
    'collections', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('works', coalesce((select jsonb_agg(w.title order by i.position) from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = c.id), '[]'))) from public.collections c where c.owner_id = auth.uid()), '[]'),
    'theatres', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'role', m.role, 'joinedAt', m.created_at)) from public.theatre_members m join public.theatres t on t.id = m.theatre_id where m.user_id = auth.uid()), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from public.comments c where c.author_id = auth.uid()), '[]'),
    'messagesSent', coalesce((select jsonb_agg(jsonb_build_object('to', p.username, 'body', m.body, 'sentAt', m.created_at) order by m.created_at) from public.messages m join public.profiles p on p.id = m.recipient_id where m.sender_id = auth.uid()), '[]'),
    'updates', coalesce((select jsonb_agg(jsonb_build_object('body', u.body, 'link', u.link, 'postedAt', u.created_at) order by u.created_at) from public.updates u where u.author_id = auth.uid()), '[]'),
    'daysVisited', coalesce((select jsonb_agg(v.day order by v.day) from public.visits v where v.user_id = auth.uid()), '[]'),
    'arrivedFrom', (select a.via from public.arrivals a where a.user_id = auth.uid())) $$;

revoke execute on function private.before_update_post, private.update_json, private.happening_json, public.updates_from, public.happenings from public, anon, authenticated;
grant execute on function private.update_json, public.updates_from to anon, authenticated;
grant execute on function private.happening_json, public.happenings to authenticated;
