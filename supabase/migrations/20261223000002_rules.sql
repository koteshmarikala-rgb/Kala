-- Who can see and change what. These rules hold for every client, whatever the app does.

-- ---------- helpers ----------
create function private.fail(code text, message text) returns void language plpgsql as $$
begin raise exception using message = message, hint = 'kala:' || code, errcode = 'P0001'; end $$;

create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
create function private.is_member() returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.profiles where id = auth.uid() and onboarded) $$;
-- True when either person has blocked the other.
create function private.blocked_with(person uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select auth.uid() is not null and exists (select 1 from public.blocks where (blocker_id = auth.uid() and blocked_id = person) or (blocker_id = person and blocked_id = auth.uid())) $$;
create function private.need_member() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then perform private.fail('signed_out', 'Sign in to do that.'); end if;
  return auth.uid();
end $$;
create function private.need_admin() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('not_allowed', 'Only KALA moderators can do that.'); end if;
  return auth.uid();
end $$;

-- ---------- row-level security ----------
alter table public.disciplines enable row level security;
alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.works enable row level security;
alter table public.collections enable row level security;
alter table public.collection_items enable row level security;
alter table public.likes enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.not_interested enable row level security;
alter table public.comments enable row level security;
alter table public.connections enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.ranking_weights enable row level security;
-- admins, connections, reports, moderation_actions and ranking_weights have no policies on purpose:
-- they are only reached through functions. A sender must not be able to see that they were declined.

create policy "anyone reads" on public.disciplines for select using (true);

create policy "members are visible unless blocked" on public.profiles for select
  using (id = (select auth.uid()) or (onboarded and not private.blocked_with(id)));
create policy "edit own profile" on public.profiles for update using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "visible works" on public.works for select
  using (owner_id = (select auth.uid()) or (select private.is_admin()) or (not hidden and not private.blocked_with(owner_id)));
create policy "share own work" on public.works for insert with check (owner_id = (select auth.uid()) and (select private.is_member()));
create policy "edit own work" on public.works for update using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own work" on public.works for delete using (owner_id = (select auth.uid()));

create policy "visible collections" on public.collections for select
  using (owner_id = (select auth.uid()) or (is_public and not private.blocked_with(owner_id)));
create policy "create own collection" on public.collections for insert with check (owner_id = (select auth.uid()) and (select private.is_member()));
create policy "edit own collection" on public.collections for update using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own collection" on public.collections for delete using (owner_id = (select auth.uid()));

create policy "items of visible collections" on public.collection_items for select
  using (exists (select 1 from public.collections c where c.id = collection_id));
create policy "add visible works to own collection" on public.collection_items for insert
  with check (exists (select 1 from public.collections c where c.id = collection_id and c.owner_id = (select auth.uid())) and exists (select 1 from public.works w where w.id = work_id));
create policy "remove from own collection" on public.collection_items for delete
  using (exists (select 1 from public.collections c where c.id = collection_id and c.owner_id = (select auth.uid())));

create policy "visible likes" on public.likes for select using (not private.blocked_with(user_id));
create policy "like visible works" on public.likes for insert
  with check (user_id = (select auth.uid()) and (select private.is_member()) and exists (select 1 from public.works w where w.id = work_id));
create policy "unlike" on public.likes for delete using (user_id = (select auth.uid()));

create policy "visible follows" on public.follows for select using (not private.blocked_with(follower_id) and not private.blocked_with(followed_id));
create policy "follow visible people" on public.follows for insert
  with check (follower_id = (select auth.uid()) and (select private.is_member()) and exists (select 1 from public.profiles p where p.id = followed_id));
create policy "unfollow" on public.follows for delete using (follower_id = (select auth.uid()));

create policy "own blocks" on public.blocks for select using (blocker_id = (select auth.uid()));
create policy "block" on public.blocks for insert with check (blocker_id = (select auth.uid()) and (select private.is_member()));
create policy "unblock" on public.blocks for delete using (blocker_id = (select auth.uid()));

create policy "own list" on public.not_interested for select using (user_id = (select auth.uid()));
create policy "add to own list" on public.not_interested for insert with check (user_id = (select auth.uid()) and (select private.is_member()));

create policy "comments on visible works" on public.comments for select
  using (not private.blocked_with(author_id) and exists (select 1 from public.works w where w.id = work_id));
create policy "comment on visible works" on public.comments for insert
  with check (author_id = (select auth.uid()) and (select private.is_member()) and exists (select 1 from public.works w where w.id = work_id));
create policy "delete own comments, or comments on own work" on public.comments for delete
  using (author_id = (select auth.uid()) or exists (select 1 from public.works w where w.id = work_id and w.owner_id = (select auth.uid())));

create policy "own notifications" on public.notifications for select using (user_id = (select auth.uid()));

-- ---------- column rights: what clients may write, and what they may read of others ----------
revoke all on all tables in schema public from anon, authenticated;
grant select on public.disciplines, public.works, public.collections, public.collection_items, public.likes, public.follows, public.comments to anon, authenticated;
-- City, consent and notification settings are left out: private.person_json() decides who sees those.
grant select (id, username, display_name, role, bio, link, disciplines, interests, avatar_path, is_founding, onboarded, created_at) on public.profiles to anon, authenticated;
grant select on public.blocks, public.not_interested, public.notifications to authenticated;
grant update (display_name, bio, city, show_city, link, disciplines, interests, avatar_path, muted_notifications) on public.profiles to authenticated;
grant insert (id, title, description, discipline, tags, media_kind, width, height, no_ai_training, ownership_confirmed, media_path, thumb_path) on public.works to authenticated;
grant update (title, description, discipline, tags, no_ai_training) on public.works to authenticated;
grant insert (id, title, description, is_public), update (title, description, is_public) on public.collections to authenticated;
grant insert (collection_id, work_id) on public.collection_items to authenticated;
grant insert (work_id) on public.likes to authenticated;
grant insert (followed_id) on public.follows to authenticated;
grant insert (blocked_id) on public.blocks to authenticated;
grant insert (person_id) on public.not_interested to authenticated;
grant insert (work_id, parent_id, body) on public.comments to authenticated;
grant delete on public.works, public.collections, public.collection_items, public.likes, public.follows, public.blocks, public.comments to authenticated;

-- ---------- things that happen by themselves ----------
create function private.on_sign_up() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin insert into public.profiles (id) values (new.id); return new; end $$;
create trigger kala_sign_up after insert on auth.users for each row execute function private.on_sign_up();

create function private.notify(person uuid, what text, work uuid default null, message text default null, from_kala boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := case when from_kala then null else auth.uid() end;
begin
  if person = actor or exists (select 1 from public.profiles where id = person and what = any (muted_notifications)) then return; end if;
  if what in ('follow', 'like', 'collect') and exists (select 1 from public.notifications n
    where n.user_id = person and n.kind = what and n.actor_id = actor and n.work_id is not distinct from work) then return; end if;
  insert into public.notifications (user_id, kind, actor_id, work_id, body) values (person, what, actor, work, message);
end $$;

create function private.on_work() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.works where owner_id = new.owner_id and created_at > now() - interval '1 day') >= 30 then
    perform private.fail('rate_limited', 'You’ve reached the limit for uploads today. Try again later.'); end if;
  return new;
end $$;
create trigger limits before insert on public.works for each row execute function private.on_work();

create function private.on_like() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin perform private.notify((select owner_id from public.works where id = new.work_id), 'like', new.work_id); return null; end $$;
create trigger tell after insert on public.likes for each row execute function private.on_like();

create function private.on_follow() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin perform private.notify(new.followed_id, 'follow'); return null; end $$;
create trigger tell after insert on public.follows for each row execute function private.on_follow();

create function private.before_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare parent public.comments;
begin
  if (select count(*) from public.comments where author_id = new.author_id and created_at > now() - interval '1 hour') >= 60 then
    perform private.fail('rate_limited', 'You’ve reached the limit for comments this hour. Try again later.'); end if;
  if new.parent_id is not null then
    select * into parent from public.comments where id = new.parent_id and work_id = new.work_id;
    if parent.id is null or private.blocked_with(parent.author_id) then perform private.fail('not_available', 'This content isn’t available.'); end if;
    if parent.parent_id is not null then perform private.fail('invalid', 'You can only reply to a top-level comment.'); end if;
  end if;
  return new;
end $$;
create trigger limits before insert on public.comments for each row execute function private.before_comment();
create function private.on_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare person uuid;
begin
  for person in select owner_id from public.works where id = new.work_id union select author_id from public.comments where id = new.parent_id loop
    perform private.notify(person, 'comment', new.work_id, new.body);
  end loop;
  return null;
end $$;
create trigger tell after insert on public.comments for each row execute function private.on_comment();

create function private.before_item() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.position := (select coalesce(max(position), -1) + 1 from public.collection_items where collection_id = new.collection_id);
  return new;
end $$;
create trigger place_last before insert on public.collection_items for each row execute function private.before_item();
create function private.on_item() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- A private collection stays private: its owner's choice isn't announced.
  if (select is_public from public.collections where id = new.collection_id) then
    perform private.notify((select owner_id from public.works where id = new.work_id), 'collect', new.work_id); end if;
  return null;
end $$;
create trigger tell after insert on public.collection_items for each row execute function private.on_item();

create function private.before_collection_change() returns trigger language plpgsql set search_path = '' as
  $$ begin if not new.is_public then new.featured := false; end if; return new; end $$;
create trigger unfeature_private before update on public.collections for each row execute function private.before_collection_change();

create function private.before_block() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.admins where user_id = new.blocked_id) then perform private.fail('not_allowed', 'KALA team accounts can’t be blocked.'); end if;
  delete from public.follows where (follower_id, followed_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  delete from public.connections where (requester_id, recipient_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  delete from public.notifications where (user_id, actor_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  return new;
end $$;
create trigger end_contact before insert on public.blocks for each row execute function private.before_block();

create function private.after_work_gone() returns trigger language plpgsql security definer set search_path = '' as
  $$ begin delete from public.reports where target_id = old.id and status = 'open'; return null; end $$;
create trigger close_reports after delete on public.works for each row execute function private.after_work_gone();
create trigger close_reports after delete on public.comments for each row execute function private.after_work_gone();

-- ---------- files: private buckets, opened with links that expire ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('works', 'works', false, 52428800, array['image/jpeg','image/png','image/webp','image/gif','audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/x-m4a','audio/aac','video/mp4','video/webm','video/quicktime']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg']);
create policy "kala: add to own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('works', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_member()));
create policy "kala: delete from own folder" on storage.objects for delete to authenticated
  using (bucket_id in ('works', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "kala: open files of visible works and people" on storage.objects for select to anon, authenticated using (
  (bucket_id in ('works', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text)
  or (bucket_id = 'works' and (exists (select 1 from public.works w where w.media_path = name) or exists (select 1 from public.works w where w.thumb_path = name)))
  or (bucket_id = 'avatars' and exists (select 1 from public.profiles p where p.avatar_path = name)));
