-- Update 82: role order (hierarchy), closing DMs. Safe to run more than once.
-- Run it in the Supabase SQL editor after update_v81.sql.

-- ───────────── Role order ─────────────
-- position 0 is the highest role. A person's top role (lowest position) sets their name colour, icon and member-list section.
-- People who hold roles can only edit, give or take roles below their own highest role, and can only change people ranked below them.
-- The owner is above everything. People who were given powers one by one, with no role, are not limited by the order.
alter table group_roles add column if not exists position int;
update group_roles r set position = x.rn - 1
  from (select id, row_number() over (partition by group_id order by created_at, id) as rn from group_roles) x
  where r.id = x.id and r.position is null;
create index if not exists group_roles_order on group_roles (group_id, position);

create or replace function set_new_role_position() returns trigger language plpgsql as $$
begin
  if new.position is null then
    new.position := coalesce((select max(position) + 1 from group_roles where group_id = new.group_id), 0);
  end if;
  return new;
end $$;
drop trigger if exists group_roles_position on group_roles;
create trigger group_roles_position before insert on group_roles for each row execute function set_new_role_position();

-- -1 for the owner, the position of their highest role otherwise, null when they hold no role.
create or replace function role_rank(gid uuid, uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when gm.role = 'founder' then -1
    else (select min(r.position) from group_roles r where r.group_id = gid and r.id = any(coalesce(gm.role_ids, '{}'))) end
  from group_members gm where gm.group_id = gid and gm.user_id = uid
$$;

create or replace function assert_role_below(gid uuid, actor uuid, rid uuid) returns void
language plpgsql stable security definer set search_path = public as $$
declare mine int := role_rank(gid, actor); pos int;
begin
  if mine is null or mine < 0 then return; end if;
  select position into pos from group_roles where id = rid and group_id = gid;
  if pos is not null and pos <= mine then raise exception 'That role is as high as or higher than your highest role'; end if;
end $$;

create or replace function assert_person_below(gid uuid, actor uuid, target uuid) returns void
language plpgsql stable security definer set search_path = public as $$
declare mine int := role_rank(gid, actor); theirs int := role_rank(gid, target);
begin
  if mine is null or mine < 0 or theirs is null then return; end if;
  if theirs <= mine then raise exception 'That person is ranked as high as or higher than you'; end if;
end $$;
revoke all on function role_rank(uuid, uuid), assert_role_below(uuid, uuid, uuid), assert_person_below(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function my_role_rank(gid uuid) returns int
language sql stable security definer set search_path = public as $$ select role_rank(gid, auth.uid()) $$;
grant execute on function my_role_rank(uuid) to authenticated;

create or replace function recalc_member_perms(gid uuid, uid uuid default null) returns void
language sql security definer set search_path = public as $$
  update group_members gm set
    perms = case when gm.role = 'founder' then '{}'::text[] else (select coalesce(array_agg(distinct x), '{}') from unnest(gm.extra_perms || coalesce((select array_agg(p) from group_roles r, unnest(r.perms) p where r.id = any(gm.role_ids) and r.group_id = gm.group_id), '{}')) x) end,
    role_color = (select r.color from group_roles r where r.id = any(gm.role_ids) and r.group_id = gm.group_id order by r.position limit 1),
    role_icon = (select r.icon from group_roles r where r.id = any(gm.role_ids) and r.group_id = gm.group_id order by r.position limit 1)
  where gm.group_id = gid and (uid is null or gm.user_id = uid);
$$;
revoke all on function recalc_member_perms(uuid, uuid) from public, anon, authenticated;

create or replace function update_role(rid uuid, rname text, rcolor text, rperms text[], rpickable boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare clean text[]; gid uuid; old text[];
begin
  select group_id, perms into gid, old from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  perform assert_role_below(gid, auth.uid(), rid);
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
  perform assert_role_below(gid, auth.uid(), rid);
  perform guard_admin_power(gid, old);
  update group_members set role_ids = array_remove(role_ids, rid) where group_id = gid and rid = any(role_ids);
  delete from group_roles where id = rid;
  update group_roles r set position = x.rn - 1 from (select id, row_number() over (order by position, created_at, id) rn from group_roles where group_id = gid) x where r.id = x.id;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_delete', null, rname);
end $$;

create or replace function set_role_hoist(rid uuid, show_separately boolean) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  perform assert_role_below(gid, auth.uid(), rid);
  update group_roles set hoist = show_separately where id = rid;
end $$;

create or replace function set_role_icon(rid uuid, new_icon text) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  perform assert_role_below(gid, auth.uid(), rid);
  if nullif(new_icon, '') is not null and new_icon !~ '^https://[^\s]+/storage/v1/object/public/media/[^\s]+$' then raise exception 'A role icon is a picture you upload'; end if;
  update group_roles set icon = nullif(new_icon, '') where id = rid;
  perform recalc_member_perms(gid);
end $$;

create or replace function set_member_roles(gid uuid, uid uuid, rids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare clean uuid[]; given text[]; old uuid[]; rid uuid;
begin
  if not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  select role_ids into old from group_members where group_id = gid and user_id = uid;
  if not found then raise exception 'That person is not in this group'; end if;
  old := coalesce(old, '{}');
  select coalesce(array_agg(r.id order by array_position(coalesce(rids, '{}'), r.id)), '{}') into clean from group_roles r where r.group_id = gid and r.id = any(coalesce(rids, '{}'));
  select coalesce(array_agg(distinct p), '{}') into given from group_roles r, unnest(r.perms) p where r.id = any(clean);
  perform guard_admin_power(gid, given, uid);
  if uid <> auth.uid() then perform assert_person_below(gid, auth.uid(), uid); end if;
  for rid in select x from (select unnest(old) x union select unnest(clean) x) u where (x = any(old)) <> (x = any(clean)) loop
    perform assert_role_below(gid, auth.uid(), rid);
  end loop;
  update group_members set role_ids = clean where group_id = gid and user_id = uid;
  perform recalc_member_perms(gid, uid);
end $$;

-- Save a new order for all the group's roles, highest first.
create or replace function reorder_roles(gid uuid, ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare mine int; fixed uuid[]; total int;
begin
  if not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  select count(*) into total from group_roles where group_id = gid;
  if coalesce(array_length(ids, 1), 0) <> total or (select count(distinct x) from unnest(ids) x where x in (select id from group_roles where group_id = gid)) <> total then
    raise exception 'The new order must list every role once';
  end if;
  mine := role_rank(gid, auth.uid());
  if mine is not null and mine >= 0 then
    select coalesce(array_agg(id order by position, created_at, id), '{}') into fixed from group_roles where group_id = gid and position <= mine;
    if ids[1:coalesce(array_length(fixed, 1), 0)] is distinct from fixed then raise exception 'You cannot move roles at or above your own highest role'; end if;
  end if;
  update group_roles r set position = o.n - 1 from unnest(ids) with ordinality as o(id, n) where r.id = o.id and r.group_id = gid;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_edit', null, 'role order');
end $$;
grant execute on function reorder_roles(uuid, uuid[]) to authenticated;

-- Moderation follows the order too
create or replace function kick_member(gid uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not (is_group_admin(gid) or has_perm(gid, 'members')) then raise exception 'You need the Manage members power to do that'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then raise exception 'That person cannot be removed'; end if;
  perform assert_person_below(gid, auth.uid(), uid);
  perform audit_add(gid, 'kick', uid, '');
  delete from group_members where group_id = gid and user_id = uid;
end $$;

create or replace function do_ban(gid uuid, uid uuid, why text, actor uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then raise exception 'That person cannot be banned'; end if;
  perform assert_person_below(gid, actor, uid);
  insert into group_bans(group_id, user_id, by_user, reason) values (gid, uid, actor, left(btrim(coalesce(why, '')), 200))
    on conflict (group_id, user_id) do update set reason = excluded.reason, by_user = excluded.by_user, created_at = now();
  delete from group_members where group_id = gid and user_id = uid;
  perform audit_add(gid, 'ban', uid, left(coalesce(why, ''), 200));
end $$;
revoke all on function do_ban(uuid, uuid, text, uuid) from public, anon, authenticated;

create or replace function timeout_member(gid uuid, uid uuid, minutes int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_group_member(gid) and has_perm(gid, 'members')) then raise exception 'You need the members permission'; end if;
  if uid = auth.uid() then raise exception 'You cannot time yourself out'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then
    raise exception 'That person cannot be timed out';
  end if;
  perform assert_person_below(gid, auth.uid(), uid);
  if minutes is null or minutes <= 0 then
    update group_members set timeout_until = null where group_id = gid and user_id = uid;
  else
    update group_members set timeout_until = now() + make_interval(mins => least(minutes, 40320)) where group_id = gid and user_id = uid;
  end if;
end $$;

-- ───────────── Close a direct message ─────────────
-- Closing only hides the chat from your list. Nothing is deleted, and it comes back when either of you writes again.
create table if not exists dm_hidden (
  user_id uuid not null references profiles(id) on delete cascade,
  dm_id uuid not null references dms(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, dm_id)
);
alter table dm_hidden enable row level security;
drop policy if exists "dm_hidden own" on dm_hidden;
create policy "dm_hidden own" on dm_hidden for select to authenticated using (user_id = auth.uid());

create or replace function close_dm(did uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from dms where id = did and auth.uid() in (user_a, user_b)) then raise exception 'That is not your chat'; end if;
  insert into dm_hidden(user_id, dm_id) values (auth.uid(), did) on conflict do nothing;
end $$;

create or replace function reopen_dm(did uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  delete from dm_hidden where dm_id = did and user_id = auth.uid();
end $$;

create or replace function reopen_dm_on_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.dm_id is not null then delete from dm_hidden where dm_id = new.dm_id; end if;
  return new;
end $$;
drop trigger if exists messages_reopen_dm on messages;
create trigger messages_reopen_dm after insert on messages for each row when (new.dm_id is not null) execute function reopen_dm_on_message();

grant execute on function close_dm(uuid), reopen_dm(uuid) to authenticated;
notify pgrst, 'reload schema';
