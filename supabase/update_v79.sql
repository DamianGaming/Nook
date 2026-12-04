-- Update 79: bots can make and manage forum posts (their version of threads); command options can have up to 100 choices.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v78.sql.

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
        'required', coalesce((x->>'required')::boolean, false), 'choices', coalesce(x->'choices', '[]'::jsonb))) from jsonb_array_elements(coalesce(c->'options', '[]')) x), '[]'::jsonb), nullif(c->>'perm', ''), coalesce(c->>'target', 'chat'));
    n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function bot_register_commands(text, jsonb) to anon, authenticated;

-- Start a post in a forum channel. Write in it afterwards with bot.send(postId, text). Needs the channels power.
create or replace function bot_create_post(token text, forum uuid, title text, body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid; pid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'post', 20, interval '1 hour');
  select c.group_id into gid from channels c where c.id = forum and c.kind = 'forum' and c.parent_id is null;
  if gid is null then raise exception 'That is not a forum channel'; end if;
  if not bot_in_group(bid, gid) then raise exception 'The bot is not in that group'; end if;
  perform bot_act(bid);
  pid := create_forum_post(forum, title, body);
  return pid;
end $$;

-- Pin or lock a forum post, or close it. Needs the channels power.
create or replace function bot_set_post(token text, post uuid, pin boolean default null, lock boolean default null) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  select c.group_id into gid from channels c where c.id = post and c.parent_id is not null;
  if gid is null or not bot_can(bid, gid, 'channels') then raise exception 'The bot needs the Manage channels power in that group'; end if;
  perform bot_act(bid);
  perform set_forum_post(post, pin, lock);
end $$;

grant execute on function bot_create_post(text, uuid, text, text), bot_set_post(text, uuid, boolean, boolean) to anon, authenticated;
notify pgrst, 'reload schema';
