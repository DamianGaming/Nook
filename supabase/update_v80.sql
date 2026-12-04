-- Update 80: channel access by role (private channels, who can post) and live autocomplete for command options.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v79.sql.

-- ───────────── Channel access by role ─────────────
-- view_roles: empty means every member can see the channel. Otherwise only people holding one of those roles (and admins and the founder).
-- post_roles: empty means everyone who can see it can post. Otherwise only those roles, admins, the founder and people with the messages power.
-- A forum post follows its forum unless it has its own list.
alter table channels add column if not exists view_roles uuid[] not null default '{}';
alter table channels add column if not exists post_roles uuid[] not null default '{}';

create or replace function chan_ok(cid uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select exists (
      select 1 from group_members gm
      where gm.group_id = c.group_id and gm.user_id = uid
        and (coalesce(array_length(v.r, 1), 0) = 0 or gm.role = 'founder' or 'admin' = any(gm.perms) or gm.role_ids && v.r))
    from channels c left join channels p on p.id = c.parent_id,
    lateral (select case when coalesce(array_length(c.view_roles, 1), 0) > 0 then c.view_roles else coalesce(p.view_roles, '{}') end as r) v
    where c.id = cid), false)
$$;

create or replace function chan_can_post(cid uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select chan_ok(cid, uid) and exists (
      select 1 from group_members gm
      where gm.group_id = c.group_id and gm.user_id = uid
        and (coalesce(array_length(v.r, 1), 0) = 0 or gm.role = 'founder' or 'admin' = any(gm.perms) or 'messages' = any(gm.perms) or gm.role_ids && v.r))
    from channels c left join channels p on p.id = c.parent_id,
    lateral (select case when coalesce(array_length(c.post_roles, 1), 0) > 0 then c.post_roles else coalesce(p.post_roles, '{}') end as r) v
    where c.id = cid), false)
$$;
revoke all on function chan_ok(uuid, uuid), chan_can_post(uuid, uuid) from public, anon;
grant execute on function chan_ok(uuid, uuid), chan_can_post(uuid, uuid) to authenticated;

-- Only roles that belong to this group can be listed.
create or replace function clean_channel_roles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.view_roles := coalesce((select array_agg(r.id) from group_roles r where r.group_id = new.group_id and r.id = any(coalesce(new.view_roles, '{}'))), '{}');
  new.post_roles := coalesce((select array_agg(r.id) from group_roles r where r.group_id = new.group_id and r.id = any(coalesce(new.post_roles, '{}'))), '{}');
  return new;
end $$;
drop trigger if exists channels_clean_roles on channels;
create trigger channels_clean_roles before insert or update of view_roles, post_roles on channels for each row execute function clean_channel_roles();

