-- Update 40: roles. A role is a name, a colour and a set of powers; give it to members instead of ticking boxes person by person.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v39.sql.
create table if not exists group_roles (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  color text not null default '#7c8cff' check (color ~ '^#[0-9a-fA-F]{6}$'),
  perms text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists group_roles_group on group_roles (group_id, created_at);
alter table group_roles enable row level security;
drop policy if exists "roles read" on group_roles;
create policy "roles read" on group_roles for select to authenticated using (is_group_member(group_id));

-- perms stays the power a person ends up with (so every existing check keeps working);
-- extra_perms is what the founder ticked for them personally, role_ids the roles they hold.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_name = 'group_members' and column_name = 'extra_perms') then
    alter table group_members add column extra_perms text[] not null default '{}';
    update group_members set extra_perms = perms where role = 'member';  -- first run only: existing ticks become personal ticks
  end if;
end $$;
alter table group_members add column if not exists role_ids uuid[] not null default '{}';
alter table group_members add column if not exists role_color text;

create or replace function recalc_member_perms(gid uuid, uid uuid default null) returns void
language sql security definer set search_path = public as $$
  update group_members gm set
    perms = (select coalesce(array_agg(distinct x), '{}') from unnest(gm.extra_perms || coalesce((select array_agg(p) from group_roles r, unnest(r.perms) p where r.id = any(gm.role_ids) and r.group_id = gm.group_id), '{}')) x),
    role_color = (select r.color from group_roles r where r.id = any(gm.role_ids) and r.group_id = gm.group_id order by array_position(gm.role_ids, r.id) limit 1)
  where gm.group_id = gid and (uid is null or gm.user_id = uid) and gm.role = 'member';
$$;
revoke all on function recalc_member_perms(uuid, uuid) from public, anon, authenticated;

create or replace function set_member_perms(gid uuid, uid uuid, new_perms text[]) returns void
language plpgsql security definer set search_path = public as $$
declare clean text[];
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can change permissions'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then
    raise exception 'That person is not a regular member of this group';
  end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(new_perms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize');
  update group_members set extra_perms = clean where group_id = gid and user_id = uid;
  perform recalc_member_perms(gid, uid);
end $$;

create or replace function create_role(gid uuid, rname text, rcolor text, rperms text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare clean text[]; rid uuid;
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  perform hit('role', 30, interval '1 hour');
  if (select count(*) from group_roles where group_id = gid) >= 20 then raise exception 'A group can have up to 20 roles'; end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(rperms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize');
  insert into group_roles(group_id, name, color, perms) values (gid, btrim(rname), coalesce(rcolor, '#7c8cff'), clean) returning id into rid;
  perform audit_add(gid, 'role_new', null, btrim(rname));
  return rid;
end $$;

create or replace function update_role(rid uuid, rname text, rcolor text, rperms text[]) returns void
language plpgsql security definer set search_path = public as $$
declare clean text[]; gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(rperms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize');
  update group_roles set name = btrim(rname), color = coalesce(rcolor, color), perms = clean where id = rid;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_edit', null, btrim(rname));
end $$;

create or replace function delete_role(rid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid; rname text;
begin
  select group_id, name into gid, rname from group_roles where id = rid;
  if gid is null or not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  update group_members set role_ids = array_remove(role_ids, rid) where group_id = gid and rid = any(role_ids);
  delete from group_roles where id = rid;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_delete', null, rname);
end $$;

create or replace function set_member_roles(gid uuid, uid uuid, rids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare clean uuid[];
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can give roles'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then
    raise exception 'That person is not a regular member of this group';
  end if;
  select coalesce(array_agg(r.id order by array_position(coalesce(rids, '{}'), r.id)), '{}') into clean from group_roles r where r.group_id = gid and r.id = any(coalesce(rids, '{}'));
  update group_members set role_ids = clean where group_id = gid and user_id = uid;
  perform recalc_member_perms(gid, uid);
end $$;

-- when someone becomes the founder, their roles and personal ticks no longer matter
create or replace function clear_perms_on_founder() returns trigger
language plpgsql as $$
begin
  if new.role = 'founder' then new.perms := '{}'; new.extra_perms := '{}'; new.role_ids := '{}'; new.role_color := null; end if;
  return new;
end $$;

grant execute on function create_role(uuid, text, text, text[]), update_role(uuid, text, text, text[]), delete_role(uuid), set_member_roles(uuid, uuid, uuid[]) to authenticated;
