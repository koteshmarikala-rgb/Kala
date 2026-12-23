-- KALA tables. Each later change is a new migration file: never edit this one after it has run.

create schema private; -- Not reachable through the API. Holds helpers and trigger functions.

create table public.disciplines (name text primary key, position int not null);
insert into public.disciplines (name, position) values
  ('Painting and drawing', 1), ('Photography', 2), ('Music', 3), ('Dance', 4), ('Sculpture', 5), ('Digital art', 6),
  ('Illustration', 7), ('Film and animation', 8), ('Literature and poetry', 9), ('Craft and design', 10);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  role text not null default 'artist' check (role in ('artist', 'enthusiast', 'learner', 'organisation')),
  bio text not null default '' check (char_length(bio) <= 300),
  city text not null default '' check (char_length(city) <= 60),
  show_city boolean not null default true,
  link text not null default '' check (link = '' or (link ~ '^https?://' and char_length(link) <= 200)),
  disciplines text[] not null default '{}' check (cardinality(disciplines) <= 10),
  interests text[] not null default '{}' check (cardinality(interests) <= 60),
  avatar_path text check (avatar_path like id::text || '/%'),
  is_founding boolean not null default false,
  onboarded boolean not null default false,
  terms_accepted_at timestamptz,
  terms_version text,
  muted_notifications text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (not onboarded or (username is not null and btrim(display_name) <> '' and cardinality(disciplines) >= 1 and cardinality(interests) >= 5 and terms_accepted_at is not null))
);

create table public.admins (user_id uuid primary key references public.profiles on delete cascade);

create table public.works (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  discipline text not null references public.disciplines,
  tags text[] not null default '{}' check (cardinality(tags) <= 10 and char_length(array_to_string(tags, '')) <= 300),
  media_kind text not null check (media_kind in ('image', 'audio', 'video')),
  width int not null check (width between 1 and 20000),
  height int not null check (height between 1 and 20000),
  no_ai_training boolean not null default true,
  ownership_confirmed boolean not null check (ownership_confirmed),
  hidden boolean not null default false,
  media_path text not null unique check (media_path like owner_id::text || '/%'),
  thumb_path text unique check (thumb_path like owner_id::text || '/%'),
  created_at timestamptz not null default now()
);
create index on public.works (owner_id, created_at desc);
create index on public.works (created_at desc);
create index on public.works using gin (tags);

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  is_public boolean not null default true,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  check (is_public or not featured)
);
create index on public.collections (owner_id, created_at desc);

create table public.collection_items (
  collection_id uuid not null references public.collections on delete cascade,
  work_id uuid not null references public.works on delete cascade,
  position int not null default 0,
  created_at timestamptz not null default now(),
  primary key (collection_id, work_id)
);
create index on public.collection_items (work_id);

create table public.likes (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  work_id uuid not null references public.works on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, work_id)
);
create index on public.likes (work_id);

create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles on delete cascade,
  followed_id uuid not null references public.profiles on delete cascade check (followed_id <> follower_id),
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id)
);
create index on public.follows (followed_id);

create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked_id uuid not null references public.profiles on delete cascade check (blocked_id <> blocker_id),
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
create index on public.blocks (blocked_id);

create table public.not_interested (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  person_id uuid not null references public.profiles on delete cascade check (person_id <> user_id),
  created_at timestamptz not null default now(),
  primary key (user_id, person_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  parent_id uuid references public.comments on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.comments (work_id, created_at);
create index on public.comments (author_id, created_at desc);
create index on public.comments (parent_id);

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles on delete cascade,
  recipient_id uuid not null references public.profiles on delete cascade check (recipient_id <> requester_id),
  reason text not null check (reason in ('I like your work', 'I want to collaborate', 'I would like feedback', 'I want to learn from you', 'I’m interested in your creative community')),
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  withdrawn boolean not null default false -- The sender withdrew a request that had, unknown to them, been declined.
);
-- One live request or connection per pair, whoever asked.
create unique index connections_one_per_pair on public.connections (least(requester_id, recipient_id), greatest(requester_id, recipient_id)) where status <> 'declined';
create index on public.connections (requester_id, created_at desc);
create index on public.connections (recipient_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('follow', 'like', 'comment', 'collect', 'connection_request', 'connection_accepted', 'report_outcome', 'content_hidden')),
  actor_id uuid references public.profiles on delete cascade,
  work_id uuid references public.works on delete cascade,
  body text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.notifications (user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles on delete cascade,
  owner_id uuid not null references public.profiles on delete cascade,
  target_type text not null check (target_type in ('work', 'comment', 'profile')),
  target_id uuid not null,
  reason text not null check (reason in ('child_safety', 'sexual', 'harassment', 'stolen', 'ai_undisclosed', 'spam', 'other')),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now()
);
create index on public.reports (status, created_at);

-- Who decided what, and when. Kept even if the people involved leave.
create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid,
  report_id uuid,
  target_type text not null,
  target_id uuid not null,
  action text not null check (action in ('hide', 'dismiss')),
  reason text not null,
  created_at timestamptz not null default now()
);

-- Matching weights, so they can be tuned without releasing the apps (SOP section 13).
create table public.ranking_weights (name text primary key, weights jsonb not null);
insert into public.ranking_weights values
  ('artist', '{"interests":30,"collections":30,"styles":15,"engagement":15,"location":10,"foundingBonus":5}'),
  ('feed', '{"interests":25,"collections":25,"relationship":20,"engagement":15,"freshness":10,"location":5}');
