-- Update 78: bans, remove people, channel settings for bots, who reacted. Safe to run more than once.
-- Run it in the Supabase SQL editor after update_v77.sql.

-- ───────────── Bans ─────────────
create table if not exists group_bans (
  group_id uuid not null references groups(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  by_user uuid references profiles(id) on delete set null,
  reason text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table group_bans enable row level security;
drop policy if exists "bans read" on group_bans;
create policy "bans read" on group_bans for select to authenticated using (has_perm(group_id, 'members') or is_group_admin(group_id));

-- Nobody who is banned can get back in by any route (invite, code, bot, import).
create or replace function block_banned_join() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from group_bans b where b.group_id = new.group_id and b.user_id = new.user_id) then
    raise exception 'You are banned from this group';
  end if;
  return new;
end $$;
drop trigger if exists group_members_ban_check on group_members;
create trigger group_members_ban_check before insert on group_members for each row execute function block_banned_join();

create or replace function do_ban(gid uuid, uid uuid, why text, actor uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then raise exception 'That person cannot be banned'; end if;
  insert into group_bans(group_id, user_id, by_user, reason) values (gid, uid, actor, left(btrim(coalesce(why, '')), 200))
    on conflict (group_id, user_id) do update set reason = excluded.reason, by_user = excluded.by_user, created_at = now();
  delete from group_members where group_id = gid and user_id = uid;
  perform audit_add(gid, 'ban', uid, left(coalesce(why, ''), 200));
end $$;
revoke all on function do_ban(uuid, uuid, text, uuid) from public, anon, authenticated;

create or replace function kick_member(gid uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not (is_group_admin(gid) or has_perm(gid, 'members')) then raise exception 'You need the Manage members power to do that'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then raise exception 'That person cannot be removed'; end if;
  perform audit_add(gid, 'kick', uid, '');
  delete from group_members where group_id = gid and user_id = uid;
end $$;

create or replace function ban_member(gid uuid, uid uuid, why text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not (is_group_admin(gid) or has_perm(gid, 'members')) then raise exception 'You need the Manage members power to do that'; end if;
  perform do_ban(gid, uid, why, auth.uid());
end $$;

create or replace function unban_member(gid uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not (is_group_admin(gid) or has_perm(gid, 'members')) then raise exception 'You need the Manage members power to do that'; end if;
  delete from group_bans where group_id = gid and user_id = uid;
  perform audit_add(gid, 'unban', uid, '');
end $$;

create or replace function group_ban_list(gid uuid)
returns table (user_id uuid, username text, display_name text, reason text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not (is_group_admin(gid) or has_perm(gid, 'members')) then return; end if;
  return query select b.user_id, p.username, p.display_name, b.reason, b.created_at from group_bans b join profiles p on p.id = b.user_id where b.group_id = gid order by b.created_at desc limit 500;
end $$;

-- Bots: ban, unban and list bans (members power)
create or replace function bot_ban(token text, gid uuid, member uuid, why text default '') returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  if not bot_can(bid, gid, 'members') then raise exception 'The bot needs the Manage members power in that group'; end if;
  perform bot_act(bid);
  perform do_ban(gid, member, why, bid);
end $$;

create or replace function bot_unban(token text, gid uuid, member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  if not bot_can(bid, gid, 'members') then raise exception 'The bot needs the Manage members power in that group'; end if;
  perform bot_act(bid);
  delete from group_bans where group_id = gid and user_id = member;
  perform audit_add(gid, 'unban', member, '');
end $$;

create or replace function bot_bans(token text, gid uuid)
returns table (user_id uuid, username text, reason text, banned_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 60, interval '1 minute');
  if not bot_can(bid, gid, 'members') then raise exception 'The bot needs the Manage members power in that group'; end if;
  return query select b.user_id, p.username, b.reason, b.created_at from group_bans b join profiles p on p.id = b.user_id where b.group_id = gid order by b.created_at desc limit 500;
end $$;

-- Bots: slowmode and read-only for a channel (channels power)
create or replace function bot_set_channel(token text, channel uuid, slowmode int default null, read_only boolean default null) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid; k text;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  select c.group_id, c.kind into gid, k from channels c where c.id = channel;
  if gid is null or not bot_can(bid, gid, 'channels') then raise exception 'The bot needs the Manage channels power in that group'; end if;
  if slowmode is not null and slowmode not between 0 and 21600 then raise exception 'Slowmode is 0 to 21600 seconds'; end if;
  if read_only and k <> 'text' then raise exception 'Only text channels can be read-only'; end if;
  update channels set slowmode = coalesce(bot_set_channel.slowmode, channels.slowmode), read_only = coalesce(bot_set_channel.read_only, channels.read_only) where id = channel;
end $$;

-- Bots: who reacted with what on a message they can see
create or replace function bot_reactions(token text, message uuid)
returns table (kind text, people bigint, usernames text[])
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  select c.group_id into gid from messages m join channels c on c.id = m.channel_id where m.id = message;
  if gid is null or not bot_in_group(bid, gid) then raise exception 'The bot cannot see that message'; end if;
  return query select r.kind, count(*), (array_agg(p.username order by p.username))[1:25] from reactions r join profiles p on p.id = r.user_id where r.message_id = message group by r.kind order by count(*) desc;
end $$;

grant execute on function kick_member(uuid, uuid), ban_member(uuid, uuid, text), unban_member(uuid, uuid), group_ban_list(uuid) to authenticated;
grant execute on function bot_ban(text, uuid, uuid, text), bot_unban(text, uuid, uuid), bot_bans(text, uuid), bot_set_channel(text, uuid, int, boolean), bot_reactions(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
