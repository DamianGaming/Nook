-- v65: the owner can hold roles, a "Manage roles" power, and a dangerous Administrator power.
-- Owners and Administrators can hand out any power. People with Manage roles can hand out any power except Administrator.

-- Administrator means every power. (The owner already has them all.)
create or replace function has_perm(gid uuid, p text) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members
    where group_id = gid and user_id = auth.uid() and (role = 'founder' or 'admin' = any(perms) or p = any(perms)));
$$;

create or replace function can_manage_roles(gid uuid) returns boolean
language sql security definer stable set search_path = public as $$ select has_perm(gid, 'roles') $$;
create or replace function is_group_admin(gid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid() and (role = 'founder' or 'admin' = any(perms)))
$$;
grant execute on function can_manage_roles(uuid), is_group_admin(uuid) to authenticated;

create or replace function clean_group_perms(p text[]) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(coalesce(p, '{}')) x
  where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize', 'pin', 'events', 'webhooks', 'audit', 'insights', 'automod', 'bots', 'history', 'purge', 'timeout', 'music', 'announce', 'forum', 'roles', 'admin')
$$;

-- Only the owner or an Administrator may touch the Administrator power, or anyone who holds it.
create or replace function guard_admin_power(gid uuid, perms_in text[], target uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if is_group_admin(gid) then return; end if;
  if 'admin' = any(coalesce(perms_in, '{}')) then raise exception 'Only the owner or an Administrator can give the Administrator power'; end if;
  if target is not null and exists (select 1 from group_members where group_id = gid and user_id = target and 'admin' = any(perms)) then
    raise exception 'Only the owner or an Administrator can change an Administrator';
  end if;
end $$;
revoke all on function guard_admin_power(uuid, text[], uuid) from public, anon, authenticated;

-- The owner keeps their roles for show (colour, icon, member list section); their powers stay "everything".
create or replace function clear_perms_on_founder() returns trigger language plpgsql as $$
begin
  if new.role = 'founder' then new.perms := '{}'; new.extra_perms := '{}'; end if;
  return new;
end $$;

create or replace function recalc_member_perms(gid uuid, uid uuid default null) returns void
language sql security definer set search_path = public as $$
  update group_members gm set
    perms = case when gm.role = 'founder' then '{}'::text[] else (select coalesce(array_agg(distinct x), '{}') from unnest(gm.extra_perms || coalesce((select array_agg(p) from group_roles r, unnest(r.perms) p where r.id = any(gm.role_ids) and r.group_id = gm.group_id), '{}')) x) end,
    role_color = (select r.color from group_roles r where r.id = any(gm.role_ids) and r.group_id = gm.group_id order by array_position(gm.role_ids, r.id) limit 1),
    role_icon = (select r.icon from group_roles r where r.id = any(gm.role_ids) and r.group_id = gm.group_id order by array_position(gm.role_ids, r.id) limit 1)
  where gm.group_id = gid and (uid is null or gm.user_id = uid);
$$;
revoke all on function recalc_member_perms(uuid, uuid) from public, anon, authenticated;

create or replace function create_role(gid uuid, rname text, rcolor text, rperms text[], rpickable boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare clean text[]; rid uuid;
begin
  if not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  perform hit('role', 30, interval '1 hour');
  if (select count(*) from group_roles where group_id = gid) >= 20 then raise exception 'A group can have up to 20 roles'; end if;
  clean := clean_group_perms(rperms);
  perform guard_admin_power(gid, clean);
  if coalesce(rpickable, false) and clean <> '{}' then raise exception 'A role people can pick for themselves cannot have powers'; end if;
  insert into group_roles(group_id, name, color, perms, pickable) values (gid, btrim(rname), coalesce(rcolor, '#7c8cff'), clean, coalesce(rpickable, false)) returning id into rid;
  perform audit_add(gid, 'role_new', null, btrim(rname));
  return rid;
end $$;

create or replace function update_role(rid uuid, rname text, rcolor text, rperms text[], rpickable boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare clean text[]; gid uuid; old text[];
begin
  select group_id, perms into gid, old from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  clean := clean_group_perms(rperms);
  perform guard_admin_power(gid, clean || old);
  if coalesce(rpickable, false) and clean <> '{}' then raise exception 'A role people can pick for themselves cannot have powers'; end if;
  update group_roles set name = btrim(rname), color = coalesce(rcolor, color), perms = clean, pickable = coalesce(rpickable, false) where id = rid;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_edit', null, btrim(rname));
end $$;

create or replace function delete_role(rid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid; rname text; old text[];
begin
  select group_id, name, perms into gid, rname, old from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  perform guard_admin_power(gid, old);
  update group_members set role_ids = array_remove(role_ids, rid) where group_id = gid and rid = any(role_ids);
  delete from group_roles where id = rid;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_delete', null, rname);
end $$;

create or replace function set_role_hoist(rid uuid, show_separately boolean) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  update group_roles set hoist = show_separately where id = rid;
end $$;

create or replace function set_role_icon(rid uuid, new_icon text) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  update group_roles set icon = nullif(new_icon, '') where id = rid;
  perform recalc_member_perms(gid);
end $$;

-- Give roles: the owner or anyone with Manage roles, to any member including the owner.
create or replace function set_member_roles(gid uuid, uid uuid, rids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare clean uuid[]; given text[];
begin
  if not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid) then raise exception 'That person is not in this group'; end if;
  select coalesce(array_agg(r.id order by array_position(coalesce(rids, '{}'), r.id)), '{}') into clean from group_roles r where r.group_id = gid and r.id = any(coalesce(rids, '{}'));
  select coalesce(array_agg(distinct p), '{}') into given from group_roles r, unnest(r.perms) p where r.id = any(clean);
  perform guard_admin_power(gid, given, uid);
  update group_members set role_ids = clean where group_id = gid and user_id = uid;
  perform recalc_member_perms(gid, uid);
end $$;

create or replace function set_member_perms(gid uuid, uid uuid, new_perms text[]) returns void
language plpgsql security definer set search_path = public as $$
declare clean text[];
begin
  if not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then
    raise exception 'That person is not a regular member of this group';
  end if;
  clean := clean_group_perms(new_perms);
  perform guard_admin_power(gid, clean, uid);
  update group_members set extra_perms = clean where group_id = gid and user_id = uid;
  perform recalc_member_perms(gid, uid);
end $$;

-- Anyone can pick the roles marked "people can pick", the owner included.
create or replace function pick_my_roles(gid uuid, rids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare keep uuid[]; chosen uuid[];
begin
  if auth.uid() is null or not exists (select 1 from group_members where group_id = gid and user_id = auth.uid()) then
    raise exception 'You are not in this group';
  end if;
  perform hit('pick_roles', 30, interval '1 hour');
  select coalesce(array_agg(r.id), '{}') into chosen from group_roles r where r.group_id = gid and r.pickable and r.id = any(coalesce(rids, '{}'));
  select coalesce(array_agg(x), '{}') into keep from group_members gm, unnest(gm.role_ids) x
    where gm.group_id = gid and gm.user_id = auth.uid() and not exists (select 1 from group_roles r where r.id = x and r.pickable);
  update group_members set role_ids = keep || chosen where group_id = gid and user_id = auth.uid();
  perform recalc_member_perms(gid, auth.uid());
end $$;
grant execute on function create_role(uuid, text, text, text[], boolean), update_role(uuid, text, text, text[], boolean), delete_role(uuid), set_role_hoist(uuid, boolean), set_role_icon(uuid, text), set_member_roles(uuid, uuid, uuid[]), set_member_perms(uuid, uuid, text[]), pick_my_roles(uuid, uuid[]) to authenticated;
select recalc_member_perms(id) from groups;
notify pgrst, 'reload schema';

-- ───────────── Staff from the admin panel ─────────────
-- Any staff member can make another account staff or take it away (always logged). You cannot remove yourself,
-- and the last staff member can never be removed, so nobody can be locked out. Keep the staff list short: staff can see reports and ban accounts.
create or replace function admin_set_staff(uid uuid, on_ boolean, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare is_now boolean;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  select 'staff' = any(badges) into is_now from profiles where id = uid and not is_bot;
  if is_now is null then raise exception 'That account cannot be staff'; end if;
  if on_ and is_now then return; end if;
  if not on_ then
    if uid = auth.uid() then raise exception 'You cannot remove your own staff access'; end if;
    if (select count(*) from profiles where 'staff' = any(badges)) <= 1 then raise exception 'There must always be at least one staff member'; end if;
  end if;
  perform set_config('nook.admin', '1', true);
  update profiles set badges = case when on_ then array_append(badges, 'staff') else array_remove(badges, 'staff') end where id = uid;
  perform log_admin(case when on_ then 'staff_add' else 'staff_remove' end, uid::text, left(coalesce(why, ''), 300));
end $$;
grant execute on function admin_set_staff(uuid, boolean, text) to authenticated;
notify pgrst, 'reload schema';
