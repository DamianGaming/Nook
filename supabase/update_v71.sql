-- v71: more staff tools for bots: details, remove from a group, clear its profile and commands, delete it, and notes (notes reuse admin_notes with kind 'user').

create or replace function admin_bot_detail(bid uuid) returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare r jsonb;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  if not exists (select 1 from bots where id = bid) then raise exception 'That is not a bot'; end if;
  select jsonb_build_object(
    'description', p.bio, 'dashboard', p.bot_dashboard, 'created_at', b.created_at, 'last_seen', b.last_seen,
    'owner', (select jsonb_build_object('id', o.id, 'username', o.username) from profiles o where o.id = b.owner),
    'messages', (select count(*) from messages m where m.author_id = bid),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name) from (select g.id, g.name from group_members m join groups g on g.id = m.group_id where m.user_id = bid order by g.name limit 30) g), '[]'::jsonb),
    'commands', coalesce((select jsonb_agg(c.name order by c.name) from (select name from bot_commands where bot_id = bid order by name limit 50) c), '[]'::jsonb))
  into r from bots b join profiles p on p.id = b.id where b.id = bid;
  return r;
end $$;

create or replace function admin_bot_leave_group(bid uuid, gid uuid, why text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  if coalesce(btrim(why), '') = '' then raise exception 'Add a reason for the log'; end if;
  if not exists (select 1 from bots where id = bid) then raise exception 'That is not a bot'; end if;
  perform set_config('nook.admin', '1', true);
  delete from group_members where group_id = gid and user_id = bid;
  if not found then raise exception 'That bot is not in that group'; end if;
  perform log_admin('bot_leave_group', bid::text, gid::text || ': ' || left(why, 300));
end $$;

create or replace function admin_bot_clear(bid uuid, what text, why text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  if coalesce(btrim(why), '') = '' then raise exception 'Add a reason for the log'; end if;
  if not exists (select 1 from bots where id = bid) then raise exception 'That is not a bot'; end if;
  perform set_config('nook.admin', '1', true);
  if what = 'commands' then delete from bot_commands where bot_id = bid;
  elsif what = 'profile' then update profiles set avatar_url = null, bot_dashboard = null where id = bid;
  else raise exception 'Unknown option'; end if;
  perform log_admin('bot_clear_' || what, bid::text, left(why, 300));
end $$;

create or replace function admin_bot_delete(bid uuid, why text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  if coalesce(btrim(why), '') = '' then raise exception 'Add a reason for the log'; end if;
  if not exists (select 1 from bots where id = bid) then raise exception 'That is not a bot'; end if;
  perform log_admin('bot_delete', bid::text, left(why, 300));
  perform set_config('nook.admin', '1', true);
  delete from messages where author_id = bid;
  delete from profiles where id = bid and is_bot;
end $$;

revoke all on function admin_bot_detail(uuid), admin_bot_leave_group(uuid, uuid, text), admin_bot_clear(uuid, text, text), admin_bot_delete(uuid, text) from public, anon;
grant execute on function admin_bot_detail(uuid), admin_bot_leave_group(uuid, uuid, text), admin_bot_clear(uuid, text, text), admin_bot_delete(uuid, text) to authenticated;
notify pgrst, 'reload schema';
