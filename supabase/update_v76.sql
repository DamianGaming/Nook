-- v76: more for bots.
--  1. Slash command options can be a role, and the app shows pickers for channels, roles and people.
--  2. Bots can take direct messages (modmail and similar): an owner switch, the DM feed, and replies to anyone who wrote first.
--  3. Bots with the Manage roles power can list roles and give or take them.
-- Run after update_v75.sql. Safe to run more than once.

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
        if jsonb_typeof(o->'choices') <> 'array' or jsonb_array_length(o->'choices') > 25 then raise exception 'An option can have up to 25 choices'; end if;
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
        'required', coalesce((x->>'required')::boolean, false), 'choices', coalesce(x->'choices', '[]'::jsonb))) from jsonb_array_elements(coalesce(c->'options', '[]')) x), '[]'::jsonb), nullif(c->>'perm', ''), coalesce(c->>'target', 'chat'));
    n := n + 1;
  end loop;
  return n;
end $$;


create or replace function invoke_command(channel uuid, bot uuid, cmd text, opts jsonb default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid; req text; tg text; def jsonb; o jsonb; v jsonb; clean jsonb := '{}'; iid uuid; t text; s text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform hit('slash', 30, interval '1 minute');
  select c.group_id into gid from channels c where c.id = channel;
  if gid is null or not is_group_member(gid) then raise exception 'You are not in that group'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = bot) then raise exception 'That bot is not in this group'; end if;
  select options, perm, target into def, req, tg from bot_commands where bot_id = bot and name = lower(cmd);
  if def is null then raise exception 'That command does not exist any more'; end if;
  if tg = 'message' then raise exception 'That command is used from a message''s menu'; end if;
  if req is not null and not has_perm(gid, req) then raise exception 'You need the "%" permission in this group to use that command', req; end if;
  opts := coalesce(opts, '{}');
  if jsonb_typeof(opts) <> 'object' then raise exception 'Options must be an object'; end if;
  for o in select * from jsonb_array_elements(def) loop
    v := opts -> (o->>'name'); t := o->>'type';
    if v is null or v = 'null'::jsonb or (jsonb_typeof(v) = 'string' and btrim(v #>> '{}') = '') then
      if (o->>'required')::boolean then raise exception 'Fill in "%"', o->>'name'; end if;
      continue;
    end if;
    s := v #>> '{}';
    if char_length(s) > 1000 then raise exception '"%" is too long', o->>'name'; end if;
    if t = 'integer' and s !~ '^-?[0-9]{1,15}$' then raise exception '"%" must be a whole number', o->>'name'; end if;
    if t = 'number' and s !~ '^-?[0-9]{1,15}(\.[0-9]{1,10})?$' then raise exception '"%" must be a number', o->>'name'; end if;
    if t = 'boolean' and s not in ('true', 'false') then raise exception '"%" must be yes or no', o->>'name'; end if;
    if t = 'user' and not exists (select 1 from profiles p join group_members gm on gm.user_id = p.id where gm.group_id = gid and p.username = lower(s)) then raise exception 'Nobody called "%" is in this group', s; end if;
    if t = 'channel' and not exists (select 1 from channels c where c.group_id = gid and c.name = lower(s)) then raise exception 'There is no channel called "%"', s; end if;
    if t = 'role' and not exists (select 1 from group_roles r where r.group_id = gid and lower(r.name) = lower(s)) then raise exception 'There is no role called "%"', s; end if;
    if jsonb_array_length(coalesce(o->'choices', '[]')) > 0 and not exists (select 1 from jsonb_array_elements(o->'choices') ch where ch->>'value' = s) then raise exception '"%" must be one of the listed choices', o->>'name'; end if;
    clean := clean || jsonb_build_object(o->>'name', case t when 'integer' then to_jsonb(s::bigint) when 'number' then to_jsonb(s::numeric) when 'boolean' then to_jsonb(s::boolean) else to_jsonb(case when t in ('user', 'channel') then lower(s) when t = 'role' then (select r.name from group_roles r where r.group_id = gid and lower(r.name) = lower(s) limit 1) else s end) end);
  end loop;
  if random() < 0.05 then
    delete from interactions where created_at < now() - interval '1 day';
    delete from ephemeral_messages where created_at < now() - interval '2 hours';
  end if;
  insert into interactions(bot_id, group_id, channel_id, user_id, kind, name, options) values (bot, gid, channel, auth.uid(), 'command', lower(cmd), clean) returning id into iid;
  return iid;
end $$;

create or replace function group_message_commands(gid uuid)
returns table (bot_id uuid, bot_username text, bot_name text, name text, description text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_group_member(gid) then return; end if;
  return query select c.bot_id, p.username, p.display_name, c.name, c.description
    from bot_commands c join group_members m on m.user_id = c.bot_id and m.group_id = gid join profiles p on p.id = c.bot_id
    where c.target = 'message' and (c.perm is null or has_perm(gid, c.perm))
    order by c.name, p.username;
end $$;

create or replace function invoke_message_command(msg uuid, bot uuid, cmd text) returns uuid
language plpgsql security definer set search_path = public as $$
declare m record; gid uuid; req text; tg text; iid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform hit('slash', 30, interval '1 minute');
  select id, channel_id, author_id, content into m from messages where id = msg;
  if m.id is null or m.channel_id is null then raise exception 'That message is not in a group channel'; end if;
  select group_id into gid from channels where id = m.channel_id;
  if not is_group_member(gid) then raise exception 'You are not in that group'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = bot) then raise exception 'That bot is not in this group'; end if;
  select perm, target into req, tg from bot_commands where bot_id = bot and name = lower(cmd);
  if tg is distinct from 'message' then raise exception 'That command does not exist any more'; end if;
  if req is not null and not has_perm(gid, req) then raise exception 'You need the "%" permission in this group to use that command', req; end if;
  insert into interactions(bot_id, group_id, channel_id, user_id, kind, name, options)
    values (bot, gid, m.channel_id, auth.uid(), 'command', lower(cmd),
            jsonb_build_object('message', m.id, 'author', m.author_id, 'content', left(coalesce(m.content, ''), 2000))) returning id into iid;
  return iid;
end $$;


grant execute on function bot_register_commands(text, jsonb) to anon, authenticated;
grant execute on function invoke_command(uuid, uuid, text, jsonb) to authenticated;

create or replace function clean_bot_perms(p text[]) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(coalesce(p, '{}')) x where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize', 'webhooks', 'roles')
$$;

-- ───────────── Direct messages with a bot ─────────────
alter table profiles add column if not exists bot_dms boolean not null default false;

create or replace function set_bot_dms(bid uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bots where id = bid and owner = auth.uid()) then raise exception 'That is not your bot'; end if;
  update profiles set bot_dms = coalesce(on_, false) where id = bid;
end $$;
grant execute on function set_bot_dms(uuid, boolean) to authenticated;

-- People can open a chat with a bot only when its owner has switched direct messages on.
create or replace function start_dm(other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid; did uuid;
begin
  if other = auth.uid() then raise exception 'You cannot DM yourself'; end if;
  if exists (select 1 from profiles where id = other and is_bot and not bot_dms) then raise exception 'This bot does not take direct messages. Talk to it in a group channel.'; end if;
  if is_blocked_between(auth.uid(), other) then raise exception 'You cannot message this user'; end if;
  a := least(auth.uid(), other); b := greatest(auth.uid(), other);
  select id into did from dms where user_a = a and user_b = b;
  if did is null then insert into dms(user_a, user_b) values (a, b) returning id into did; end if;
  return did;
end $$;

-- The bot's feed of what people wrote to it. Same idea as bot_events2: ask again with the newest "at" you saw.
create or replace function bot_dm_events(token text, after timestamptz, lim int default 100)
returns table (at timestamptz, message_id uuid, dm_id uuid, user_id uuid, username text, display_name text, content text)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'dmevents', 240, interval '1 minute');
  if after is null or not exists (select 1 from profiles where id = bid and bot_dms) then return; end if;
  return query
  select m.created_at, m.id, m.dm_id, m.author_id, p.username, p.display_name, m.content
  from messages m join dms d on d.id = m.dm_id join profiles p on p.id = m.author_id
  where m.created_at > after and m.author_id <> bid and bid in (d.user_a, d.user_b)
  order by m.created_at asc limit least(greatest(coalesce(lim, 100), 1), 200);
end $$;
grant execute on function bot_dm_events(text, timestamptz, int) to anon, authenticated;

-- A bot may message someone it shares a group with, or anyone who wrote to it first (so modmail can answer).
create or replace function bot_dm(token text, target uuid, content text) returns uuid
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); did uuid; mid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'dm', 20, interval '1 minute');
  content := coalesce(content, '');
  if char_length(content) < 1 or char_length(content) > 2000 then raise exception 'Messages must be 1 to 2000 characters'; end if;
  if target is null or target = bid or not exists (select 1 from profiles where id = target) then raise exception 'Unknown user'; end if;
  if exists (select 1 from profiles where id = target and is_bot) then raise exception 'Bots cannot message bots'; end if;
  if not exists (select 1 from group_members a join group_members b on a.group_id = b.group_id where a.user_id = bid and b.user_id = target)
     and not exists (select 1 from messages m join dms d on d.id = m.dm_id where m.author_id = target and bid in (d.user_a, d.user_b)) then
    raise exception 'The bot shares no group with that user and they have not written to it';
  end if;
  if is_blocked_between(bid, target) then raise exception 'That user cannot receive messages from this bot'; end if;
  select id into did from dms where user_a = least(bid, target) and user_b = greatest(bid, target);
  if did is null then
    insert into dms(user_a, user_b) values (least(bid, target), greatest(bid, target)) returning id into did;
  end if;
  insert into messages(dm_id, author_id, content) values (did, bid, content) returning id into mid;
  return mid;
