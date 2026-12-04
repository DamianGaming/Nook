-- update_v83: DM categories and group badges. Safe to run again.
-- Run on top of update_v82.

-- ───────────── Your own DM categories ─────────────
create table if not exists dm_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  position int not null default 0,
  collapsed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists dm_categories_user on dm_categories(user_id);
create table if not exists dm_category_items (
  user_id uuid not null references profiles(id) on delete cascade,
  dm_id uuid not null references dms(id) on delete cascade,
  category_id uuid not null references dm_categories(id) on delete cascade,
  primary key (user_id, dm_id)
);
alter table dm_categories enable row level security;
alter table dm_category_items enable row level security;
drop policy if exists "dm_categories own" on dm_categories;
create policy "dm_categories own" on dm_categories for select to authenticated using (user_id = auth.uid());
drop policy if exists "dm_category_items own" on dm_category_items;
create policy "dm_category_items own" on dm_category_items for select to authenticated using (user_id = auth.uid());

create or replace function create_dm_category(cname text) returns uuid
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(cname, '')); nid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if char_length(n) < 1 or char_length(n) > 24 then raise exception 'Names are 1 to 24 characters'; end if;
  if (select count(*) from dm_categories where user_id = auth.uid()) >= 20 then raise exception 'You can have up to 20 categories'; end if;
  insert into dm_categories(user_id, name, position)
    values (auth.uid(), n, coalesce((select max(position) + 1 from dm_categories where user_id = auth.uid()), 0)) returning id into nid;
  return nid;
end $$;

create or replace function rename_dm_category(cid uuid, cname text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(cname, ''));
begin
  if char_length(n) < 1 or char_length(n) > 24 then raise exception 'Names are 1 to 24 characters'; end if;
  update dm_categories set name = n where id = cid and user_id = auth.uid();
  if not found then raise exception 'That category is not yours'; end if;
end $$;

