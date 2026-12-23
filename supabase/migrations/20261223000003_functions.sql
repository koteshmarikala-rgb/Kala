-- What the apps call. Results use the names in packages/types, and files are given as
-- "works:<path>" or "avatars:<path>" for the client to turn into links that expire.
-- Functions run with the caller's own rights, so row-level security applies, unless they say
-- "security definer". Those check the caller themselves.

-- ---------- building blocks ----------
create function private.connected_ids(person uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  select o.id from public.connections c cross join lateral (select case when c.requester_id = person then c.recipient_id else c.requester_id end as id) o
  where c.status = 'accepted' and person in (c.requester_id, c.recipient_id) and not private.blocked_with(o.id) $$;

-- Declines are private: to the sender, a declined request looks pending until it would have expired.
create function private.looks_pending(c public.connections) returns boolean language sql stable set search_path = '' as
  $$ select c.created_at > now() - interval '30 days' and (c.status = 'pending' or (c.status = 'declined' and not c.withdrawn)) $$;

create function private.connection_state(person uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case when c.status = 'accepted' then 'connected' when c.requester_id = auth.uid() then 'outgoing' else 'incoming' end
    from public.connections c
    where ((c.requester_id = auth.uid() and c.recipient_id = person) or (c.requester_id = person and c.recipient_id = auth.uid()))
      and (c.status = 'accepted' or (c.requester_id = auth.uid() and private.looks_pending(c)) or (c.status = 'pending' and private.looks_pending(c)))
    order by (c.status = 'accepted') desc, c.created_at desc limit 1), 'none') $$;

create function private.city_of(person uuid) returns text language sql stable security definer set search_path = '' as
  $$ select case when show_city or id = auth.uid() then city else '' end from public.profiles where id = person $$;

create function private.person_json(person uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'username', coalesce(p.username, ''), 'displayName', p.display_name, 'role', p.role, 'bio', p.bio,
    'city', case when p.show_city or m.me then p.city else '' end, 'showCity', p.show_city, 'link', p.link, 'disciplines', p.disciplines, 'interests', p.interests,
    'avatarUrl', 'avatars:' || p.avatar_path, 'isFounding', p.is_founding, 'isAdmin', exists (select 1 from public.admins a where a.user_id = p.id), 'onboarded', p.onboarded,
    'termsAcceptedAt', case when m.me then p.terms_accepted_at end, 'termsVersion', case when m.me then p.terms_version end,
    'mutedNotifications', case when m.me then p.muted_notifications else '{}' end, 'createdAt', p.created_at)
  from public.profiles p cross join lateral (select coalesce(p.id = auth.uid(), false) as me) m
  where p.id = person and (m.me or (p.onboarded and not private.blocked_with(p.id))) $$;

create function private.work_json(w public.works, reason text default null) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', w.id, 'ownerId', w.owner_id, 'title', w.title, 'description', w.description, 'discipline', w.discipline, 'tags', w.tags, 'mediaKind', w.media_kind,
    'width', w.width, 'height', w.height, 'noAiTraining', w.no_ai_training, 'ownershipConfirmed', w.ownership_confirmed, 'hidden', w.hidden, 'createdAt', w.created_at,
    'owner', private.person_json(w.owner_id), 'thumbUrl', 'works:' || w.thumb_path,
    'likeCount', (select count(*) from public.likes l where l.work_id = w.id),
    'liked', exists (select 1 from public.likes l where l.work_id = w.id and l.user_id = auth.uid()),
    'collected', exists (select 1 from public.collection_items i join public.collections c on c.id = i.collection_id where i.work_id = w.id and c.owner_id = auth.uid()),
    'reason', reason) $$;

create function private.works_in(collection uuid) returns table (w public.works, place bigint) language sql stable set search_path = '' as $$
  select w, row_number() over (order by i.position) from public.collection_items i join public.works w on w.id = i.work_id
  where i.collection_id = collection and not w.hidden $$;

