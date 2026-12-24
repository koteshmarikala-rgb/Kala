-- Moods, which come from what viewers felt, and named places, which an artist can choose for a work.

-- ---------- places ----------
-- A name and a spot on a drawn map of the theatre. Nothing here is a real position, and nothing is read from anyone's device.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  theatre_id uuid not null references public.theatres on delete cascade, -- Never a club: clubs share their theatre's places.
  name text not null check (char_length(btrim(name)) between 1 and 40),
  x real check (x between 0 and 1), -- From the left and the top. Null until a director puts it somewhere.
  y real check (y between 0 and 1),
  created_at timestamptz not null default now(),
  check ((x is null) = (y is null))
);
create unique index places_one_name on public.places (theatre_id, lower(btrim(name)));
alter table public.places enable row level security;
create policy "places of theatres they can see" on public.places for select using (private.can_watch(theatre_id));
revoke all on public.places from anon, authenticated;
grant select on public.places to anon, authenticated; -- Changed only through the functions below.

-- The theatre whose places a theatre or club uses.
create function private.grounds(theatre uuid) returns uuid language sql stable security definer set search_path = '' as
  $$ select coalesce(part_of, id) from public.theatres where id = theatre $$;

alter table public.works add column place_id uuid references public.places on delete set null;
create index on public.works (place_id);
grant insert (place_id), update (place_id) on public.works to authenticated;
create function private.before_work_place() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.theatre_id is null then new.place_id := null; end if; -- Its theatre has closed.
  if new.place_id is not null and (tg_op = 'INSERT' or new.place_id is distinct from old.place_id)
    and not exists (select 1 from public.places p where p.id = new.place_id and p.theatre_id = private.grounds(new.theatre_id)) then
    perform private.fail('invalid', 'Choose a place in the theatre this work is shown in.'); end if;
  return new;
end $$;
-- Named to run last, once a challenge entry has been given its challenge's theatre.
create trigger zz_place before insert or update of place_id, theatre_id on public.works for each row execute function private.before_work_place();

-- With an art form, the count and the newest works are only of that one.
create function private.place_json(p public.places, in_discipline text default '') returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'theatreId', p.theatre_id, 'name', p.name, 'x', p.x, 'y', p.y, 'canManage', private.directs(p.theatre_id),
    'count', (select count(*) from public.works w where w.place_id = p.id and not w.hidden and (in_discipline = '' or w.discipline = in_discipline)),
    'latest', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.id in (
      select o.id from public.works o where o.place_id = p.id and not o.hidden and (in_discipline = '' or o.discipline = in_discipline) order by o.created_at desc limit 4)), '[]')) $$;
create function public.places(theatre uuid, in_discipline text default '') returns jsonb language sql stable set search_path = '' as
  $$ select coalesce(jsonb_agg(private.place_json(p, in_discipline) order by p.name), '[]') from public.places p where p.theatre_id = private.grounds(theatre) $$;
create function public.place_page(place uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare p public.places;
begin
  select * into p from public.places where id = place;
  if p.id is null then perform private.fail('not_available', 'This place isn’t available.'); end if;
  return private.place_json(p) || jsonb_build_object('theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = p.theatre_id),
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.id in (
      select o.id from public.works o where o.place_id = place and not o.hidden order by o.created_at desc limit 60)), '[]'));
end $$;