create or replace function delete_dm_category(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from dm_categories where id = cid and user_id = auth.uid();
  if not found then raise exception 'That category is not yours'; end if;
end $$;

create or replace function set_dm_category_collapsed(cid uuid, c boolean) returns void
language sql security definer set search_path = public as $$
  update dm_categories set collapsed = coalesce(c, false) where id = cid and user_id = auth.uid();
$$;

create or replace function reorder_dm_categories(ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update dm_categories c set position = x.i - 1
    from unnest(ids) with ordinality as x(id, i) where c.id = x.id and c.user_id = auth.uid();
end $$;

-- Put a chat in one of your categories, or pass null to take it out.
create or replace function move_dm_to_category(did uuid, cid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from dms where id = did and auth.uid() in (user_a, user_b)) then raise exception 'That is not your chat'; end if;
  if cid is null then
    delete from dm_category_items where user_id = auth.uid() and dm_id = did;
    return;
  end if;
  if not exists (select 1 from dm_categories where id = cid and user_id = auth.uid()) then raise exception 'That category is not yours'; end if;
  insert into dm_category_items(user_id, dm_id, category_id) values (auth.uid(), did, cid)
    on conflict (user_id, dm_id) do update set category_id = excluded.category_id;
end $$;

-- ───────────── Group badges ─────────────
-- A group can offer one badge. Members choose whether to wear it on their profile (up to 3 group badges).
alter table groups add column if not exists badge_label text;
alter table groups add column if not exists badge_color text;
alter table groups add column if not exists badge_on boolean not null default false;
alter table groups drop constraint if exists groups_badge_label_check;
alter table groups add constraint groups_badge_label_check check (badge_label is null or char_length(badge_label) between 1 and 24);
alter table groups drop constraint if exists groups_badge_color_check;
alter table groups add constraint groups_badge_color_check check (badge_color is null or badge_color ~ '^#[0-9a-fA-F]{6}$');

create table if not exists profile_group_badges (
  user_id uuid not null references profiles(id) on delete cascade,
  group_id uuid not null references groups(id) on delete cascade,
  position int not null default 0,
  primary key (user_id, group_id)
);
alter table profile_group_badges enable row level security;
drop policy if exists "pgb own" on profile_group_badges;
create policy "pgb own" on profile_group_badges for select to authenticated using (user_id = auth.uid());

-- Choose which group badges you wear, in order. Only groups you are in that offer a badge count.
create or replace function set_my_group_badges(gids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare picked uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select coalesce(array_agg(g order by i), '{}') into picked
    from (select distinct on (x.g) x.g, x.i from unnest(coalesce(gids, '{}')) with ordinality as x(g, i) order by x.g, x.i) d
    where exists (select 1 from groups gr join group_members m on m.group_id = gr.id
                  where gr.id = d.g and gr.badge_on and m.user_id = auth.uid());
  if coalesce(array_length(picked, 1), 0) > 3 then raise exception 'You can wear up to 3 group badges'; end if;
  delete from profile_group_badges where user_id = auth.uid();
  insert into profile_group_badges(user_id, group_id, position)
    select auth.uid(), g, i - 1 from unnest(picked) with ordinality as x(g, i);
end $$;

-- (group_badges_of and set_group_badge are defined below, with picture support)

-- ───────────── Update notes from Nook ─────────────
-- Everyone gets these from the official Nook account the next time they open the app (nook_send_updates).
insert into changelog_posts (title, body)
select 'Roles have an order, and you can close chats', E'- Roles are ordered, highest first, like Discord. Move them up and down in group settings; moderation follows the order.\n- Close a chat to hide it from your list. It comes back when someone writes again.\n- Nook and bot chats no longer show the encryption notice.'
where not exists (select 1 from changelog_posts where title = 'Roles have an order, and you can close chats');
insert into changelog_posts (title, body)
select 'DM categories and group badges', E'- Sort your chats into your own categories. Right-click a chat to move it.\n- Groups can offer a badge. Wear up to three on your profile.\n- Drag your profile badges to reorder them, and hover one to hide it.\n- Fixed the announcement bar pushing the app sideways, and tidied the profile banner, channel picker and admin Settings page.'
where not exists (select 1 from changelog_posts where title = 'DM categories and group badges');


alter table groups add column if not exists badge_icon text;
alter table groups drop constraint if exists groups_badge_icon_ok;
alter table groups add constraint groups_badge_icon_ok check (badge_icon is null or (char_length(badge_icon) <= 500 and badge_icon ~ '^https://[^\s]+/storage/v1/object/public/media/[^\s]+$'));

drop function if exists set_group_badge(uuid, boolean, text, text);
create or replace function set_group_badge(gid uuid, enabled boolean, blabel text, bcolor text, bicon text default null) returns void
language plpgsql security definer set search_path = public as $$
declare l text := nullif(btrim(coalesce(blabel, '')), ''); ic text := nullif(btrim(coalesce(bicon, '')), '');
begin
  if not has_perm(gid, 'customize') then raise exception 'You need the Customize permission'; end if;
  if enabled and l is null then raise exception 'Give the badge a name'; end if;
  if l is not null and char_length(l) > 24 then raise exception 'Badge names are up to 24 characters'; end if;
  if bcolor is not null and bcolor !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Pick a valid colour'; end if;
  if ic is not null and ic !~ '^https://[^\s]+/storage/v1/object/public/media/[^\s]+$' then raise exception 'A badge icon is a picture you upload'; end if;
  update groups set badge_on = coalesce(enabled, false), badge_label = l, badge_color = bcolor, badge_icon = ic where id = gid;
  if not coalesce(enabled, false) then delete from profile_group_badges where group_id = gid; end if;
  perform audit_add(gid, 'group_badge', null, case when enabled then 'Group badge set to ' || l else 'Group badge turned off' end);
end $$;

drop function if exists group_badges_of(uuid[]);
create or replace function group_badges_of(uids uuid[])
returns table(user_id uuid, group_id uuid, group_name text, label text, color text, pos int, icon text)
language sql security definer stable set search_path = public as $$
  select b.user_id, g.id, g.name, g.badge_label, coalesce(g.badge_color, '#7c8cff'), b.position, g.badge_icon
    from profile_group_badges b
    join groups g on g.id = b.group_id and g.badge_on
    join group_members m on m.group_id = g.id and m.user_id = b.user_id
   where b.user_id = any(uids)
   order by b.user_id, b.position;
$$;
grant execute on function set_group_badge(uuid, boolean, text, text, text), group_badges_of(uuid[]) to authenticated;


grant execute on function create_dm_category(text), rename_dm_category(uuid, text), delete_dm_category(uuid),
  set_dm_category_collapsed(uuid, boolean), reorder_dm_categories(uuid[]), move_dm_to_category(uuid, uuid),
  set_my_group_badges(uuid[]) to authenticated;
notify pgrst, 'reload schema';
