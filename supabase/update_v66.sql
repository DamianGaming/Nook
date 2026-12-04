-- v66: a platform owner (you), staff managed by the owner only, and more staff tools.
-- The owner is whoever is listed in platform_owner. Until you set it, the oldest staff account counts as the owner.
--   To set it yourself (SQL editor):  insert into platform_owner(id, user_id) values (1, 'YOUR-USER-ID') on conflict (id) do update set user_id = excluded.user_id;
create table if not exists platform_owner (id int primary key default 1 check (id = 1), user_id uuid references profiles(id) on delete restrict);
alter table platform_owner enable row level security;

create or replace function platform_owner_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce((select user_id from platform_owner where id = 1), (select p.id from profiles p where 'staff' = any(p.badges) order by p.created_at, p.id limit 1))
$$;
revoke all on function platform_owner_id() from public, anon;
grant execute on function platform_owner_id() to authenticated;

create or replace function is_platform_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() and auth.uid() = platform_owner_id()
$$;
grant execute on function is_platform_owner() to authenticated;

-- Staff can act on ordinary accounts. Staff accounts can only be acted on by the owner, and the owner is never a target.
create or replace function admin_guard_target(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  if uid = platform_owner_id() and auth.uid() <> uid then raise exception 'The owner account cannot be changed'; end if;
  if uid <> auth.uid() and exists (select 1 from profiles where id = uid and 'staff' = any(badges)) and not is_platform_owner() then
    raise exception 'Only the owner can do that to a staff account';
  end if;
end $$;
revoke all on function admin_guard_target(uuid) from public, anon, authenticated;

create or replace function admin_set_ban(uid uuid, ban boolean, why text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard_target(uid);
  if uid = auth.uid() then raise exception 'You cannot suspend yourself'; end if;
  perform set_config('nook.admin', '1', true);
  update profiles set banned_at = case when ban then now() end, ban_reason = case when ban then left(why, 300) end where id = uid;
  perform log_admin(case when ban then 'suspend_user' else 'unsuspend_user' end, uid::text, why);
end $$;

create or replace function admin_set_mute(uid uuid, minutes int, why text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard_target(uid);
  if uid = auth.uid() then raise exception 'You cannot time yourself out'; end if;
  if minutes < 0 or minutes > 60 * 24 * 28 then raise exception 'Choose between 0 minutes and 28 days'; end if;
  perform set_config('nook.admin', '1', true);
  update profiles set muted_until = case when minutes > 0 then now() + make_interval(mins => minutes) end where id = uid;
  perform log_admin(case when minutes > 0 then 'mute_user' else 'unmute_user' end, uid::text, coalesce(minutes::text || ' min', '') || ' · ' || coalesce(why, ''));
end $$;

-- Only the owner makes or removes staff.
create or replace function admin_set_staff(uid uuid, on_ boolean, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare is_now boolean;
begin
  if not is_platform_owner() then raise exception 'Only the owner can add or remove staff'; end if;
  select 'staff' = any(badges) into is_now from profiles where id = uid and not is_bot;
  if is_now is null then raise exception 'That account cannot be staff'; end if;
  if on_ and is_now then return; end if;
  if not on_ and uid = auth.uid() then raise exception 'You cannot remove your own staff access'; end if;
  perform set_config('nook.admin', '1', true);
  update profiles set badges = case when on_ then array_append(badges, 'staff') else array_remove(badges, 'staff') end where id = uid;
  perform log_admin(case when on_ then 'staff_add' else 'staff_remove' end, uid::text, left(coalesce(why, ''), 300));
end $$;

create or replace function admin_staff_list() returns table (id uuid, username text, display_name text, avatar_url text, since timestamptz, is_owner boolean, banned_at timestamptz, muted_until timestamptz)
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  return query select p.id, p.username, p.display_name, p.avatar_url,
      (select max(l.created_at) from admin_log l where l.target = p.id::text and l.action = 'staff_add'), p.id = platform_owner_id(), p.banned_at, p.muted_until
    from profiles p where 'staff' = any(p.badges) order by (p.id = platform_owner_id()) desc, p.created_at;
end $$;

create or replace function admin_whoami() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('staff', is_staff(), 'owner', is_platform_owner())
$$;

-- ───────────── More staff tools ─────────────
create or replace function admin_sign_out_user(uid uuid, why text default null) returns integer
language plpgsql security definer set search_path = public, auth as $$
declare n integer;
begin
  perform admin_guard_target(uid);
  delete from auth.sessions where user_id = uid;
  get diagnostics n = row_count;
  perform log_admin('sign_out_user', uid::text, coalesce(n::text, '0') || ' sessions · ' || coalesce(why, ''));
  return n;
end $$;

create or replace function admin_purge_user_messages(uid uuid, hours integer, why text default null) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  perform admin_guard_target(uid);
  if hours is null or hours < 1 or hours > 24 * 30 then raise exception 'Choose between 1 hour and 30 days'; end if;
  delete from messages where author_id = uid and created_at > now() - make_interval(hours => hours);
  get diagnostics n = row_count;
  perform log_admin('purge_user_messages', uid::text, n || ' messages in ' || hours || ' h · ' || coalesce(why, ''));
  return n;
end $$;

-- Wipes a picture, bio or name that breaks the rules; the person can set new ones.
create or replace function admin_clear_profile(uid uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard_target(uid);
  perform set_config('nook.admin', '1', true);
  update profiles set avatar_url = null, banner_url = null, bio = '', display_name = username where id = uid;
  perform log_admin('clear_profile', uid::text, why);
end $$;

create or replace function admin_user_groups(uid uuid) returns table (group_id uuid, name text, role text, joined_at timestamptz)
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  return query select g.id, g.name, gm.role, gm.joined_at from group_members gm join groups g on g.id = gm.group_id where gm.user_id = uid order by gm.joined_at desc limit 50;
end $$;
grant execute on function admin_set_ban(uuid, boolean, text), admin_set_mute(uuid, int, text), admin_set_staff(uuid, boolean, text), admin_staff_list(), admin_whoami(),
  admin_sign_out_user(uuid, text), admin_purge_user_messages(uuid, integer, text), admin_clear_profile(uuid, text), admin_user_groups(uuid) to authenticated;
notify pgrst, 'reload schema';
