-- v67: more staff tools over groups and people: group details, rename, reset branding, transfer ownership, reset invites,
-- remove channels, private staff notes, forced username reset, and a list of the newest accounts. Every action is logged.

create table if not exists admin_notes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('user', 'group')),
  target uuid not null,
  note text not null check (char_length(btrim(note)) between 1 and 1000),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists admin_notes_target on admin_notes (kind, target, created_at desc);
alter table admin_notes enable row level security; -- no policies: only the functions below can read or write

create or replace function admin_note_add(k text, tid uuid, txt text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  if k not in ('user', 'group') then raise exception 'Unknown kind'; end if;
  perform hit('admin_note', 60, interval '1 hour');
  insert into admin_notes(kind, target, note, created_by) values (k, tid, btrim(txt), auth.uid());
  perform log_admin('note_add', tid::text, k);
end $$;

create or replace function admin_notes_list(k text, tid uuid) returns table (id uuid, note text, by_name text, created_at timestamptz, mine boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  return query select n.id, n.note, coalesce(p.display_name, p.username, 'Staff'), n.created_at, n.created_by = auth.uid()
    from admin_notes n left join profiles p on p.id = n.created_by where n.kind = k and n.target = tid order by n.created_at desc limit 50;
end $$;

create or replace function admin_note_delete(nid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  delete from admin_notes where id = nid and (created_by = auth.uid() or is_platform_owner());
end $$;

create or replace function admin_group_detail(gid uuid) returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare g groups%rowtype;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  select * into g from groups where id = gid;
  if g.id is null then raise exception 'That group does not exist'; end if;
  return jsonb_build_object(
    'name', g.name, 'description', coalesce(g.description, ''), 'created_at', g.created_at, 'frozen_at', g.frozen_at,
    'has_icon', g.icon_url is not null, 'has_banner', g.banner_url is not null,
    'members', (select count(*) from group_members m join profiles p on p.id = m.user_id where m.group_id = gid and not p.is_bot and not p.is_webhook),
    'channels', (select count(*) from channels c where c.group_id = gid),
    'messages', (select count(*) from messages m join channels c on c.id = m.channel_id where c.group_id = gid),
    'messages_7d', (select count(*) from messages m join channels c on c.id = m.channel_id where c.group_id = gid and m.created_at > now() - interval '7 days'),
    'roles', (select count(*) from group_roles r where r.group_id = gid),
    'webhooks', (select count(*) from group_webhooks w where w.group_id = gid),
    'bots', (select count(*) from group_members m join profiles p on p.id = m.user_id where m.group_id = gid and p.is_bot and not p.is_webhook),
    'tools', coalesce(g.tools, '{}'),
    'owner', (select jsonb_build_object('id', p.id, 'username', p.username, 'name', p.display_name) from group_members m join profiles p on p.id = m.user_id where m.group_id = gid and m.role = 'founder' limit 1));
end $$;

create or replace function admin_group_channels(gid uuid) returns table (id uuid, name text, kind text)
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  return query select c.id, c.name, coalesce(c.kind, 'text') from channels c where c.group_id = gid and c.parent_id is null order by c.position nulls last, c.created_at limit 100;
end $$;

create or replace function admin_rename_group(gid uuid, new_name text, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare old text;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  new_name := btrim(coalesce(new_name, ''));
  if char_length(new_name) < 1 or char_length(new_name) > 40 then raise exception 'Names are 1 to 40 characters'; end if;
  select name into old from groups where id = gid;
  if old is null then raise exception 'That group does not exist'; end if;
  update groups set name = new_name where id = gid;
  perform log_admin('rename_group', gid::text, old || ' to ' || new_name || ' · ' || coalesce(why, ''));
end $$;

-- Removes a picture, banner, description, rules or welcome text that break the rules. Members and messages are untouched.
create or replace function admin_reset_group_branding(gid uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  update groups set icon_url = null, banner_url = null, description = null, rules = null, welcome = null where id = gid;
  if not found then raise exception 'That group does not exist'; end if;
  perform log_admin('reset_group_branding', gid::text, why);
end $$;

create or replace function admin_transfer_group(gid uuid, new_owner uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare old uuid;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  select user_id into old from group_members where group_id = gid and role = 'founder';
  if not exists (select 1 from group_members m join profiles p on p.id = m.user_id where m.group_id = gid and m.user_id = new_owner and not p.is_bot and not p.is_webhook) then
    raise exception 'The new owner must be a person already in the group';
  end if;
  if old = new_owner then raise exception 'They already own this group'; end if;
  update group_members set role = 'member' where group_id = gid and user_id = old;
  update group_members set role = 'founder', role_ids = role_ids where group_id = gid and user_id = new_owner;
  perform recalc_member_perms(gid);
  perform log_admin('transfer_group', gid::text, coalesce(old::text, '') || ' to ' || new_owner || ' · ' || coalesce(why, ''));
end $$;

create or replace function protect_group_fields() returns trigger
language plpgsql as $$
begin
  if new.invite_code is distinct from old.invite_code and not is_group_founder(old.id) and auth.uid() is not null
     and coalesce(current_setting('nook.admin', true), '') <> '1' then
    new.invite_code := old.invite_code;
  end if;
  return new;
end $$;

create or replace function admin_reset_invites(gid uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  perform set_config('nook.admin', '1', true);
  update groups set invite_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) where id = gid;
  if not found then raise exception 'That group does not exist'; end if;
  perform log_admin('reset_invites', gid::text, why);
end $$;

create or replace function admin_delete_channel(cid uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare cname text; gid uuid; n int;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  select name, group_id into cname, gid from channels where id = cid;
  if gid is null then raise exception 'That channel does not exist'; end if;
  select count(*) into n from channels where group_id = gid and parent_id is null;
  if n <= 1 then raise exception 'A group needs at least one channel'; end if;
  delete from channels where id = cid;
  perform log_admin('delete_channel', cid::text, cname || ' · ' || coalesce(why, ''));
end $$;

-- Puts a rule-breaking username back to a neutral one. They can pick another.
create or replace function admin_reset_username(uid uuid, why text default null) returns text
language plpgsql security definer set search_path = public as $$
declare nu text;
begin
  perform admin_guard_target(uid);
  nu := 'user_' || substr(replace(uid::text, '-', ''), 1, 8);
  perform set_config('nook.admin', '1', true);
  update profiles set username = nu, display_name = nu where id = uid and not is_bot;
  if not found then raise exception 'That account cannot be renamed here'; end if;
  perform log_admin('reset_username', uid::text, nu || ' · ' || coalesce(why, ''));
  return nu;
end $$;

create or replace function admin_recent_signups(n integer default 20) returns table (id uuid, username text, display_name text, created_at timestamptz, badges text[], banned_at timestamptz, ban_reason text, reports_against bigint, muted_until timestamptz, is_bot boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  return query select p.id, p.username, p.display_name, p.created_at, p.badges, p.banned_at, p.ban_reason,
      (select count(*) from reports r where r.reported_user = p.id), p.muted_until, p.is_bot
    from profiles p where not p.is_bot and not p.is_webhook order by p.created_at desc limit least(greatest(n, 1), 50);
end $$;
grant execute on function admin_note_add(text, uuid, text), admin_notes_list(text, uuid), admin_note_delete(uuid), admin_group_detail(uuid), admin_group_channels(uuid),
  admin_rename_group(uuid, text, text), admin_reset_group_branding(uuid, text), admin_transfer_group(uuid, uuid, text), admin_reset_invites(uuid, text),
  admin_delete_channel(uuid, text), admin_reset_username(uuid, text), admin_recent_signups(integer) to authenticated;
notify pgrst, 'reload schema';
