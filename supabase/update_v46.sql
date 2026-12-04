-- Update 46: "Remind me about this" on messages.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v45.sql.
create table if not exists message_reminders (
  user_id uuid not null references profiles(id) on delete cascade,
  message_id uuid not null references messages(id) on delete cascade,
  remind_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
create index if not exists message_reminders_due on message_reminders (user_id, remind_at);
alter table message_reminders enable row level security;
drop policy if exists "own reminders" on message_reminders;
create policy "own reminders" on message_reminders for select to authenticated using (user_id = auth.uid());

create or replace function set_reminder(mid uuid, at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare m record; ok boolean := false;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform hit('reminder', 60, interval '1 hour');
  if at < now() + interval '30 seconds' or at > now() + interval '30 days' then raise exception 'Pick a time between a minute and 30 days from now'; end if;
  select id, channel_id, dm_id into m from messages where id = mid;
  if m.id is null then raise exception 'That message does not exist any more'; end if;
  if m.channel_id is not null then
    ok := exists (select 1 from channels c where c.id = m.channel_id and is_group_member(c.group_id));
  else
    ok := exists (select 1 from dms d where d.id = m.dm_id and auth.uid() in (d.user_a, d.user_b));
  end if;
  if not ok then raise exception 'You cannot see that message'; end if;
  if (select count(*) from message_reminders where user_id = auth.uid()) >= 50
     and not exists (select 1 from message_reminders where user_id = auth.uid() and message_id = mid) then
    raise exception 'You can have up to 50 reminders at once';
  end if;
  insert into message_reminders(user_id, message_id, remind_at) values (auth.uid(), mid, at)
    on conflict (user_id, message_id) do update set remind_at = excluded.remind_at;
end $$;

create or replace function cancel_reminder(mid uuid) returns void
language sql security definer set search_path = public as $$
  delete from message_reminders where user_id = auth.uid() and message_id = mid;
$$;

-- Returns the reminders that are due and removes them. The text is only included for group messages:
-- direct messages may be end-to-end encrypted, so for those only the chat is returned.
create or replace function take_due_reminders() returns table (
  message_id uuid, channel_id uuid, channel_name text, group_id uuid, group_name text, dm_id uuid, author_id uuid, content text)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  return query
    with due as (
      delete from message_reminders r where r.user_id = auth.uid() and r.remind_at <= now() returning r.message_id
    )
    select m.id, m.channel_id, c.name, g.id, g.name, m.dm_id, m.author_id,
           case when m.channel_id is not null then left(m.content, 200) else null end
    from due join messages m on m.id = due.message_id
    left join channels c on c.id = m.channel_id
    left join groups g on g.id = c.group_id;
end $$;

create or replace function my_reminders() returns table (message_id uuid, remind_at timestamptz)
language sql stable security definer set search_path = public as $$
  select message_id, remind_at from message_reminders where user_id = auth.uid() order by remind_at;
$$;
grant execute on function set_reminder(uuid, timestamptz), cancel_reminder(uuid), take_due_reminders(), my_reminders() to authenticated;
