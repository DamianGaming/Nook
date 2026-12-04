-- Update 77: more for bots to do (roles, nicknames, member details). Safe to run more than once.
-- Run it in the Supabase SQL editor after update_v76.sql.

-- Make a role. Bots need the Manage roles power. Powers they hand out must be ones they hold themselves (checked by create_role).
create or replace function bot_create_role(token text, gid uuid, role_name text, color text default '#7c8cff', perms text[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); rid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  if not bot_can(bid, gid, 'roles') then raise exception 'The bot needs the Manage roles power in that group'; end if;
  if char_length(btrim(coalesce(role_name, ''))) not between 1 and 32 then raise exception 'Role names are 1 to 32 characters'; end if;
  if exists (select 1 from group_roles r where r.group_id = gid and lower(r.name) = lower(btrim(role_name))) then raise exception 'A role called "%" already exists', btrim(role_name); end if;
  perform bot_act(bid);
  rid := create_role(gid, btrim(role_name), coalesce(color, '#7c8cff'), coalesce(perms, '{}'), false);
  return rid;
end $$;

create or replace function bot_delete_role(token text, gid uuid, role_name text) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); rid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  if not bot_can(bid, gid, 'roles') then raise exception 'The bot needs the Manage roles power in that group'; end if;
  select r.id into rid from group_roles r where r.group_id = gid and lower(r.name) = lower(btrim(coalesce(role_name, '')));
  if rid is null then raise exception 'There is no role called "%"', role_name; end if;
  perform bot_act(bid);
  perform delete_role(rid);
end $$;

-- Set or clear someone's nickname in a group. Needs the members power.
create or replace function bot_set_nickname(token text, gid uuid, member uuid, nick text) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); clean text := nullif(btrim(coalesce(nick, '')), '');
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'mod', 30, interval '1 minute');
  if not bot_can(bid, gid, 'members') then raise exception 'The bot needs the Manage members power in that group'; end if;
  if clean is not null and char_length(clean) > 32 then raise exception 'Nicknames can be up to 32 characters'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = member) then raise exception 'That person is not in this group'; end if;
  update group_members set nickname = clean where group_id = gid and user_id = member;
end $$;

-- Details about one person in a group: nickname, role names, when they joined, whether they are timed out.
create or replace function bot_member_info(token text, gid uuid, member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); r jsonb;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'read', 120, interval '1 minute');
  if not bot_in_group(bid, gid) then raise exception 'The bot is not in that group'; end if;
  select jsonb_build_object('id', p.id, 'username', p.username, 'name', p.display_name, 'is_bot', p.is_bot, 'nickname', m.nickname, 'role', m.role,
      'joined', m.joined_at, 'timed_out', coalesce(m.timeout_until > now(), false),
      'roles', coalesce((select jsonb_agg(gr.name order by gr.created_at) from group_roles gr where gr.id = any(coalesce(m.role_ids, '{}'))), '[]'::jsonb))
    into r from group_members m join profiles p on p.id = m.user_id where m.group_id = gid and m.user_id = member;
  if r is null then raise exception 'That person is not in this group'; end if;
  return r;
end $$;

grant execute on function bot_create_role(text, uuid, text, text, text[]), bot_delete_role(text, uuid, text), bot_set_nickname(text, uuid, uuid, text), bot_member_info(text, uuid, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
