-- Update 49: edit history for group messages, visible to people who moderate the group.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v48.sql.
-- Only group messages are recorded. Private chats never are (they may be end-to-end encrypted).
create table if not exists message_edits (
  id bigint generated always as identity primary key,
  message_id uuid not null references messages(id) on delete cascade,
  content text not null,
  edited_at timestamptz not null default now()
);
create index if not exists message_edits_message on message_edits (message_id, id);
alter table message_edits enable row level security; -- no policies: read only through message_history()

create or replace function record_edit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.channel_id is null or old.content is null or old.content = '' or new.content is not distinct from old.content then return new; end if;
  insert into message_edits(message_id, content) values (old.id, old.content);
  delete from message_edits where message_id = old.id and id not in (select id from message_edits where message_id = old.id order by id desc limit 10);
  return new;
end $$;
drop trigger if exists messages_record_edit on messages;
create trigger messages_record_edit after update of content on messages for each row execute function record_edit();

-- Earlier versions of a message, newest first. The founder and anyone with "Manage messages" may look; so may the author.
create or replace function message_history(mid uuid) returns table (content text, edited_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare m record; gid uuid;
begin
  select id, channel_id, author_id into m from messages where messages.id = mid;
  if m.id is null or m.channel_id is null then return; end if;
  select group_id into gid from channels where channels.id = m.channel_id;
  if not (m.author_id = auth.uid() or is_group_founder(gid) or has_perm(gid, 'messages')) then raise exception 'Not allowed'; end if;
  return query select e.content, e.edited_at from message_edits e where e.message_id = mid order by e.id desc;
end $$;
grant execute on function message_history(uuid) to authenticated;
