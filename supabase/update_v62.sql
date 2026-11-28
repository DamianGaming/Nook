-- v62: group tools. An admin switches tools on for a group (Tasks, Notes); nothing shows until they do.
alter table groups add column if not exists tools text[] not null default '{}';

create table if not exists group_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  kind text not null check (kind in ('task', 'note')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  done boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists group_items_group on group_items (group_id, kind, created_at);
alter table group_items enable row level security;
drop policy if exists "items read" on group_items;
create policy "items read" on group_items for select to authenticated using (is_group_member(group_id));

create or replace function can_manage_tools(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_group_founder(gid) or has_perm(gid, 'customize')
$$;
grant execute on function can_manage_tools(uuid) to authenticated;

create or replace function set_group_tools(gid uuid, t text[]) returns void
language plpgsql security definer set search_path = public as $$
declare clean text[];
begin
  if auth.uid() is null or not can_manage_tools(gid) then raise exception 'Not allowed'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into clean from unnest(coalesce(t, '{}')) x where x in ('tasks', 'notes');
  update groups set tools = clean where id = gid;
end $$;

-- Which kind of item each tool needs switched on.
create or replace function item_add(gid uuid, k text, text_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare iid uuid; have text[];
begin
  if auth.uid() is null or not is_group_member(gid) then raise exception 'You are not in that group'; end if;
  perform hit('item', 60, interval '1 minute');
  if k not in ('task', 'note') then raise exception 'Unknown item'; end if;
  select tools into have from groups where id = gid;
  if not ((k = 'task' and 'tasks' = any(have)) or (k = 'note' and 'notes' = any(have))) then
    raise exception 'That tool is not switched on for this group';
  end if;
  if text_body is null or btrim(text_body) = '' or char_length(text_body) > 2000 then raise exception 'Write something (up to 2000 characters)'; end if;
  if (select count(*) from group_items where group_id = gid and kind = k) >= 200 then raise exception 'This list is full. Remove some first.'; end if;
  insert into group_items(group_id, kind, body, created_by) values (gid, k, btrim(text_body), auth.uid()) returning id into iid;
  return iid;
end $$;

create or replace function item_set_done(iid uuid, d boolean) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_items where id = iid and kind = 'task';
  if gid is null or not is_group_member(gid) then raise exception 'Not allowed'; end if;
  update group_items set done = d where id = iid;
end $$;

-- The person who wrote it, or someone who manages tools, can remove it.
create or replace function item_delete(iid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid; own uuid;
begin
  select group_id, created_by into gid, own from group_items where id = iid;
  if gid is null or not is_group_member(gid) then raise exception 'Not allowed'; end if;
  if own is distinct from auth.uid() and not can_manage_tools(gid) then raise exception 'Only the author or an admin can remove this'; end if;
  delete from group_items where id = iid;
end $$;
grant execute on function set_group_tools(uuid, text[]), item_add(uuid, text, text), item_set_done(uuid, boolean), item_delete(uuid) to authenticated;
notify pgrst, 'reload schema';