end $$;
grant execute on function bot_dm(text, uuid, text) to anon, authenticated;

-- ───────────── Roles for bots ─────────────
create or replace function bot_roles(token text, gid uuid)
returns table (id uuid, name text, color text, powers int, people bigint)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  if not bot_in_group(bid, gid) then raise exception 'The bot is not in that group'; end if;
  return query select r.id, r.name, r.color, coalesce(array_length(r.perms, 1), 0), (select count(*) from group_members gm where gm.group_id = gid and r.id = any(gm.role_ids))
    from group_roles r where r.group_id = gid order by r.created_at;
end $$;
grant execute on function bot_roles(text, uuid) to anon, authenticated;

create or replace function bot_set_role(token text, gid uuid, member uuid, role_name text, give boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); rid uuid; cur uuid[];
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  if not bot_can(bid, gid, 'roles') then raise exception 'The bot needs the Manage roles power in that group'; end if;
  select r.id into rid from group_roles r where r.group_id = gid and lower(r.name) = lower(btrim(coalesce(role_name, '')));
  if rid is null then raise exception 'There is no role called "%"', role_name; end if;
  select coalesce(role_ids, '{}') into cur from group_members where group_id = gid and user_id = member;
  if cur is null then raise exception 'That person is not in this group'; end if;
  perform bot_act(bid);
  if coalesce(give, true) then
    if rid = any(cur) then return; end if;
    perform set_member_roles(gid, member, cur || rid);
  else
    perform set_member_roles(gid, member, array_remove(cur, rid));
  end if;
end $$;
grant execute on function bot_set_role(text, uuid, uuid, text, boolean) to anon, authenticated;
notify pgrst, 'reload schema';