create function private.collection_json(c public.collections, reason text default null) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'ownerId', c.owner_id, 'title', c.title, 'description', c.description, 'isPublic', c.is_public, 'featured', c.featured, 'createdAt', c.created_at,
    'owner', private.person_json(c.owner_id), 'reason', reason, 'count', (select count(*) from private.works_in(c.id)),
    'covers', coalesce((select jsonb_agg('works:' || t.path order by t.place) from (select (x.w).thumb_path as path, x.place from private.works_in(c.id) x where (x.w).thumb_path is not null order by x.place limit 3) t), '[]')) $$;

-- ---------- matching ----------
create function private.jaccard(a text[], b text[]) returns numeric language sql immutable set search_path = '' as $$
  select coalesce((select count(*) from (select unnest(a) intersect select unnest(b)) x)::numeric / nullif((select count(*) from (select unnest(a) union select unnest(b)) x), 0), 0) $$;
create function private.first_two(a text[], b text[]) returns text language sql immutable set search_path = '' as $$
  select string_agg(lower(x), ' and ' order by n) from (select x, min(n) as n from unnest(a) with ordinality t(x, n) where x = any (b) group by x order by 2 limit 2) s $$;

-- What someone collected, with its best rank (0 is the top). Other people's private collections never count.
create function private.collected(person uuid) returns table (work_id uuid, rank bigint) language sql stable security definer set search_path = '' as $$
  select r.work_id, min(r.n) from (
    select i.work_id, row_number() over (partition by i.collection_id order by i.position) - 1 as n
    from public.collection_items i join public.collections c on c.id = i.collection_id
    where c.owner_id = person and (c.is_public or person = auth.uid())) r group by r.work_id $$;
create function private.engaged_tags(person uuid) returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct t), '{}') from public.works w cross join unnest(w.tags) t
  where w.id in (select work_id from private.collected(person) union select work_id from public.likes where user_id = person union select work_id from public.comments where author_id = person) $$;
create function private.own_tags(person uuid) returns text[] language sql stable security definer set search_path = '' as
  $$ select coalesce(array_agg(distinct t), '{}') from public.works w cross join unnest(w.tags) t where w.owner_id = person $$;