-- A deleted role must not leave a private channel open to nobody-or-everybody by accident: it is simply removed from the lists,
-- and a channel whose list becomes empty is visible to everyone again, so warn people in the app before deleting.
create or replace function channel_can_post(cid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select chan_can_post(cid, auth.uid())
$$;
grant execute on function channel_can_post(uuid) to authenticated;

-- Who can read and write messages
drop policy if exists "channels read" on channels;
create policy "channels read" on channels for select to authenticated using (is_group_member(group_id) and chan_ok(id));

drop policy if exists "messages read" on messages;
create policy "messages read" on messages for select to authenticated using (
  (expires_at is null or expires_at > now()) and (
    (channel_id is not null and is_group_member(channel_group(channel_id)) and chan_ok(channel_id))
    or (dm_id is not null and is_dm_member(dm_id))
  )
);

create or replace function enforce_channel_access() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.channel_id is null then return new; end if;
  if exists (select 1 from profiles p where p.id = new.author_id and p.is_webhook) then return new; end if;
  -- Only channels that use role lists are checked here; ordinary channels keep the existing membership rules.
  if not exists (select 1 from channels c left join channels p on p.id = c.parent_id
                 where c.id = new.channel_id and (coalesce(array_length(c.view_roles, 1), 0) + coalesce(array_length(c.post_roles, 1), 0) + coalesce(array_length(p.view_roles, 1), 0) + coalesce(array_length(p.post_roles, 1), 0)) > 0) then
    return new;
  end if;
  if not chan_can_post(new.channel_id, new.author_id) then raise exception 'You do not have access to post in this channel'; end if;
  return new;
end $$;
drop trigger if exists messages_channel_access on messages;
create trigger messages_channel_access before insert on messages for each row execute function enforce_channel_access();

-- search_messages: hide channels the person or bot may not see
create or replace function search_messages(q text, gid uuid, lim int default 40)
returns table (id uuid, channel_id uuid, channel_name text, author_id uuid, content text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare pat text;
begin
  if not is_group_member(gid) then raise exception 'Not allowed'; end if;
  q := trim(coalesce(q, ''));
  if char_length(q) < 2 then return; end if;
  pat := '%' || replace(replace(replace(left(q, 80), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select m.id, m.channel_id, c.name, m.author_id, m.content, m.created_at
    from messages m join channels c on c.id = m.channel_id and chan_ok(c.id)
    where c.group_id = gid and m.content ilike pat
    order by m.created_at desc
    limit least(greatest(coalesce(lim, 40), 1), 100);
end $$;

-- search_messages2: hide channels the person or bot may not see
create or replace function search_messages2(q text, gid uuid, from_user uuid default null, has text default null, before_t timestamptz default null, after_t timestamptz default null, lim int default 40)
returns table (id uuid, channel_id uuid, channel_name text, author_id uuid, content text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare pat text;
begin
  if not is_group_member(gid) then raise exception 'Not allowed'; end if;
  q := trim(coalesce(q, ''));
  if char_length(q) < 2 and from_user is null and has is null and before_t is null and after_t is null then return; end if;
  pat := '%' || replace(replace(replace(left(q, 80), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select m.id, m.channel_id, c.name, m.author_id, m.content, m.created_at
    from messages m join channels c on c.id = m.channel_id and chan_ok(c.id)
    where c.group_id = gid
      and (q = '' or m.content ilike pat)
      and (from_user is null or m.author_id = from_user)
      and (before_t is null or m.created_at < before_t)
      and (after_t is null or m.created_at >= after_t)
      and (has is null
           or (has = 'image' and m.attachment_url is not null and m.attachment_url !~* '\.(mp4|webm|mov|m4v|mp3|m4a|aac|ogg|wav|weba)(\?|$)')
           or (has = 'video' and m.attachment_url ~* '\.(mp4|webm|mov|m4v)(\?|$)')
           or (has = 'audio' and m.attachment_url ~* '\.(mp3|m4a|aac|ogg|wav|weba)(\?|$)')
           or (has = 'file' and m.attachment_url is not null)
           or (has = 'link' and m.content ~* 'https?://'))
    order by m.created_at desc
    limit least(greatest(coalesce(lim, 40), 1), 100);
end $$;

-- my_mentions: hide channels the person or bot may not see
create or replace function my_mentions(lim int default 40) returns table (
  id uuid, channel_id uuid, channel_name text, group_id uuid, group_name text, author_id uuid, content text, created_at timestamptz, direct boolean)
language plpgsql stable security definer set search_path = public as $$
declare uname text; pat text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select username into uname from profiles where profiles.id = auth.uid();
  pat := '(^|[^a-z0-9_])@(' || uname || '|everyone|here)([^a-z0-9_]|$)';
  return query
    select m.id, m.channel_id, c.name, g.id, g.name, m.author_id, m.content, m.created_at,
           (m.content ~* ('(^|[^a-z0-9_])@' || uname || '([^a-z0-9_]|$)')) as direct
    from messages m
    join channels c on c.id = m.channel_id and chan_ok(c.id)
    join groups g on g.id = c.group_id
    join group_members gm on gm.group_id = g.id and gm.user_id = auth.uid()
    where m.created_at > now() - interval '30 days'
      and m.author_id <> auth.uid()
      and left(m.content, 1) <> '<'
      and m.content ~* pat
      and not is_blocked_between(auth.uid(), m.author_id)
    order by m.created_at desc
    limit least(greatest(coalesce(lim, 40), 1), 100);
end $$;

-- mention_counts: hide channels the person or bot may not see
create or replace function mention_counts(uname text) returns table (target_id uuid, mentions bigint)
language sql security definer stable set search_path = public as $$
  select c.id, count(m.id)
  from channels c
  join group_members gm on gm.group_id = c.group_id and gm.user_id = auth.uid() and chan_ok(c.id)
  left join read_states rs on rs.user_id = auth.uid() and rs.target_id = c.id
  join messages m on m.channel_id = c.id and m.author_id <> auth.uid()
   and m.created_at > coalesce(rs.last_read, gm.joined_at)
   and m.content ~* ('(^|[^a-z0-9_])@' || regexp_replace(uname, '[^a-z0-9_]', '', 'gi') || '([^a-z0-9_]|$)')
  group by c.id
$$;

-- unread_counts: hide channels the person or bot may not see
create or replace function unread_counts() returns table (target_id uuid, group_id uuid, unread bigint)
language sql security definer stable set search_path = public as $$
  with mine as (
    select c.id as tid, c.group_id as gid, 'c'::text as k, gm.joined_at as since
      from channels c join group_members gm on gm.group_id = c.group_id and gm.user_id = auth.uid() and chan_ok(c.id)
    union all
    select d.id, null::uuid, 'd', d.created_at from dms d where auth.uid() in (d.user_a, d.user_b)
  )
  select mine.tid, mine.gid, count(m.id)
  from mine
  left join read_states rs on rs.user_id = auth.uid() and rs.target_id = mine.tid
  join messages m
    on ((mine.k = 'c' and m.channel_id = mine.tid) or (mine.k = 'd' and m.dm_id = mine.tid))
   and m.author_id <> auth.uid()
   and m.created_at > coalesce(rs.last_read, mine.since)
  group by mine.tid, mine.gid
$$;

-- forum_posts: hide channels the person or bot may not see
create or replace function forum_posts(forum uuid) returns table (id uuid, title text, created_at timestamptz, created_by uuid, username text, display_name text, avatar_url text, pinned boolean, locked boolean, replies bigint, last_at timestamptz, preview text)
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_group_member(channel_group(forum)) or not chan_ok(forum) then raise exception 'You are not in that group'; end if;
  return query
    select c.id, c.title, c.created_at, c.created_by, p.username, p.display_name, p.avatar_url, c.pinned, c.read_only,
      greatest((select count(*) from messages m where m.channel_id = c.id) - 1, 0),
      coalesce((select max(m.created_at) from messages m where m.channel_id = c.id), c.created_at),
      (select left(m.content, 160) from messages m where m.channel_id = c.id order by m.created_at limit 1)
    from channels c left join profiles p on p.id = c.created_by
    where c.parent_id = forum
    order by c.pinned desc, 11 desc limit 200;
end $$;

-- bot_events: hide channels the person or bot may not see
create or replace function bot_events(token text, after timestamptz, lim int default 50)
returns table (id uuid, channel_id uuid, channel_name text, group_id uuid, group_name text, author_id uuid, author_username text, author_name text, author_is_bot boolean, content text, reply_to uuid, mentioned boolean, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); uname text;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'events', 240, interval '1 minute');
  if after is null then return; end if;
  select username into uname from profiles where profiles.id = bid;
  return query
    select m.id, m.channel_id, c.name, c.group_id, g.name, m.author_id, p.username, p.display_name, p.is_bot, m.content, m.reply_to,
           (m.content ilike '%@' || uname || '%' or exists (select 1 from messages r where r.id = m.reply_to and r.author_id = bid)),
           m.created_at
    from messages m
    join channels c on c.id = m.channel_id and chan_ok(c.id, bid)
    join groups g on g.id = c.group_id
    join profiles p on p.id = m.author_id
    where m.created_at > after and m.author_id <> bid
      and c.group_id in (select gm.group_id from group_members gm where gm.user_id = bid)
    order by m.created_at asc
    limit least(greatest(coalesce(lim, 50), 1), 100);
end $$;

-- bot_events2: hide channels the person or bot may not see
create or replace function bot_events2(token text, after timestamptz, lim int default 100)
returns table (type text, at timestamptz, group_id uuid, group_name text, channel_id uuid, channel_name text, message_id uuid, user_id uuid, username text, display_name text, is_bot boolean, content text, reply_to uuid, kind text, mentioned boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare bid uuid := bot_auth(token); uname text;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'events', 240, interval '1 minute');
  if after is null then return; end if;
  select p0.username into uname from profiles p0 where p0.id = bid;
  return query
  select * from (
    select 'message'::text, m.created_at, c.group_id, g.name, m.channel_id, c.name, m.id, m.author_id, p.username, p.display_name, p.is_bot, m.content, m.reply_to, null::text,
           (m.content ilike '%@' || uname || '%' or exists (select 1 from messages r where r.id = m.reply_to and r.author_id = bid))
    from messages m join channels c on c.id = m.channel_id and chan_ok(c.id, bid) join groups g on g.id = c.group_id join profiles p on p.id = m.author_id
    where m.created_at > after and m.author_id <> bid and c.group_id in (select gm.group_id from group_members gm where gm.user_id = bid)
    union all
    select 'edit'::text, m.edited_at, c.group_id, g.name, m.channel_id, c.name, m.id, m.author_id, p.username, p.display_name, p.is_bot, m.content, m.reply_to, null::text, false
    from messages m join channels c on c.id = m.channel_id and chan_ok(c.id, bid) join groups g on g.id = c.group_id join profiles p on p.id = m.author_id
    where m.edited_at > after and m.created_at < m.edited_at and m.author_id <> bid and c.group_id in (select gm.group_id from group_members gm where gm.user_id = bid)
    union all
    select 'reaction'::text, r.created_at, c.group_id, g.name, m.channel_id, c.name, m.id, r.user_id, p.username, p.display_name, p.is_bot, m.content, m.reply_to, r.kind, false
    from reactions r join messages m on m.id = r.message_id join channels c on c.id = m.channel_id and chan_ok(c.id, bid) join groups g on g.id = c.group_id join profiles p on p.id = r.user_id
    where r.created_at > after and r.user_id <> bid and c.group_id in (select gm.group_id from group_members gm where gm.user_id = bid)
    union all
    select 'member_join'::text, gm.joined_at, gm.group_id, g.name, null::uuid, null::text, null::uuid, gm.user_id, p.username, p.display_name, p.is_bot, null::text, null::uuid, null::text, false
    from group_members gm join groups g on g.id = gm.group_id join profiles p on p.id = gm.user_id
    where gm.joined_at > after and gm.user_id <> bid and gm.group_id in (select gm2.group_id from group_members gm2 where gm2.user_id = bid)
  ) e order by 2 asc limit least(greatest(coalesce(lim, 100), 1), 200);
end $$;

-- bot_search: hide channels the person or bot may not see
create or replace function bot_search(token text, gid uuid, q text, lim int default 20)
returns table (id uuid, channel_id uuid, channel_name text, author_username text, content text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  if not bot_in_group(bid, gid) then raise exception 'The bot is not in that group'; end if;
  if char_length(btrim(coalesce(q, ''))) < 2 then raise exception 'Search for at least two letters'; end if;
  return query select m.id, m.channel_id, c.name, p.username, m.content, m.created_at
    from messages m join channels c on c.id = m.channel_id and chan_ok(c.id, bid) join profiles p on p.id = m.author_id
    where c.group_id = gid and m.content ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    order by m.created_at desc limit least(greatest(coalesce(lim, 20), 1), 50);
end $$;

-- bot_get_message: hide channels the person or bot may not see
create or replace function bot_get_message(token text, message uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); r jsonb;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  select jsonb_build_object('id', m.id, 'channel_id', m.channel_id, 'group_id', c.group_id, 'author_id', m.author_id, 'author_username', p.username,
      'author_name', p.display_name, 'author_is_bot', p.is_bot, 'content', m.content, 'reply_to', m.reply_to, 'created_at', m.created_at, 'edited_at', m.edited_at,
      'reactions', coalesce((select jsonb_object_agg(k, n) from (select kind as k, count(*) as n from reactions where message_id = m.id group by kind) z), '{}'::jsonb))
    into r
    from messages m join channels c on c.id = m.channel_id and chan_ok(c.id, bid) join profiles p on p.id = m.author_id
    where m.id = message and bot_in_group(bid, c.group_id);
  if r is null then raise exception 'The bot cannot see that message'; end if;
  return r;
end $$;

-- bot_reactions: hide channels the person or bot may not see
create or replace function bot_reactions(token text, message uuid)
returns table (kind text, people bigint, usernames text[])
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  select c.group_id into gid from messages m join channels c on c.id = m.channel_id and chan_ok(c.id, bid) where m.id = message;
  if gid is null or not bot_in_group(bid, gid) then raise exception 'The bot cannot see that message'; end if;
  return query select r.kind, count(*), (array_agg(p.username order by p.username))[1:25] from reactions r join profiles p on p.id = r.user_id where r.message_id = message group by r.kind order by count(*) desc;
end $$;

-- bot_poll_results: hide channels the person or bot may not see
create or replace function bot_poll_results(token text, message uuid) returns table (opt smallint, votes bigint)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  if not exists (select 1 from messages m join channels c on c.id = m.channel_id and chan_ok(c.id, bid) where m.id = message and bot_in_group(bid, c.group_id)) then
    raise exception 'The bot cannot see that message';
  end if;
  return query select v.opt, count(*) from poll_votes v where v.message_id = message group by v.opt order by v.opt;
end $$;

-- bot_history: hide channels the person or bot may not see
create or replace function bot_history(token text, channel uuid, before_t timestamptz default null, lim int default 50)
returns table (id uuid, author_id uuid, author_username text, author_name text, author_is_bot boolean, content text, reply_to uuid, created_at timestamptz, edited_at timestamptz, pinned boolean)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  select c.group_id into gid from channels c where c.id = channel;
  if gid is null or not bot_in_group(bid, gid) then raise exception 'The bot is not in that channel''s group'; end if;
  return query select m.id, m.author_id, p.username, p.display_name, p.is_bot, m.content, m.reply_to, m.created_at, m.edited_at,
      exists (select 1 from pins x where x.message_id = m.id)
    from messages m join profiles p on p.id = m.author_id
    where m.channel_id = channel and chan_ok(channel, bid) and (before_t is null or m.created_at < before_t)
    order by m.created_at desc limit least(greatest(coalesce(lim, 50), 1), 100);
end $$;

-- bot_pins: hide channels the person or bot may not see
create or replace function bot_pins(token text, channel uuid)
returns table (id uuid, author_username text, content text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  select c.group_id into gid from channels c where c.id = channel;
  if gid is null or not bot_in_group(bid, gid) then raise exception 'The bot is not in that channel''s group'; end if;
  return query select m.id, p.username, m.content, m.created_at from pins x join messages m on m.id = x.message_id join profiles p on p.id = m.author_id
    where m.channel_id = channel and chan_ok(channel, bid) order by m.created_at desc limit 50;
end $$;


-- Bots: set who can see or post in a channel, by role name. Empty list = everyone. Needs the channels power.
create or replace function bot_set_channel_access(token text, channel uuid, view_roles text[] default null, post_roles text[] default null) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid; vr uuid[]; pr uuid[]; missing text;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  select c.group_id into gid from channels c where c.id = channel;
  if gid is null or not bot_can(bid, gid, 'channels') then raise exception 'The bot needs the Manage channels power in that group'; end if;
  if view_roles is not null then
    select s into missing from unnest(view_roles) s where not exists (select 1 from group_roles r where r.group_id = gid and lower(r.name) = lower(s)) limit 1;
    if missing is not null then raise exception 'There is no role called "%"', missing; end if;
    select coalesce(array_agg(r.id), '{}') into vr from group_roles r where r.group_id = gid and lower(r.name) = any(select lower(x) from unnest(view_roles) x);
    update channels set view_roles = vr where id = channel;
  end if;
  if post_roles is not null then
    select s into missing from unnest(post_roles) s where not exists (select 1 from group_roles r where r.group_id = gid and lower(r.name) = lower(s)) limit 1;
    if missing is not null then raise exception 'There is no role called "%"', missing; end if;
    select coalesce(array_agg(r.id), '{}') into pr from group_roles r where r.group_id = gid and lower(r.name) = any(select lower(x) from unnest(post_roles) x);
    update channels set post_roles = pr where id = channel;
  end if;
end $$;
grant execute on function bot_set_channel_access(text, uuid, text[], text[]) to anon, authenticated;

-- ───────────── Live autocomplete for command options ─────────────
create table if not exists autocomplete_requests (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references profiles(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  group_id uuid not null references groups(id) on delete cascade,
  command text not null,
  option text not null,
  query text not null default '' check (char_length(query) <= 100),
  choices jsonb,
  created_at timestamptz not null default now()
);
create index if not exists autocomplete_bot on autocomplete_requests (bot_id, created_at);
alter table autocomplete_requests enable row level security;

create or replace function autocomplete_ask(channel uuid, bot uuid, cmd text, opt text, q text) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid; def jsonb; rid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform hit('autocomplete', 120, interval '1 minute');
  select c.group_id into gid from channels c where c.id = channel;
  if gid is null or not is_group_member(gid) or not chan_ok(channel) then raise exception 'You are not in that group'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = bot) then raise exception 'That bot is not in this group'; end if;
  select options into def from bot_commands where bot_id = bot and name = lower(cmd);
  if def is null or not exists (select 1 from jsonb_array_elements(def) o where o->>'name' = opt and coalesce((o->>'autocomplete')::boolean, false)) then raise exception 'That option has no suggestions'; end if;
  if random() < 0.05 then delete from autocomplete_requests where created_at < now() - interval '10 minutes'; end if;
  insert into autocomplete_requests(bot_id, user_id, group_id, command, option, query) values (bot, auth.uid(), gid, lower(cmd), opt, left(coalesce(q, ''), 100)) returning id into rid;
  return rid;
end $$;

create or replace function autocomplete_get(rid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select choices from autocomplete_requests where id = rid and user_id = auth.uid()
$$;

create or replace function bot_autocomplete_requests(token text, after timestamptz) returns table (id uuid, at timestamptz, user_id uuid, username text, group_id uuid, command text, option text, query text)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'autocomplete', 600, interval '1 minute');
  return query select r.id, r.created_at, r.user_id, p.username, r.group_id, r.command, r.option, r.query
    from autocomplete_requests r join profiles p on p.id = r.user_id
    where r.bot_id = bid and r.choices is null and r.created_at > coalesce(after, now() - interval '1 minute') order by r.created_at limit 50;
end $$;

create or replace function bot_autocomplete_answer(token text, rid uuid, choices jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); ch jsonb;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'autocomplete', 600, interval '1 minute');
  if choices is null or jsonb_typeof(choices) <> 'array' or jsonb_array_length(choices) > 25 then raise exception 'Answer with a list of up to 25 choices'; end if;
  for ch in select * from jsonb_array_elements(choices) loop
    if char_length(coalesce(ch->>'name', '')) not between 1 and 100 or char_length(coalesce(ch->>'value', '')) not between 1 and 100 then raise exception 'Each choice needs a name and a value of 1 to 100 characters'; end if;
  end loop;
  update autocomplete_requests set choices = bot_autocomplete_answer.choices where id = rid and bot_id = bid;
end $$;
grant execute on function autocomplete_ask(uuid, uuid, text, text, text), autocomplete_get(uuid) to authenticated;
grant execute on function bot_autocomplete_requests(text, timestamptz), bot_autocomplete_answer(text, uuid, jsonb) to anon, authenticated;

-- Command options can say autocomplete: true
create or replace function bot_register_commands(token text, cmds jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); c jsonb; o jsonb; ch jsonb; n int := 0; seen text[] := '{}';
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'register', 10, interval '1 minute');
  if cmds is null or jsonb_typeof(cmds) <> 'array' then raise exception 'Commands must be a list'; end if;
  if jsonb_array_length(cmds) > 200 then raise exception 'A bot can have up to 200 slash commands'; end if;
  for c in select * from jsonb_array_elements(cmds) loop
    if coalesce(c->>'name', '') !~ '^[a-z0-9_-]{1,32}$' then raise exception 'Command names use lowercase letters, numbers, - and _ (1 to 32 characters): %', c->>'name'; end if;
    if (c->>'name') = any(seen) then raise exception 'Two commands are called %', c->>'name'; end if;
    seen := seen || (c->>'name');
    if coalesce(c->>'target', 'chat') not in ('chat', 'message') then raise exception 'target must be chat or message'; end if;
    if c ? 'perm' and c->>'perm' is not null and c->>'perm' not in ('channels','messages','emoji','invites','members','customize','pin','events','webhooks','audit','insights','automod','bots','history','purge','announce','forum','music','timeout','roles') then raise exception 'perm must be one of the group powers, like messages, members, channels or roles: %', c->>'perm'; end if;
    if char_length(coalesce(c->>'description', '')) not between 1 and 100 then raise exception 'Command % needs a description of 1 to 100 characters', c->>'name'; end if;
    if jsonb_typeof(coalesce(c->'options', '[]')) <> 'array' or jsonb_array_length(coalesce(c->'options', '[]')) > 10 then raise exception 'A command can have up to 10 options'; end if;
    for o in select * from jsonb_array_elements(coalesce(c->'options', '[]')) loop
      if coalesce(o->>'name', '') !~ '^[a-z0-9_-]{1,32}$' then raise exception 'Option names use lowercase letters, numbers, - and _: %', o->>'name'; end if;
      if char_length(coalesce(o->>'description', '')) not between 1 and 100 then raise exception 'Option % needs a description of 1 to 100 characters', o->>'name'; end if;
      if coalesce(o->>'type', 'string') not in ('string', 'integer', 'number', 'boolean', 'user', 'channel', 'role') then raise exception 'Option type must be string, integer, number, boolean, user, channel or role'; end if;
      if o ? 'choices' then
        if jsonb_typeof(o->'choices') <> 'array' or jsonb_array_length(o->'choices') > 100 then raise exception 'An option can have up to 100 choices'; end if;
        for ch in select * from jsonb_array_elements(o->'choices') loop
          if char_length(coalesce(ch->>'name', '')) not between 1 and 60 or char_length(coalesce(ch->>'value', '')) not between 1 and 100 then raise exception 'Each choice needs a name (up to 60) and a value (up to 100)'; end if;
        end loop;
      end if;
    end loop;
  end loop;
  delete from bot_commands where bot_id = bid;
  for c in select * from jsonb_array_elements(cmds) loop
    insert into bot_commands(bot_id, name, description, options, perm, target) values (bid, c->>'name', c->>'description',
      coalesce((select jsonb_agg(jsonb_build_object('name', x->>'name', 'description', x->>'description', 'type', coalesce(x->>'type', 'string'),
        'required', coalesce((x->>'required')::boolean, false), 'autocomplete', coalesce((x->>'autocomplete')::boolean, false), 'choices', coalesce(x->'choices', '[]'::jsonb))) from jsonb_array_elements(coalesce(c->'options', '[]')) x), '[]'::jsonb), nullif(c->>'perm', ''), coalesce(c->>'target', 'chat'));
    n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function bot_register_commands(text, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
