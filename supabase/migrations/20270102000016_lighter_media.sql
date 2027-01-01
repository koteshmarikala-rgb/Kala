-- How a work was made, pages in Discover, and the title and picture a shared link shows.

-- ---------- AI, said plainly ----------
-- Empty for work shared before this was asked, or from an older phone app.
alter table public.works add column ai text check (ai in ('none', 'helped', 'made'));
grant insert (ai), update (ai) on public.works to authenticated;
do $$
declare f text := pg_get_functiondef('private.work_json(public.works, text)'::regprocedure); g text := replace(f, '''noAiTraining'', w.no_ai_training,', '''noAiTraining'', w.no_ai_training, ''ai'', w.ai,');
begin
  if g = f then raise exception 'work_json has changed'; end if;
  execute g;
end $$;

-- ---------- Discover, a page at a time ----------
-- `skip` leaves out what was already shown. Only the newest 2,000 works that match are weighed, so the work stays the same size as KALA grows.
do $$
declare f regprocedure; was text; now_ text;
begin
  foreach f in array array['public.discover_artists(text, text, text, integer)', 'public.discover_works(text, text, text, integer, text)', 'public.discover_collections(text, text, text, integer)']::regprocedure[] loop
    was := pg_get_functiondef(f);
    now_ := regexp_replace(was, '\)\s+RETURNS jsonb', ', skip integer DEFAULT 0) RETURNS jsonb');
    now_ := replace(now_, 'limit least(most, 200))', 'offset greatest(skip, 0) limit least(most, 200))');
    if f = 'public.discover_works(text, text, text, integer, text)'::regprocedure then
      now_ := replace(now_, 'term) > 0 end),', 'term) > 0 end order by w.created_at desc limit 2000),');
      if position('limit 2000' in now_) = 0 then raise exception 'discover_works has changed'; end if;
    end if;
    if position('offset greatest' in now_) = 0 or position('skip integer' in now_) = 0 then raise exception '% has changed', f; end if;
    execute format('drop function %s', f);
    execute now_;
  end loop;
end $$;

-- ---------- what a shared link shows ----------
-- Runs with the caller's own rights, so a signed-out reader such as WhatsApp gets nothing about work that isn't public.
create function public.link_preview(kind text, target uuid) returns jsonb language sql stable set search_path = '' as $$
  select case kind
    when 'work' then (select jsonb_build_object('title', w.title, 'by', p.display_name, 'about', left(coalesce(nullif(w.body, ''), w.description), 200), 'ai', w.ai, 'picture', w.thumb_path)
      from public.works w join public.profiles p on p.id = w.owner_id where w.id = target and not w.hidden and not w.members_only)
    when 'theatre' then (select jsonb_build_object('title', t.name, 'about', left(t.about, 200)) from public.theatres t where t.id = target and not t.hidden and t.visibility = 'public')
    when 'collection' then (select jsonb_build_object('title', c.title, 'by', p.display_name, 'about', left(c.description, 200)) from public.collections c join public.profiles p on p.id = c.owner_id where c.id = target and c.is_public)
    when 'challenge' then (select jsonb_build_object('title', c.title, 'about', left(c.brief, 200)) from public.challenges c where c.id = target and (c.theatre_id is null or exists (select 1 from public.theatres t where t.id = c.theatre_id and not t.hidden and t.visibility = 'public')))
  end $$;

revoke execute on function public.discover_artists, public.discover_works, public.discover_collections, public.link_preview from public, anon, authenticated;
grant execute on function public.discover_artists, public.discover_works, public.discover_collections to authenticated;
grant execute on function public.link_preview to anon, authenticated;
