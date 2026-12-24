-- The artist's and the viewer's journeys: feelings, "What did you see in this?", the artist's own meaning, and whether they'd like feedback.

-- ---------- feelings: a like with a word ----------
alter table public.likes add column feeling text check (feeling in ('moved', 'smile', 'calm', 'think', 'create')); -- Null for a plain like. Set through set_feeling().

create or replace function private.on_like() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin perform private.notify((select owner_id from public.works where id = new.work_id), 'like', new.work_id, new.feeling); return null; end $$;

create function public.set_feeling(work uuid, how text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  if how is null then delete from public.likes where user_id = me and work_id = work; return; end if;
  if not exists (select 1 from public.works w where w.id = work and private.can_see(w)) then perform private.fail('not_available', 'This content isn’t available.'); end if;
  insert into public.likes (user_id, work_id, feeling) values (me, work, how) on conflict (user_id, work_id) do update set feeling = excluded.feeling;
  -- The artist is told once, with the feeling as it is now.
  update public.notifications set body = how where actor_id = me and work_id = work and kind = 'like';
end $$;

-- ---------- what a viewer saw: a comment that answers one question, once ----------
alter table public.comments add column is_view boolean not null default false;
create unique index comments_one_view on public.comments (work_id, author_id) where is_view;
grant insert (is_view) on public.comments to authenticated;

create or replace function private.before_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare parent public.comments;
begin
  if (select count(*) from public.comments where author_id = new.author_id and created_at > now() - interval '1 hour') >= 60 then
    perform private.fail('rate_limited', 'You’ve reached the limit for comments this hour. Try again later.'); end if;
  if new.is_view then
    if new.parent_id is not null then perform private.fail('invalid', 'Please check what you entered.'); end if;
    if exists (select 1 from public.works where id = new.work_id and owner_id = new.author_id) then perform private.fail('not_allowed', 'This is your own work. Add what it means to you instead.'); end if;
    if exists (select 1 from public.comments where work_id = new.work_id and author_id = new.author_id and is_view) then perform private.fail('invalid', 'You’ve already said what you see in this.'); end if;
  end if;
  if new.parent_id is not null then
    select * into parent from public.comments where id = new.parent_id and work_id = new.work_id;
    if parent.id is null or private.blocked_with(parent.author_id) then perform private.fail('not_available', 'This content isn’t available.'); end if;
    if parent.parent_id is not null then perform private.fail('invalid', 'You can only reply to a top-level comment.'); end if;
  end if;
  return new;
end $$;

-- ---------- the artist's side ----------
alter table public.works add column wants_feedback boolean not null default false;
grant insert (wants_feedback), update (wants_feedback) on public.works to authenticated;

-- Kept apart from works, which clients can read, because it stays closed until someone has said what they saw.
create table public.meanings (
  work_id uuid primary key references public.works on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000)
);
alter table public.meanings enable row level security; -- No policies and no rights: only the functions below reach it.
revoke all on public.meanings from anon, authenticated;

create function public.set_meaning(work uuid, words text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.works where id = work and owner_id = private.need_member()) then perform private.fail('not_allowed', 'Only the artist can change this work.'); end if;
  if btrim(coalesce(words, '')) = '' then delete from public.meanings where work_id = work; return; end if;
  insert into public.meanings (work_id, body) values (work, btrim(words)) on conflict (work_id) do update set body = excluded.body;
end $$;

create function private.has_meaning(work uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.meanings where work_id = work) $$;
-- The artist has it open, and so does anyone who has said what they saw.
create function private.answered(work uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.comments where work_id = work and author_id = auth.uid() and is_view) $$;
create function private.meaning_of(work uuid) returns text language sql stable security definer set search_path = '' as
  $$ select m.body from public.meanings m join public.works w on w.id = m.work_id where m.work_id = work and private.can_see(w) and (w.owner_id = auth.uid() or private.answered(work)) $$;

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
    'owner', private.person_json(w.owner_id), 'thumbUrl', 'works:' || w.thumb_path,
    'likeCount', (select count(*) from public.likes l where l.work_id = w.id),
    'liked', exists (select 1 from public.likes l where l.work_id = w.id and l.user_id = auth.uid()),
    'feeling', (select l.feeling from public.likes l where l.work_id = w.id and l.user_id = auth.uid()),
    'collected', exists (select 1 from public.collection_items i join public.collections c on c.id = i.collection_id where i.work_id = w.id and c.owner_id = auth.uid()),
    'reason', reason) $$;

create function private.thread_json(c public.comments) returns jsonb language sql stable set search_path = '' as $$
  select private.comment_json(c) || jsonb_build_object('replies', coalesce((select jsonb_agg(private.comment_json(r) || '{"replies": []}' order by r.created_at) from public.comments r where r.parent_id = c.id), '[]')) $$;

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
      where c.work_id = work and c.is_view and c.author_id is distinct from auth.uid() and (w.owner_id = auth.uid() or private.answered(work))), '[]'),
    'viewCount', (select count(*) from public.comments c where c.work_id = work and c.is_view),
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

create or replace function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.export_before_votes() || jsonb_build_object(
    'votes', coalesce((select jsonb_agg(jsonb_build_object('challenge', c.title, 'work', w.title, 'votedAt', v.created_at) order by v.created_at)
      from public.votes v join public.challenges c on c.id = v.challenge_id join public.works w on w.id = v.work_id where v.voter_id = auth.uid()), '[]'),
    'spotlight', coalesce((select jsonb_agg(w.title order by s.created_at) from public.spotlight s join public.works w on w.id = s.work_id where s.user_id = auth.uid()), '[]'),
    'feelings', coalesce((select jsonb_agg(jsonb_build_object('work', w.title, 'feeling', l.feeling, 'at', l.created_at) order by l.created_at) from public.likes l join public.works w on w.id = l.work_id where l.user_id = auth.uid()), '[]'),
    'meanings', coalesce((select jsonb_agg(jsonb_build_object('work', w.title, 'meaning', m.body)) from public.meanings m join public.works w on w.id = m.work_id where w.owner_id = auth.uid()), '[]')) $$;

revoke execute on function public.set_feeling, public.set_meaning, private.has_meaning, private.answered, private.meaning_of, private.thread_json from public, anon, authenticated;
grant execute on function private.has_meaning, private.answered, private.meaning_of, private.thread_json to anon, authenticated;
grant execute on function public.set_feeling, public.set_meaning to authenticated;
