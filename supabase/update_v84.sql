-- update_v84: group badges can use a picture you upload. Safe to run again. Run on top of update_v83.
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

insert into changelog_posts (title, body)
select 'Group badges on your card', E'- Group badges now have their own spot on your profile card, apart from your other badges.\\n- Groups can upload a picture for their badge.\\n- Pick which group badges to wear right on the card when you edit your profile.\\n- Profile cards in a group now list the roles that person has.\\n- Drag chats into your own categories, and the close button on chats works again.'
where not exists (select 1 from changelog_posts where title = 'Group badges on your card');
notify pgrst, 'reload schema';