-- Scores one person for the caller, 0 to 100, with the reasons, strongest first.
create function private.artist_match(them uuid, my_tags text[], my_engaged text[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles; p public.profiles; w jsonb; their_engaged text[]; their_tags text[];
  same int; similar_ numeric; of_theirs int; pts numeric; score numeric := 0; found jsonb := '[]';
begin
  select * into me from public.profiles where id = auth.uid();
  select * into p from public.profiles where id = them;
  select weights into w from public.ranking_weights where name = 'artist';
  their_engaged := private.engaged_tags(them);
  their_tags := private.own_tags(them) || their_engaged;

  select count(*) filter (where a.work_id is not null and b.work_id is not null),
         coalesce(sum(least(coalesce(1 / (1 + a.rank * 0.25), 0), coalesce(1 / (1 + b.rank * 0.25), 0))) / nullif(sum(greatest(coalesce(1 / (1 + a.rank * 0.25), 0), coalesce(1 / (1 + b.rank * 0.25), 0))), 0), 0)
    into same, similar_ from private.collected(me.id) a full join private.collected(them) b using (work_id);
  select count(*) into of_theirs from private.collected(me.id) c join public.works x on x.id = c.work_id where x.owner_id = them;

  score := (w ->> 'collections')::numeric * least(1, similar_ * 2.5);
  found := found || jsonb_build_object('p', score, 'r', same || case when same = 1 then ' work' else ' works' end || ' in common with your collections');
  -- Collecting someone's work is a taste signal too, so it can fill the collection share.
  pts := (w ->> 'collections')::numeric * least(1, of_theirs * 0.4);
  found := found || jsonb_build_object('p', pts, 'r', case when of_theirs = 1 then 'You collected a work of theirs' else 'You collected ' || of_theirs || ' works of theirs' end);
  score := greatest(score, pts);

  pts := (w ->> 'interests')::numeric * least(1, private.jaccard(me.interests, p.interests) * 2);
  found := found || jsonb_build_object('p', pts, 'r', 'Also loves ' || private.first_two(me.interests, p.interests));
  score := score + pts;
  pts := (w ->> 'styles')::numeric * least(1, private.jaccard(my_tags, their_tags) + private.jaccard(me.disciplines, p.disciplines) / 2);
  found := found || jsonb_build_object('p', pts, 'r', coalesce('You both return to ' || private.first_two(my_tags, their_tags), 'Works in an art form you chose'));
  score := score + pts;
  pts := (w ->> 'engagement')::numeric * least(1, private.jaccard(my_engaged, their_engaged) * 1.5);
  found := found || jsonb_build_object('p', pts, 'r', 'Responds to the same kind of work');
  score := score + pts;
  -- A hidden city is never used or revealed.
  if p.show_city and me.city <> '' and lower(me.city) = lower(p.city) then
    score := score + (w ->> 'location')::numeric;
    found := found || jsonb_build_object('p', w -> 'location', 'r', 'Also in ' || p.city);
  end if;
  if p.is_founding then
    score := score + (w ->> 'foundingBonus')::numeric;
    found := found || jsonb_build_object('p', w -> 'foundingBonus', 'r', 'Founding creator');
  end if;
  return jsonb_build_object('score', least(100, round(score)),
    'reasons', (select coalesce(jsonb_agg(x -> 'r' order by (x ->> 'p')::numeric desc), '[]') from jsonb_array_elements(found) x where (x ->> 'p')::numeric > 0));
end $$;

create function private.artist_json(person uuid, match jsonb default null) returns jsonb language sql stable set search_path = '' as $$
  select private.person_json(person) || coalesce(match, '{"score": 0, "reasons": []}') || jsonb_build_object(
    'followerCount', (select count(*) from public.follows where followed_id = person),
    'following', exists (select 1 from public.follows where followed_id = person and follower_id = auth.uid()),
    'connection', private.connection_state(person),
    'recentWorks', coalesce((select jsonb_agg(private.work_json(r) order by r.created_at desc)
      from (select w.* from public.works w where w.owner_id = person and not w.hidden order by w.created_at desc limit 3) s join public.works r on r.id = s.id), '[]')) $$;

create function private.feed_weights() returns jsonb language sql stable security definer set search_path = '' as $$ select weights from public.ranking_weights where name = 'feed' $$;

-- Something just followed or collected stays listed for an hour, so lists don't shift under someone's finger.
create function public.discover_artists(q text default '', in_discipline text default '', in_city text default '', most int default 60) returns jsonb language plpgsql stable set search_path = '' as $$
declare me uuid := private.need_member(); term text := lower(btrim(ltrim(btrim(q), '@#'))); engaged text[] := private.engaged_tags(me); tags text[] := private.own_tags(me) || private.engaged_tags(me);
begin
  return (with people as materialized (
      select p.id, private.artist_match(p.id, tags, engaged) as match from public.profiles p
      where p.id <> me and p.onboarded and (in_discipline = '' or in_discipline = any (p.disciplines)) and (in_city = '' or private.city_of(p.id) = in_city)
        and case when term <> '' then strpos(lower(p.display_name || ' ' || p.username || ' ' || array_to_string(p.disciplines || p.interests, ' ')), term) > 0
          else not (private.person_json(p.id) ->> 'isAdmin')::boolean
            and not exists (select 1 from public.not_interested n where n.person_id = p.id)
            and not exists (select 1 from public.follows f where f.follower_id = me and f.followed_id = p.id and f.created_at < now() - interval '1 hour')
            and private.connection_state(p.id) <> 'connected' end),
    best as (select * from people order by (match ->> 'score')::int desc, id limit least(most, 200))
    select coalesce(jsonb_agg(private.artist_json(id, match) order by (match ->> 'score')::int desc, id), '[]') from best);
end $$;

create function public.discover_works(q text default '', in_discipline text default '', in_city text default '', most int default 120) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  me uuid := private.need_member(); term text := lower(btrim(q)); mine jsonb := private.person_json(me); weight jsonb := (select private.feed_weights());
  love text[] := private.own_tags(me) || private.engaged_tags(me) || array(select lower(jsonb_array_elements_text(mine -> 'interests')));
begin
  return (with my_items as materialized (select i.work_id, min(i.created_at) as since from public.collection_items i join public.collections c on c.id = i.collection_id where c.owner_id = me group by 1),
    near as materialized (select distinct i.work_id from public.collection_items i where i.collection_id in (
      select i2.collection_id from public.collection_items i2 join public.collections c on c.id = i2.collection_id join my_items m on m.work_id = i2.work_id where c.owner_id <> me)),
    recent as materialized (select work_id, sum(n) as n from (
      select work_id, 1 as n from public.likes where created_at > now() - interval '7 days' union all select work_id, 2 from public.collection_items where created_at > now() - interval '7 days') x group by 1),
    connected as materialized (select x as id from private.connected_ids(me) x),
    candidates as materialized (
      select w.id, w.created_at, w.discipline, w.owner_id, private.person_json(w.owner_id) as owner, array(select unnest(w.tags) intersect select unnest(love)) as shared
      from public.works w where not w.hidden and (in_discipline = '' or w.discipline = in_discipline)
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

create function public.discover_collections(q text default '', in_discipline text default '', in_city text default '', most int default 60) returns jsonb language plpgsql stable set search_path = '' as $$
declare me uuid := private.need_member(); term text := lower(btrim(ltrim(btrim(q), '#')));
  love text[] := private.own_tags(me) || private.engaged_tags(me) || array(select lower(jsonb_array_elements_text(private.person_json(me) -> 'interests')));
begin
  return (with stats as (
      select c.id, count(*) as n, count(*) filter (where (x.w).id in (select work_id from private.collected(me))) as common, count(*) filter (where (x.w).tags && love) as close_to,
        bool_or(in_discipline = '' or (x.w).discipline = in_discipline) as fits
      from public.collections c cross join lateral private.works_in(c.id) x where c.is_public and c.owner_id <> me group by c.id),
    best as (select c.id, s.common, s.close_to, s.common * 3 + s.close_to::numeric / s.n + case when c.featured then 0.5 else 0 end as score
      from stats s join public.collections c on c.id = s.id
      where s.fits and (in_city = '' or private.city_of(c.owner_id) = in_city)
        and (term = '' or strpos(lower(c.title || ' ' || c.description || ' ' || (private.person_json(c.owner_id) ->> 'displayName')), term) > 0)
      order by score desc, c.id limit least(most, 200))
    select coalesce(jsonb_agg(private.collection_json(c, case when b.common = 1 then '1 work in common with yours' when b.common > 1 then b.common || ' works in common with yours'
      when b.close_to > 0 then 'Close to what you love' when c.featured then 'Featured by KALA' end) order by b.score desc, b.id), '[]') from best b join public.collections c on c.id = b.id);
end $$;

-- ---------- pages ----------
create function public.me() returns jsonb language sql stable set search_path = '' as $$ select private.person_json(auth.uid()) $$;

create function public.featured() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.id in (select x.id from public.works x where not x.hidden and x.thumb_path is not null order by x.created_at desc limit 18)), '[]'),
    'collections', coalesce((select jsonb_agg(private.collection_json(c) order by c.created_at desc) from public.collections c where c.id in (select x.id from public.collections x where x.featured order by x.created_at desc limit 8)), '[]')) $$;

create function public.home_sections() returns jsonb language plpgsql stable set search_path = '' as $$
declare me uuid := private.need_member();
begin
  return (with shown as materialized (select w.id, w.owner_id, w.created_at from public.works w where not w.hidden and w.owner_id <> me),
    following as (select s.id, s.created_at from shown s where s.owner_id in (select followed_id from public.follows where follower_id = me union select private.connected_ids(me)) order by 2 desc limit 6),
    fresh as (select s.id, s.created_at from shown s where s.created_at > now() - interval '7 days'
      and (select count(*) from public.works e where e.owner_id = s.owner_id and e.created_at < s.created_at) < 3 order by 2 desc limit 6),
    trending as (select s.id, sum(e.n) as n from shown s join (select work_id, 1 as n from public.likes where created_at > now() - interval '7 days'
      union all select work_id, 2 from public.collection_items where created_at > now() - interval '7 days') e on e.work_id = s.id group by 1 order by 2 desc, 1 limit 6)
    select jsonb_build_object(
      'following', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from following f join public.works w on w.id = f.id), '[]'),
      'newArtists', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from fresh f join public.works w on w.id = f.id), '[]'),
      'trending', coalesce((select jsonb_agg(private.work_json(w) order by t.n desc, t.id) from trending t join public.works w on w.id = t.id), '[]')));
