-- One loop between artist and viewer. A feeling is enough to open the artist's meaning, and the artist sees who felt what.

create function private.made_by_me(work uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.works where id = work and owner_id = auth.uid()) or private.makes(work) $$;

-- Said what they saw, or chose a feeling. A plain like isn't an answer.
create or replace function private.answered(work uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.comments where work_id = work and author_id = auth.uid() and is_view)
    or exists (select 1 from public.likes where work_id = work and user_id = auth.uid() and feeling is not null) $$;

-- ---------- who felt what is between them and the artist ----------
revoke select on public.likes from anon, authenticated;
grant select (user_id, work_id, created_at) on public.likes to anon, authenticated;

create function private.my_feeling(work uuid) returns text language sql stable security definer set search_path = '' as
  $$ select feeling from public.likes where work_id = work and user_id = auth.uid() $$;
create function private.feelings_of(work uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('feeling', f.feeling, 'count', f.n) order by f.n desc, f.feeling), '[]') from (
    select l.feeling, count(*) as n from public.likes l join public.works w on w.id = l.work_id
    where l.work_id = work and l.feeling is not null and private.can_see(w) and not private.blocked_with(l.user_id) group by 1) f $$;
create function private.feeling_of(work uuid, person uuid) returns text language sql stable security definer set search_path = '' as
  $$ select feeling from public.likes where work_id = work and user_id = person and private.made_by_me(work) $$;
-- People who chose a feeling and wrote nothing.
create function private.felt_by(work uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('person', private.person_json(l.user_id), 'feeling', l.feeling, 'at', l.created_at) order by l.created_at desc), '[]')
  from public.likes l where l.work_id = work and l.feeling is not null and private.made_by_me(work) and l.user_id <> auth.uid() and not private.blocked_with(l.user_id)
    and not exists (select 1 from public.comments c where c.work_id = work and c.author_id = l.user_id and c.is_view) $$;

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
    'feeling', private.my_feeling(w.id),
    'collected', exists (select 1 from public.collection_items i join public.collections c on c.id = i.collection_id where i.work_id = w.id and (i.added_by = auth.uid() or (c.owner_id = auth.uid() and c.theatre_id is null))),
    'reason', reason) $$;

create or replace function public.work_page(work uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare w public.works;
begin
  select * into w from public.works where id = work;
  if w.id is null then perform private.fail('not_available', 'This content isn’t available.'); end if;
  return private.work_json(w) || jsonb_build_object(
    'mediaUrl', 'works:' || w.media_path, 'body', w.body,
    'feelings', private.feelings_of(work),
    'felt', private.felt_by(work),
    'meaning', private.meaning_of(work),
    'myView', (select private.thread_json(c) from public.comments c where c.work_id = work and c.is_view and c.author_id = auth.uid()),
    -- What others saw waits too, so that everyone looks with their own eyes first. Only the artist learns who felt what.
    'views', coalesce((select jsonb_agg(private.thread_json(c) || jsonb_build_object('feeling', private.feeling_of(work, c.author_id)) order by c.created_at desc) from public.comments c
      where c.work_id = work and c.is_view and c.author_id is distinct from auth.uid() and (private.made_by_me(work) or private.answered(work))), '[]'),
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

revoke execute on function private.made_by_me, private.my_feeling, private.feelings_of, private.feeling_of, private.felt_by from public;
grant execute on function private.made_by_me, private.my_feeling, private.feelings_of, private.feeling_of, private.felt_by to anon, authenticated;