-- Any member can name a place. Naming one that's there already gives it back. Only directors change them.
create function public.save_place(theatre uuid, new_name text, new_x real default null, new_y real default null, place uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare home uuid := private.grounds(theatre); found_id uuid; clean text := btrim(coalesce(new_name, ''));
begin
  perform private.need_member();
  if (new_x is null) <> (new_y is null) or char_length(clean) not between 1 and 40 then perform private.fail('invalid', 'Please check what you entered.'); end if;
  if home is null or not (private.in_theatre(home) or private.in_theatre(theatre) or private.directs(home)) then perform private.fail('not_allowed', 'Join this theatre to add a place.'); end if;
  if place is not null then
    if not private.directs(home) then perform private.fail('not_allowed', 'Only a director can change a place.'); end if;
    begin
      update public.places set name = clean, x = new_x, y = new_y where id = place and theatre_id = home;
      if not found then perform private.fail('not_available', 'This place isn’t available.'); end if;
    exception when unique_violation then perform private.fail('invalid', 'There’s already a place with that name.'); end;
    return place;
  end if;
  perform 1 from public.theatres where id = home for update; -- One at a time, so that the limit holds.
  select id into found_id from public.places where theatre_id = home and lower(btrim(name)) = lower(clean);
  if found_id is not null then return found_id; end if;
  if (select count(*) from public.places where theatre_id = home) >= 30 then perform private.fail('not_allowed', 'A theatre can have 30 places at most. Choose one that’s there.'); end if;
  insert into public.places (theatre_id, name, x, y) values (home, clean, new_x, new_y) returning id into found_id;
  return found_id;
end $$;
create function public.delete_place(place uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_member();
  if not exists (select 1 from public.places p where p.id = place and private.directs(p.theatre_id)) then perform private.fail('not_allowed', 'Only a director can remove a place.'); end if;
  delete from public.places where id = place;
end $$;

-- ---------- moods ----------
-- A mood shown beside a list of who responded would give away what a lone viewer felt. So each person now sees only
-- their own likes, and everything that counts likes counts them without names.
-- `own` is an artist's like of their own work. The view runs as its owner, on purpose: it names nobody.
create view private.like_marks as select l.work_id, l.created_at, l.user_id = w.owner_id as own from public.likes l join public.works w on w.id = l.work_id;
revoke all on private.like_marks from public, anon, authenticated;
grant select on private.like_marks to anon, authenticated;
drop policy "visible likes" on public.likes;
create policy "own likes" on public.likes for select using (user_id = (select auth.uid()));
do $$
declare f regprocedure;
begin
  foreach f in array array['public.home_sections()', 'public.happenings()', 'public.theatre_page(uuid)']::regprocedure[] loop
    execute replace(replace(pg_get_functiondef(f), 'public.likes', 'private.like_marks'), 'l.user_id <> o.owner_id', 'not l.own');
  end loop;
end $$;

-- What most people felt. When two feelings are level, the more recent one. Null until somebody has felt something.
create function private.mood_of(work uuid) returns text language sql stable security definer set search_path = '' as
  $$ select feeling from public.likes where work_id = work and feeling is not null group by feeling order by count(*) desc, max(created_at) desc, feeling limit 1 $$;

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
    'likeCount', (select count(*) from private.like_marks l where l.work_id = w.id),
    'liked', exists (select 1 from public.likes l where l.work_id = w.id and l.user_id = auth.uid()),
    'feeling', private.my_feeling(w.id),
    'mood', private.mood_of(w.id),
    'place', (select jsonb_build_object('id', p.id, 'name', p.name) from public.places p where p.id = w.place_id and private.can_watch(p.theatre_id)),
    'collected', exists (select 1 from public.collection_items i join public.collections c on c.id = i.collection_id where i.work_id = w.id and (i.added_by = auth.uid() or (c.owner_id = auth.uid() and c.theatre_id is null))),
    'reason', reason) $$;

-- Discover can keep to one mood. 'new' is for works nobody has responded to yet.
drop function public.discover_works(text, text, text, int);
create function public.discover_works(q text default '', in_discipline text default '', in_city text default '', most int default 120, in_mood text default '') returns jsonb language plpgsql stable set search_path = '' as $$
declare
  me uuid := private.need_member(); term text := lower(btrim(q)); mine jsonb := private.person_json(me); weight jsonb := (select private.feed_weights());
  love text[] := private.own_tags(me) || private.engaged_tags(me) || array(select lower(jsonb_array_elements_text(mine -> 'interests')));
begin
  return (with my_items as materialized (select i.work_id, min(i.created_at) as since from public.collection_items i join public.collections c on c.id = i.collection_id where c.owner_id = me group by 1),
    near as materialized (select distinct i.work_id from public.collection_items i where i.collection_id in (
      select i2.collection_id from public.collection_items i2 join public.collections c on c.id = i2.collection_id join my_items m on m.work_id = i2.work_id where c.owner_id <> me)),
    recent as materialized (select work_id, sum(n) as n from (
      select work_id, 1 as n from private.like_marks where created_at > now() - interval '7 days' union all select work_id, 2 from public.collection_items where created_at > now() - interval '7 days') x group by 1),
    connected as materialized (select x as id from private.connected_ids(me) x),
    candidates as materialized (
      select w.id, w.created_at, w.discipline, w.owner_id, private.person_json(w.owner_id) as owner, array(select unnest(w.tags) intersect select unnest(love)) as shared
      from public.works w where not w.hidden and (in_discipline = '' or w.discipline = in_discipline) and (in_mood = '' or coalesce(private.mood_of(w.id), 'new') = in_mood)
        and case when term = '' then w.owner_id <> me and not exists (select 1 from my_items m where m.work_id = w.id and m.since < now() - interval '1 hour')
            and not exists (select 1 from public.not_interested n where n.person_id = w.owner_id)
          when term like '#%' then exists (select 1 from unnest(w.tags) t where starts_with(t, substr(term, 2)))
          else strpos(lower(w.title || ' ' || array_to_string(w.tags, ' ') || ' ' || (private.person_json(w.owner_id) ->> 'displayName')), term) > 0 end),
    scored as (select c.id, s.score, s.reason from candidates c cross join lateral (
      select sum(v.p) as score, (array_agg(v.r order by v.p desc))[1] as reason from (values
        ((weight ->> 'interests')::numeric * least(1, cardinality(c.shared) * 0.4 + case when mine -> 'disciplines' ? c.discipline then 0.3 else 0 end),
          case when cardinality(c.shared) > 0 then 'Because you like ' || private.first_two(c.shared, c.shared) else 'Because you chose ' || lower(c.discipline) end),
        (case when exists (select 1 from near where near.work_id = c.id) then (weight ->> 'collections')::numeric else 0 end, 'Collected alongside works you collected'),
        (case when c.owner_id in (select id from connected) then (weight ->> 'relationship')::numeric else 0 end, 'You’re connected with ' || (c.owner ->> 'displayName')),
        (case when c.owner_id not in (select id from connected) and exists (select 1 from public.follows f where f.follower_id = me and f.followed_id = c.owner_id) then (weight ->> 'relationship')::numeric * 0.75 else 0 end, 'You follow ' || (c.owner ->> 'displayName')),
        ((weight ->> 'engagement')::numeric * least(1, coalesce((select n from recent where recent.work_id = c.id), 0) / 6.0), 'People are collecting this now'),
        ((weight ->> 'freshness')::numeric * exp(-extract(epoch from now() - c.created_at) / 1209600), 'New on KALA'),
        (case when c.owner ->> 'city' <> '' and lower(c.owner ->> 'city') = lower(mine ->> 'city') then (weight ->> 'location')::numeric else 0 end, 'Made in ' || (c.owner ->> 'city'))) v(p, r)) s
      where in_city = '' or c.owner ->> 'city' = in_city
      order by s.score desc, c.id limit least(most, 200))
    select coalesce(jsonb_agg(private.work_json(w, s.reason) order by s.score desc, s.id), '[]') from scored s join public.works w on w.id = s.id);
end $$;

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.export_before_votes() || jsonb_build_object(
    'votes', coalesce((select jsonb_agg(jsonb_build_object('challenge', c.title, 'work', w.title, 'votedAt', v.created_at) order by v.created_at)
      from public.votes v join public.challenges c on c.id = v.challenge_id join public.works w on w.id = v.work_id where v.voter_id = auth.uid()), '[]'),
    'spotlight', coalesce((select jsonb_agg(w.title order by s.created_at) from public.spotlight s join public.works w on w.id = s.work_id where s.user_id = auth.uid()), '[]'),
    'feelings', coalesce((select jsonb_agg(jsonb_build_object('work', w.title, 'feeling', l.feeling, 'at', l.created_at) order by l.created_at) from public.likes l join public.works w on w.id = l.work_id where l.user_id = auth.uid()), '[]'),
    'madeTogether', coalesce((select jsonb_agg(w.title) from public.work_makers k join public.works w on w.id = k.work_id where k.user_id = auth.uid() and k.accepted), '[]'),
    'addedToTheatreCollections', coalesce((select jsonb_agg(jsonb_build_object('collection', c.title, 'work', w.title, 'at', i.created_at) order by i.created_at) from public.collection_items i join public.collections c on c.id = i.collection_id join public.works w on w.id = i.work_id where i.added_by = auth.uid() and c.theatre_id is not null), '[]'),
    'meanings', coalesce((select jsonb_agg(jsonb_build_object('work', w.title, 'meaning', m.body)) from public.meanings m join public.works w on w.id = m.work_id where w.owner_id = auth.uid()), '[]'),
    'places', coalesce((select jsonb_agg(jsonb_build_object('work', w.title, 'place', p.name)) from public.works w join public.places p on p.id = w.place_id where w.owner_id = auth.uid()), '[]')) $$;

revoke execute on function private.grounds, private.before_work_place, private.place_json, private.mood_of, public.discover_works, public.places, public.place_page, public.save_place, public.delete_place from public, anon, authenticated;
grant execute on function private.grounds, private.place_json, private.mood_of, public.places, public.place_page to anon, authenticated;
grant execute on function public.discover_works, public.save_place, public.delete_place to authenticated;