end $$;

create function public.cities() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(distinct city order by city), '[]') from public.profiles where onboarded and show_city and city <> '' and not private.blocked_with(id) $$;

create function private.comment_json(c public.comments) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'workId', c.work_id, 'authorId', c.author_id, 'parentId', c.parent_id, 'body', c.body, 'createdAt', c.created_at, 'author', private.person_json(c.author_id)) $$;

create function public.work_page(work uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare w public.works;
begin
  select * into w from public.works where id = work;
  if w.id is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  return private.work_json(w) || jsonb_build_object(
    'mediaUrl', 'works:' || w.media_path,
    'commentCount', (select count(*) from public.comments c where c.work_id = work and (c.parent_id is null or exists (select 1 from public.comments p where p.id = c.parent_id))),
    'comments', coalesce((select jsonb_agg(private.comment_json(c) || jsonb_build_object('replies', coalesce(
        (select jsonb_agg(private.comment_json(r) || '{"replies": []}' order by r.created_at) from public.comments r where r.parent_id = c.id), '[]')) order by c.created_at)
      from public.comments c where c.work_id = work and c.parent_id is null), '[]'),
    'inCollections', coalesce((select jsonb_agg(private.collection_json(c)) from public.collections c where c.id in (
      select i.collection_id from public.collection_items i join public.collections x on x.id = i.collection_id where i.work_id = work and x.is_public limit 4)), '[]'),
    'moreByOwner', coalesce((select jsonb_agg(private.work_json(o) order by o.created_at desc) from public.works o where o.id in (
      select x.id from public.works x where x.owner_id = w.owner_id and x.id <> work and not x.hidden order by x.created_at desc limit 4)), '[]'));
end $$;

create function public.profile_page(name text) returns jsonb language plpgsql stable set search_path = '' as $$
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
    'works', coalesce((select jsonb_agg(private.work_json(w) order by w.created_at desc) from public.works w where w.owner_id = them), '[]'),
    'collections', coalesce((select jsonb_agg(private.collection_json(c) order by c.created_at desc) from public.collections c where c.owner_id = them), '[]'));
