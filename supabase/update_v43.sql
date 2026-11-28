-- Update 43: group events with RSVPs.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v42.sql.
create table if not exists group_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  details text not null default '' check (char_length(details) <= 500),
  starts_at timestamptz not null,
  channel_id uuid references channels(id) on delete set null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists group_events_group on group_events (group_id, starts_at);
create table if not exists event_rsvps (
  event_id uuid not null references group_events(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  status text not null check (status in ('going', 'maybe')),
  primary key (event_id, user_id)
);
alter table group_events enable row level security;
alter table event_rsvps enable row level security;
drop policy if exists "events read" on group_events;
create policy "events read" on group_events for select to authenticated using (is_group_member(group_id));
drop policy if exists "rsvps read" on event_rsvps;
create policy "rsvps read" on event_rsvps for select to authenticated
  using (exists (select 1 from group_events e where e.id = event_id and is_group_member(e.group_id)));

create or replace function create_event(gid uuid, etitle text, edetails text, estart timestamptz, echannel uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  if not (is_group_founder(gid) or has_perm(gid, 'channels')) then raise exception 'You need the "Manage channels" power to make events'; end if;
  perform hit('event', 20, interval '1 hour');
  if estart < now() - interval '5 minutes' then raise exception 'An event has to start in the future'; end if;
  if estart > now() + interval '1 year' then raise exception 'Events can be at most a year ahead'; end if;
  if (select count(*) from group_events where group_id = gid and starts_at > now() - interval '3 hours') >= 50 then raise exception 'A group can have up to 50 upcoming events'; end if;
  if echannel is not null and not exists (select 1 from channels where id = echannel and group_id = gid) then raise exception 'That channel is not in this group'; end if;
  insert into group_events(group_id, title, details, starts_at, channel_id, created_by)
    values (gid, btrim(etitle), coalesce(btrim(edetails), ''), estart, echannel, auth.uid()) returning id into eid;
  insert into event_rsvps(event_id, user_id, status) values (eid, auth.uid(), 'going');
  perform audit_add(gid, 'event_new', null, btrim(etitle));
  return eid;
end $$;

create or replace function cancel_event(eid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e record;
begin
  select * into e from group_events where id = eid;
  if e.id is null then return; end if;
  if not (is_group_founder(e.group_id) or e.created_by = auth.uid() or has_perm(e.group_id, 'channels')) then raise exception 'Not allowed'; end if;
  delete from group_events where id = eid;
  perform audit_add(e.group_id, 'event_cancel', null, e.title);
end $$;

-- status: 'going', 'maybe', or null to take your RSVP back
create or replace function rsvp_event(eid uuid, st text) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_events where id = eid;
  if gid is null or not is_group_member(gid) then raise exception 'You are not in that group'; end if;
  if st is null then delete from event_rsvps where event_id = eid and user_id = auth.uid(); return; end if;
  if st not in ('going', 'maybe') then raise exception 'Unknown answer'; end if;
  insert into event_rsvps(event_id, user_id, status) values (eid, auth.uid(), st)
    on conflict (event_id, user_id) do update set status = excluded.status;
end $$;

-- Upcoming (and the last three hours of) events with counts and my answer, soonest first.
create or replace function group_events_list(gid uuid) returns table (
  id uuid, title text, details text, starts_at timestamptz, channel_id uuid, created_by uuid, going bigint, maybe bigint, mine text)
language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.details, e.starts_at, e.channel_id, e.created_by,
    (select count(*) from event_rsvps r where r.event_id = e.id and r.status = 'going'),
    (select count(*) from event_rsvps r where r.event_id = e.id and r.status = 'maybe'),
    (select r.status from event_rsvps r where r.event_id = e.id and r.user_id = auth.uid())
  from group_events e
  where e.group_id = gid and is_group_member(gid) and e.starts_at > now() - interval '3 hours'
  order by e.starts_at limit 60;
$$;
grant execute on function create_event(uuid, text, text, timestamptz, uuid), cancel_event(uuid), rsvp_event(uuid, text), group_events_list(uuid) to authenticated;
