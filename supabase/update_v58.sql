-- v58: scheduled messages. Write now, send later, in a channel or a DM.
create table if not exists scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references profiles(id) on delete cascade,
  channel_id uuid references channels(id) on delete cascade,
  dm_id uuid references dms(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  send_at timestamptz not null,
  created_at timestamptz not null default now(),
  error text,
  check ((channel_id is null) <> (dm_id is null))
);
create index if not exists scheduled_due on scheduled_messages (send_at) where error is null;
create index if not exists scheduled_author on scheduled_messages (author_id, send_at);
alter table scheduled_messages enable row level security;
drop policy if exists "scheduled read own" on scheduled_messages;
create policy "scheduled read own" on scheduled_messages for select to authenticated using (author_id = auth.uid());

create or replace function schedule_message(channel uuid, dm uuid, body text, at timestamptz) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform hit('schedule', 30, interval '1 hour');
  if (channel is null) = (dm is null) then raise exception 'Pick a channel or a chat'; end if;
  if body is null or btrim(body) = '' then raise exception 'Write a message first'; end if;
  if char_length(body) > 4000 then raise exception 'That message is too long'; end if;
  if at < now() + interval '20 seconds' then raise exception 'Pick a time in the future'; end if;
  if at > now() + interval '90 days' then raise exception 'You can schedule up to 90 days ahead'; end if;
  if channel is not null and not is_group_member(channel_group(channel)) then raise exception 'You are not in that group'; end if;
  if dm is not null and not is_dm_member(dm) then raise exception 'You are not in that chat'; end if;
  if (select count(*) from scheduled_messages where author_id = auth.uid()) >= 25 then raise exception 'You can keep up to 25 scheduled messages'; end if;
  insert into scheduled_messages(author_id, channel_id, dm_id, content, send_at) values (auth.uid(), channel, dm, btrim(body), at) returning id into sid;
  return sid;
end $$;

create or replace function update_scheduled(sid uuid, body text, at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if body is null or btrim(body) = '' or char_length(body) > 4000 then raise exception 'Write a message (up to 4000 characters)'; end if;
  if at < now() + interval '20 seconds' or at > now() + interval '90 days' then raise exception 'Pick a time between now and 90 days ahead'; end if;
  update scheduled_messages set content = btrim(body), send_at = at, error = null where id = sid and author_id = auth.uid();
  if not found then raise exception 'That scheduled message is gone'; end if;
end $$;

create or replace function cancel_scheduled(sid uuid) returns void
language sql security definer set search_path = public as $$
  delete from scheduled_messages where id = sid and author_id = auth.uid();
$$;

-- Sends everything that is due. Anyone can call it (it only ever sends what its owner scheduled); the server also calls it every minute when pg_cron is on.
create or replace function deliver_due_scheduled() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0; old_claims text := current_setting('request.jwt.claims', true);
begin
  for r in select * from scheduled_messages where send_at <= now() and error is null order by send_at limit 200 for update skip locked loop
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', r.author_id, 'role', 'authenticated')::text, true);
      if exists (select 1 from profiles where id = r.author_id and banned_at is not null) then raise exception 'Your account cannot post'; end if;
      if r.channel_id is not null then
        if not is_group_member(channel_group(r.channel_id)) then raise exception 'You are no longer in that group'; end if;
        insert into messages(channel_id, author_id, content) values (r.channel_id, r.author_id, r.content);
      else
        if not is_dm_member(r.dm_id) then raise exception 'You are no longer in that chat'; end if;
        insert into messages(dm_id, author_id, content) values (r.dm_id, r.author_id, r.content);
      end if;
      delete from scheduled_messages where id = r.id;
      n := n + 1;
    exception when others then
      update scheduled_messages set error = left(sqlerrm, 160) where id = r.id;
    end;
  end loop;
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  return n;
end $$;
grant execute on function schedule_message(uuid, uuid, text, timestamptz), update_scheduled(uuid, text, timestamptz), cancel_scheduled(uuid), deliver_due_scheduled() to authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule('nook-scheduled') where exists (select 1 from cron.job where jobname = 'nook-scheduled');
  perform cron.schedule('nook-scheduled', '* * * * *', 'select public.deliver_due_scheduled()');
exception when others then
  raise notice 'pg_cron is not enabled: scheduled messages are sent when people have Nook open. Enable it under Database > Extensions for exact timing.';
end $$;