end $$;

create function public.my_collections(work uuid default null) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.collection_json(c) || case when work is null then '{}' else jsonb_build_object('containsWork', exists (select 1 from public.collection_items i where i.collection_id = c.id and i.work_id = work)) end
    order by c.created_at desc), '[]') from public.collections c where c.owner_id = private.need_member() $$;

create function public.collection_page(collection uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare c public.collections;
begin
  select * into c from public.collections where id = collection;
  if c.id is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  return private.collection_json(c) || jsonb_build_object('works', coalesce((select jsonb_agg(private.work_json(x.w) order by x.place) from private.works_in(collection) x), '[]'));
end $$;

-- ---------- changes with rules ----------
create function public.username_available(name text) returns boolean language sql stable security definer set search_path = '' as
  $$ select name ~ '^[a-z0-9_]{3,20}$' and not exists (select 1 from public.profiles where username = name and id is distinct from auth.uid()) $$;

create function public.complete_onboarding(new_username text, new_display_name text, new_role text, new_bio text, new_city text, new_show_city boolean, new_disciplines text[], new_interests text[], adult boolean, accepted_terms text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('signed_out', 'Sign in to do that.'); end if;
  if adult is not true then perform private.fail('invalid', 'KALA is for people aged 18 and over.'); end if;
  if coalesce(accepted_terms, '') = '' then perform private.fail('invalid', 'Please accept the Terms and Community Guidelines.'); end if;
  begin
    update public.profiles set username = new_username, display_name = btrim(new_display_name), role = new_role, bio = new_bio, city = btrim(new_city), show_city = new_show_city,
      disciplines = new_disciplines, interests = new_interests, terms_accepted_at = now(), terms_version = accepted_terms, onboarded = true
    where id = auth.uid() and not onboarded;
  exception when unique_violation then perform private.fail('username_taken', 'That username was just taken. Choose another.');
  end;
  return private.person_json(auth.uid());
end $$;

create function public.reorder_collection(collection uuid, works uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.collections where id = collection and owner_id = auth.uid()) then perform private.fail('not_available', 'This content isn’t available.'); end if;
  -- Works the owner can't currently see, such as hidden ones, are allowed to be missing and go last.
  if cardinality(works) <> (select count(distinct x) from unnest(works) x) or exists (select 1 from unnest(works) x where not exists (select 1 from public.collection_items i where i.collection_id = collection and i.work_id = x))
    or exists (select 1 from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = collection and not w.hidden and not private.blocked_with(w.owner_id) and w.id <> all (works)) then
    perform private.fail('invalid', 'This collection changed. Reload it and try again.'); end if;
  update public.collection_items i set position = n.place from (
    select i2.work_id, row_number() over (order by array_position(works, i2.work_id) nulls last, i2.position) - 1 as place from public.collection_items i2 where i2.collection_id = collection) n
  where i.collection_id = collection and i.work_id = n.work_id;
end $$;

create function public.request_connection(person uuid, why text, message text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); c public.connections;
begin
  if person = me then perform private.fail('not_allowed', 'You can’t do that with your own profile.'); end if;
  if private.person_json(person) is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  delete from public.connections where status = 'pending' and created_at < now() - interval '30 days' and least(requester_id, recipient_id) = least(me, person) and greatest(requester_id, recipient_id) = greatest(me, person);
  select * into c from public.connections where status <> 'declined' and least(requester_id, recipient_id) = least(me, person) and greatest(requester_id, recipient_id) = greatest(me, person) for update;
  if c.status = 'accepted' then return; end if;
  if c.requester_id = me or (c.id is null and private.connection_state(person) = 'outgoing') then
    perform private.fail('already_requested', 'You’ve already sent a request. It’s waiting for an answer.'); end if;
  if c.id is not null then -- Both people asked, so they're connected.
    update public.connections set status = 'accepted', responded_at = now() where id = c.id;
    perform private.notify(person, 'connection_accepted');
    return;
  end if;
  -- The message doesn't reveal that the earlier request was declined.
  if exists (select 1 from public.connections where requester_id = me and recipient_id = person and status = 'declined' and responded_at > now() - interval '90 days') then
    perform private.fail('too_soon', 'You asked recently. You can send this person another request later.'); end if;
  if (select count(*) from public.connections where requester_id = me and created_at > now() - interval '1 day') >= 20 then
    perform private.fail('rate_limited', 'You’ve reached the limit for connection requests today. Try again later.'); end if;
  begin
    insert into public.connections (requester_id, recipient_id, reason, note) values (me, person, why, btrim(message));
  exception when unique_violation then perform private.fail('already_requested', 'One of you has just sent a request. Reload to see it.');
  end;
  perform private.notify(person, 'connection_request', null, coalesce(nullif(btrim(message), ''), why));
end $$;

create function public.respond_connection(request uuid, accept boolean) returns void language plpgsql security definer set search_path = '' as $$
declare sender uuid;
begin
  update public.connections set status = case when accept then 'accepted' else 'declined' end, responded_at = now()
    where id = request and recipient_id = auth.uid() and status = 'pending' and created_at > now() - interval '30 days' returning requester_id into sender;
  if sender is null then perform private.fail('not_available', 'This request has expired or was withdrawn.'); end if;
  if accept then perform private.notify(sender, 'connection_accepted'); end if;
end $$;

create function public.remove_connection(request uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.connections set withdrawn = true where id = request and requester_id = auth.uid() and status = 'declined';
  delete from public.connections where id = request and ((requester_id = auth.uid() and status <> 'declined') or (recipient_id = auth.uid() and status = 'accepted'));
end $$;

create function public.my_connections() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  return (with rows as (select case when c.status = 'accepted' then 'connected' when c.requester_id = me then 'outgoing' else 'incoming' end as kind, c.created_at,
      jsonb_build_object('id', c.id, 'person', private.person_json(case when c.requester_id = me then c.recipient_id else c.requester_id end), 'reason', c.reason, 'note', c.note, 'createdAt', c.created_at) as j
    from public.connections c where (c.requester_id = me and (c.status = 'accepted' or private.looks_pending(c)))
      or (c.recipient_id = me and (c.status = 'accepted' or (c.status = 'pending' and private.looks_pending(c)))))
    select jsonb_build_object('incoming', coalesce(jsonb_agg(j order by created_at desc) filter (where kind = 'incoming'), '[]'),
      'outgoing', coalesce(jsonb_agg(j order by created_at desc) filter (where kind = 'outgoing'), '[]'), 'connected', coalesce(jsonb_agg(j order by created_at desc) filter (where kind = 'connected'), '[]')) from rows);
end $$;

create function public.my_blocked() returns jsonb language sql stable security definer set search_path = '' as $$
  -- Blocked people are invisible everywhere else, so only what's needed to unblock them is shown.
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'displayName', p.display_name, 'avatarUrl', null, 'disciplines', '[]'::jsonb, 'interests', '[]'::jsonb) order by b.created_at desc), '[]')
  from public.blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = auth.uid() $$;

