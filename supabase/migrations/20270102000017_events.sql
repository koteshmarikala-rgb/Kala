-- Events: something that happens at a time and a place, in a theatre or a club. Directors add them, and people say they're going.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  theatre_id uuid not null references public.theatres on delete cascade,
  created_by uuid references public.profiles on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  about text not null default '' check (char_length(about) <= 500),
  place text not null check (char_length(btrim(place)) between 1 and 80),
  starts_at timestamptz not null,
  called_off boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.events (theatre_id, starts_at);
create index on public.events (starts_at);
create table public.event_goers (
  event_id uuid not null references public.events on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index on public.event_goers (user_id);
-- Read and changed only through the functions below. Who is going is never shown to anyone, only how many:
-- a list of names would say where people will be, and when.
alter table public.events enable row level security;
alter table public.event_goers enable row level security;
revoke all on public.events, public.event_goers from anon, authenticated;
create trigger may_post before insert on public.events for each statement execute function private.may_post();

create function private.event_json(e public.events) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'about', e.about, 'place', e.place, 'startsAt', e.starts_at, 'calledOff', e.called_off,
    'theatre', (select jsonb_build_object('id', t.id, 'name', t.name) from public.theatres t where t.id = e.theatre_id),
    'membersOnly', (select t.visibility = 'members' from public.theatres t where t.id = e.theatre_id),
    'goingCount', (select count(*) from public.event_goers g where g.event_id = e.id and not private.suspended(g.user_id)),
    'going', exists (select 1 from public.event_goers g where g.event_id = e.id and g.user_id = auth.uid()),
    'canManage', private.directs(e.theatre_id)) $$;

-- What's coming up, soonest first: in one theatre and its clubs, or everywhere the caller can look.
-- One that has started stays for three hours. One that's called off is only shown to those who were going, and its directors.
create function public.events(theatre uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.event_json(x) order by x.starts_at, x.id), '[]') from (
    select e.* from public.events e join public.theatres t on t.id = e.theatre_id
    where (events.theatre is null or t.id = events.theatre or t.part_of = events.theatre) and e.starts_at > now() - interval '3 hours' and private.can_watch(t.id)
      and (not e.called_off or private.directs(t.id) or exists (select 1 from public.event_goers g where g.event_id = e.id and g.user_id = auth.uid()))
    order by e.starts_at, e.id limit 60) x $$;

create function public.save_event(theatre uuid, new_title text, new_about text, new_place text, new_starts_at timestamptz, event uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member(); made uuid;
begin
  if not private.directs(theatre) or not exists (select 1 from public.theatres where id = theatre) then perform private.fail('not_allowed', 'Only a director can do that.'); end if;
  if new_starts_at is null or new_starts_at < now() or new_starts_at > now() + interval '1 year' then perform private.fail('invalid', 'Choose a time in the next year.'); end if;
  if char_length(btrim(coalesce(new_title, ''))) not between 1 and 80 or char_length(btrim(coalesce(new_place, ''))) not between 1 and 80 or char_length(coalesce(new_about, '')) > 500 then
    perform private.fail('invalid', 'Please check what you entered.'); end if;
  if event is not null then
    update public.events set title = btrim(new_title), about = btrim(coalesce(new_about, '')), place = btrim(new_place), starts_at = new_starts_at where id = event and theatre_id = theatre;
    if not found then perform private.fail('not_available', 'This event isn’t available.'); end if;
    return event;
  end if;
  perform 1 from public.theatres where id = theatre for update; -- One at a time, so that the limit holds.
  if (select count(*) from public.events e where e.theatre_id = theatre and e.starts_at > now()) >= 30 then perform private.fail('not_allowed', 'A theatre can have 30 events coming up at most.'); end if;
  insert into public.events (theatre_id, created_by, title, about, place, starts_at) values (theatre, me, btrim(new_title), btrim(coalesce(new_about, '')), btrim(new_place), new_starts_at) returning id into made;
  return made;
end $$;

create function public.call_off_event(event uuid, off boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_member();
  if not exists (select 1 from public.events e where e.id = event and private.directs(e.theatre_id)) then perform private.fail('not_allowed', 'Only a director can do that.'); end if;
  update public.events set called_off = off where id = event;
end $$;

create function public.set_going(event uuid, on_ boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_member();
begin
  if not on_ then delete from public.event_goers where event_id = event and user_id = me; return; end if;
  if not exists (select 1 from public.events e where e.id = event and not e.called_off and e.starts_at > now() - interval '3 hours' and private.can_watch(e.theatre_id)) then
    perform private.fail('not_available', 'This event isn’t available.'); end if;
  insert into public.event_goers (event_id, user_id) values (event, me) on conflict do nothing;
end $$;

alter function public.export_my_data() rename to export_before_events;
alter function public.export_before_events() set schema private;
create function public.export_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.export_before_events() || jsonb_build_object(
    'eventsAdded', coalesce((select jsonb_agg(jsonb_build_object('title', e.title, 'about', e.about, 'place', e.place, 'startsAt', e.starts_at) order by e.starts_at) from public.events e where e.created_by = auth.uid()), '[]'),
    'eventsGoing', coalesce((select jsonb_agg(jsonb_build_object('title', e.title, 'startsAt', e.starts_at, 'at', g.created_at) order by e.starts_at) from public.event_goers g join public.events e on e.id = g.event_id where g.user_id = auth.uid()), '[]')) $$;

revoke execute on function private.event_json, private.export_before_events, public.events, public.save_event, public.call_off_event, public.set_going, public.export_my_data from public, anon, authenticated;
grant execute on function public.events to anon, authenticated;
grant execute on function public.save_event, public.call_off_event, public.set_going, public.export_my_data to authenticated;
