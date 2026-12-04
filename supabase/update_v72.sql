-- Nook v72: official messages from Nook itself.
-- A built-in "Nook" account sends direct messages for welcome notes, account actions and report outcomes.
-- People cannot reply to it (it is an automated account). Staff can also send a note as Nook.
-- Safe to run more than once. Run after update_v71.sql.

alter table profiles add column if not exists is_system boolean not null default false;

do $$
declare sid constant uuid := '00000000-0000-4000-8000-00000000a001'; uname text := 'nook';
begin
  if exists (select 1 from profiles where username = uname and id <> sid) then uname := 'nook_official'; end if;
  insert into profiles (id, username, display_name, bio, is_bot, is_system, avatar_emoji, status)
    values (sid, uname, 'Nook', 'Official messages from Nook. You cannot reply here.', true, true, '🪺', 'online')
    on conflict (id) do update set is_system = true, is_bot = true, display_name = 'Nook';
end $$;

create or replace function nook_system_id() returns uuid language sql immutable as $$ select '00000000-0000-4000-8000-00000000a001'::uuid $$;

-- Maintenance mode must never block Nook's own notices.
create or replace function enforce_read_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.author_id = nook_system_id() then return new; end if;
  if setting_bool('read_only', false) and not exists (select 1 from profiles where id = new.author_id and 'staff' = any(badges)) then
    raise exception 'Nook is read-only for a little while (maintenance). Please try again soon.';
  end if;
  return new;
end $$;

-- The rate limit is for people. Nook's own notices are not counted.
create or replace function rate_limit_messages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.author_id = nook_system_id() then return new; end if;
  if (select count(*) from messages where author_id = new.author_id and created_at > now() - interval '10 seconds') >= 8
     or (select count(*) from messages where author_id = new.author_id and created_at > now() - interval '1 minute') >= 40 then
    raise exception 'You are sending messages too fast. Slow down a little.';
  end if;
  return new;
end $$;

-- Internal: send one message from Nook to one person. Not callable from the app.
create or replace function nook_dm(uid uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid; did uuid; sid uuid := nook_system_id();
begin
  if uid is null or uid = sid or coalesce(btrim(body), '') = '' then return; end if;
  if exists (select 1 from profiles where id = uid and (is_bot or is_webhook)) then return; end if;
  if not exists (select 1 from profiles where id = uid) then return; end if;
  a := least(uid, sid); b := greatest(uid, sid);
  select id into did from dms where user_a = a and user_b = b;
  if did is null then insert into dms (user_a, user_b) values (a, b) returning id into did; end if;
  insert into messages (dm_id, author_id, content) values (did, sid, left(body, 2000));
exception when others then
  -- A notice must never block sign-up, a suspension or a report.
  null;
end $$;
revoke all on function nook_dm(uuid, text) from public, anon, authenticated;

-- Welcome note for every new account.
create or replace function nook_welcome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_bot or new.is_system or coalesce(new.is_webhook, false) then return new; end if;
  perform nook_dm(new.id, 'Welcome to Nook! Make a group chat or join one with an invite code, and add friends from their profile. Open Settings to change your picture, banner and badges. If anything looks wrong, use Report on a message and our team will take a look.');
  return new;
end $$;
drop trigger if exists profiles_nook_welcome on profiles;
create trigger profiles_nook_welcome after insert on profiles for each row execute function nook_welcome();

-- Account actions: tell the person when they are suspended or when it is lifted.
create or replace function nook_ban_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.banned_at is null and new.banned_at is not null then
    perform nook_dm(new.id, 'Your account has been suspended by the Nook team. You can still read and sign in, but you cannot send messages.' || case when coalesce(btrim(new.ban_reason), '') <> '' then E'\n\nReason: ' || new.ban_reason else '' end);
  elsif old.banned_at is not null and new.banned_at is null then
    perform nook_dm(new.id, 'Your suspension has been lifted. You can send messages again. Thanks for your patience.');
  end if;
  return new;
end $$;
drop trigger if exists profiles_nook_ban on profiles;
create trigger profiles_nook_ban after update of banned_at on profiles for each row execute function nook_ban_notice();

-- Tell the person who sent a report once it has been looked at.
create or replace function nook_report_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not old.resolved and new.resolved then
    perform nook_dm(new.reporter, 'Thanks for your report. Our team has looked at it and closed it. We cannot share what was decided, but reports like yours keep Nook friendly.');
  end if;
  return new;
end $$;
drop trigger if exists reports_nook_notice on reports;
create trigger reports_nook_notice after update of resolved on reports for each row execute function nook_report_notice();

-- Staff can send a note as Nook (a warning, a heads up, an answer). It is logged.
create or replace function admin_nook_message(uid uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  body := btrim(coalesce(body, ''));
  if char_length(body) not between 1 and 1000 then raise exception 'Write between 1 and 1000 characters'; end if;
  if not exists (select 1 from profiles where id = uid and not is_bot) then raise exception 'You can only message people'; end if;
  perform nook_dm(uid, body);
  perform log_admin('nook_message', uid::text, left(body, 200));
end $$;
grant execute on function admin_nook_message(uuid, text) to authenticated;

-- A message deleted from a report tells the author why (called by the admin panel).
create or replace function admin_delete_message(mid uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare au uuid;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  select author_id into au from messages where id = mid;
  delete from messages where id = mid;
  perform log_admin('delete_message', mid::text, why);
  if au is not null then
    perform nook_dm(au, 'A message of yours was removed by the Nook team because it broke the rules.' || case when coalesce(btrim(why), '') <> '' and why not like 'report %' then E'\n\nNote: ' || why else '' end);
  end if;
end $$;

-- The Nook account cannot be deleted by accident (for example from the bot tools).
create or replace function protect_system_profile() returns trigger
language plpgsql as $$
begin
  if old.is_system then raise exception 'The Nook account cannot be deleted'; end if;
  return old;
end $$;
drop trigger if exists profiles_protect_system on profiles;
create trigger profiles_protect_system before delete on profiles for each row execute function protect_system_profile();

-- Announcements: a third style ("good" for news and updates).
alter table site_notice drop constraint if exists site_notice_level_check;
alter table site_notice add constraint site_notice_level_check check (level in ('info', 'warn', 'good'));
create or replace function admin_set_notice(text_in text, lvl text default 'info') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  update site_notice set body = left(btrim(coalesce(text_in, '')), 300), level = case when lvl in ('warn', 'good') then lvl else 'info' end, updated_at = now() where id = 1;
  perform log_admin('set_notice', null, left(coalesce(text_in, ''), 200));
end $$;

-- Send one message from Nook to every person (for big news). Staff only, logged, 1000 characters.
create or replace function admin_nook_broadcast(body text) returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  body := btrim(coalesce(body, ''));
  if char_length(body) not between 1 and 1000 then raise exception 'Write between 1 and 1000 characters'; end if;
  for r in select id from profiles where not is_bot and not coalesce(is_webhook, false) and banned_at is null loop
    perform nook_dm(r.id, body); n := n + 1;
  end loop;
  perform log_admin('nook_broadcast', null, left(body, 200));
  return n;
end $$;
grant execute on function admin_nook_broadcast(text) to authenticated;