create function public.my_notifications() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'userId', n.user_id, 'kind', n.kind, 'actorId', n.actor_id, 'workId', n.work_id, 'text', n.body, 'createdAt', n.created_at, 'read', n.read_at is not null,
    'actor', private.person_json(n.actor_id), 'work', (select private.work_json(w) from public.works w where w.id = n.work_id)) order by n.created_at desc), '[]')
  from (select * from public.notifications order by created_at desc limit 150) n $$;
create function public.mark_notifications_read() returns void language sql security definer set search_path = '' as
  $$ update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null $$;

create function public.badges() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'notifications', (select count(distinct case when kind in ('follow', 'like', 'collect') then kind || coalesce(work_id::text, '') || (created_at at time zone 'UTC')::date else id::text end) from public.notifications where user_id = auth.uid() and read_at is null),
    'requests', (select count(*) from public.connections c where c.recipient_id = auth.uid() and c.status = 'pending' and private.looks_pending(c)),
    'reports', case when private.is_admin() then (select count(*) from public.reports where status = 'open') else 0 end) $$;

create function public.report(kind text, target uuid, why text, message text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); owner uuid;
begin
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then perform private.fail('rate_limited', 'You’ve reached the limit for reports today. Try again later.'); end if;
  owner := case kind when 'work' then (select owner_id from public.works where id = target and not hidden) when 'comment' then (select author_id from public.comments where id = target) when 'profile' then target end;
  if owner is null or private.person_json(owner) is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  if owner = me then perform private.fail('not_allowed', 'You can’t report yourself.'); end if;
  insert into public.reports (reporter_id, owner_id, target_type, target_id, reason, note) values (me, owner, kind, target, why, btrim(message));
end $$;

create function public.open_reports() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'targetType', r.target_type, 'targetId', r.target_id, 'reason', r.reason, 'note', r.note, 'createdAt', r.created_at,
      'reporter', private.person_json(r.reporter_id), 'owner', private.person_json(r.owner_id), 'work', (select private.work_json(w) from public.works w where w.id = r.target_id),
      'excerpt', coalesce((select w.title from public.works w where w.id = r.target_id), (select c.body from public.comments c where c.id = r.target_id), (select p.bio from public.profiles p where p.id = r.owner_id)))
    order by r.created_at), '[]') from public.reports r where r.status = 'open');
end $$;

create function public.resolve_report(report uuid, hide boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_admin(); r public.reports; w public.works; c public.comments; other uuid;
begin
  select * into r from public.reports where id = report and status = 'open' for update;
  if r.id is null then return; end if;
  if hide and r.target_type = 'profile' then perform private.fail('not_allowed', 'Suspending a profile isn’t built yet.'); end if;
  if hide then
    update public.works set hidden = true where id = r.target_id returning * into w;
    select * into c from public.comments where id = r.target_id;
    perform private.notify(r.owner_id, 'content_hidden', coalesce(w.id, c.work_id), case when w.id is not null then '“' || w.title || '” was hidden after a report. You can appeal to the grievance officer.'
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

create function public.set_featured(collection uuid, feature boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  update public.collections set featured = feature where id = collection and is_public;
  if not found then perform private.fail('not_allowed', 'Only public collections can be featured.'); end if;
end $$;

create function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('exportedAt', now(),
    'profile', (select to_jsonb(p) - 'avatar_path' || jsonb_build_object('email', u.email) from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'works', coalesce((select jsonb_agg(to_jsonb(w) - 'media_path' - 'thumb_path') from public.works w where w.owner_id = auth.uid()), '[]'),
    'collections', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('works', coalesce((select jsonb_agg(w.title order by i.position) from public.collection_items i join public.works w on w.id = i.work_id where i.collection_id = c.id), '[]'))) from public.collections c where c.owner_id = auth.uid()), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from public.comments c where c.author_id = auth.uid()), '[]')) $$;

-- Removes the sign-in itself; everything the person made goes with it. The app deletes their files first.
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('signed_out', 'Sign in to do that.'); end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- who may call what ----------
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.fail, private.is_admin, private.is_member, private.blocked_with, private.need_member, private.connection_state, private.connected_ids, private.city_of, private.person_json,
  private.work_json, private.works_in, private.collection_json, private.comment_json, private.artist_json to anon, authenticated;
grant execute on function private.first_two, private.collected, private.engaged_tags, private.own_tags, private.artist_match, private.feed_weights to authenticated;
grant execute on function public.me, public.featured, public.work_page, public.profile_page, public.collection_page, public.badges to anon, authenticated;
grant execute on function public.discover_artists, public.discover_works, public.discover_collections, public.home_sections, public.cities, public.my_collections, public.username_available, public.complete_onboarding,
  public.reorder_collection, public.request_connection, public.respond_connection, public.remove_connection, public.my_connections, public.my_blocked, public.my_notifications, public.mark_notifications_read,
  public.report, public.open_reports, public.resolve_report, public.set_featured, public.export_my_data, public.delete_my_account to authenticated;
