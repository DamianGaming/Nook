-- Update 42: group templates and "pick your roles" onboarding.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v41.sql.
alter table group_roles add column if not exists pickable boolean not null default false;
alter table group_roles drop constraint if exists group_roles_pickable_no_powers;
alter table group_roles add constraint group_roles_pickable_no_powers check (not pickable or perms = '{}');

-- create_role and update_role gain "pickable" (anyone may take or drop it themselves; only roles with no powers qualify)
drop function if exists create_role(uuid, text, text, text[]);
drop function if exists update_role(uuid, text, text, text[]);

create or replace function create_role(gid uuid, rname text, rcolor text, rperms text[], rpickable boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare clean text[]; rid uuid;
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  perform hit('role', 30, interval '1 hour');
  if (select count(*) from group_roles where group_id = gid) >= 20 then raise exception 'A group can have up to 20 roles'; end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(rperms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize');
  if coalesce(rpickable, false) and clean <> '{}' then raise exception 'A role people can pick for themselves cannot have powers'; end if;
  insert into group_roles(group_id, name, color, perms, pickable) values (gid, btrim(rname), coalesce(rcolor, '#7c8cff'), clean, coalesce(rpickable, false)) returning id into rid;
  perform audit_add(gid, 'role_new', null, btrim(rname));
  return rid;
end $$;

create or replace function update_role(rid uuid, rname text, rcolor text, rperms text[], rpickable boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare clean text[]; gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(rperms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize');
  if coalesce(rpickable, false) and clean <> '{}' then raise exception 'A role people can pick for themselves cannot have powers'; end if;
  update group_roles set name = btrim(rname), color = coalesce(rcolor, color), perms = clean, pickable = coalesce(rpickable, false) where id = rid;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_edit', null, btrim(rname));
end $$;
grant execute on function create_role(uuid, text, text, text[], boolean), update_role(uuid, text, text, text[], boolean) to authenticated;

-- A member chooses which pickable roles they hold. Roles the founder gave them by hand are left alone.
create or replace function pick_my_roles(gid uuid, rids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare keep uuid[]; chosen uuid[];
begin
  if auth.uid() is null or not exists (select 1 from group_members where group_id = gid and user_id = auth.uid() and role = 'member') then
    raise exception 'You are not a regular member of this group';
  end if;
  perform hit('pick_roles', 30, interval '1 hour');
  select coalesce(array_agg(r.id), '{}') into chosen from group_roles r where r.group_id = gid and r.pickable and r.id = any(coalesce(rids, '{}'));
  select coalesce(array_agg(x), '{}') into keep from group_members gm, unnest(gm.role_ids) x
    where gm.group_id = gid and gm.user_id = auth.uid() and not exists (select 1 from group_roles r where r.id = x and r.pickable);
  update group_members set role_ids = keep || chosen where group_id = gid and user_id = auth.uid();
  perform recalc_member_perms(gid, auth.uid());
end $$;
grant execute on function pick_my_roles(uuid, uuid[]) to authenticated;

-- Templates: channels, roles and a welcome message for a brand-new group (founder only, group must still be untouched).
create or replace function apply_group_template(gid uuid, tpl text) returns void
language plpgsql security definer set search_path = public as $$
declare cat0 uuid; cat uuid; i int := 0; spec jsonb; grp jsonb; ch text; roles jsonb;
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can do that'; end if;
  if (select count(*) from channels where group_id = gid) > 1 or exists (select 1 from messages m join channels c on c.id = m.channel_id where c.group_id = gid) then
    raise exception 'Templates only work on a group that has not been set up yet';
  end if;
  spec := case tpl
    when 'friends' then '{"cats":[{"n":"Hangout","c":["general","memes","media"]},{"n":"Plans","c":["ideas","events"]}],"roles":[],"w":"Welcome! This is our space to hang out. Say hi in #general."}'
    when 'study' then '{"cats":[{"n":"Study","c":["general","homework-help","resources","exam-prep"]},{"n":"Social","c":["off-topic","memes"]}],"roles":[{"n":"Helper","c":"#7be0a0","p":[],"pick":true},{"n":"Moderator","c":"#ff8fb1","p":["messages","members"],"pick":false}],"w":"Welcome to the study group. Ask questions in #homework-help and share useful links in #resources."}'
    when 'gaming' then '{"cats":[{"n":"Lobby","c":["general","looking-for-group","clips"]},{"n":"Games","c":["minecraft","shooters","party-games"]}],"roles":[{"n":"Minecraft","c":"#7be0a0","p":[],"pick":true},{"n":"Shooters","c":"#ff6b8a","p":[],"pick":true},{"n":"Party games","c":"#ffd36b","p":[],"pick":true},{"n":"Moderator","c":"#ff8fb1","p":["messages","members"],"pick":false}],"w":"Welcome, gamer. Pick the games you play and find people in #looking-for-group."}'
    when 'community' then '{"cats":[{"n":"Start here","c":["announcements","introductions"]},{"n":"Community","c":["general","questions","showcase","off-topic"]}],"roles":[{"n":"Moderator","c":"#ff8fb1","p":["messages","members","invites"],"pick":false},{"n":"Updates","c":"#6fb7ff","p":[],"pick":true}],"w":"Welcome! Introduce yourself in #introductions and read #announcements for news."}'
    else null end;
  if spec is null then raise exception 'Unknown template'; end if;
  select id into cat0 from categories where group_id = gid order by position limit 1;
  delete from channels where group_id = gid;
  for grp in select * from jsonb_array_elements(spec -> 'cats') loop
    if i = 0 and cat0 is not null then update categories set name = grp ->> 'n', position = 0 where id = cat0; cat := cat0;
    else insert into categories(group_id, name, position) values (gid, grp ->> 'n', i) returning id into cat; end if;
    declare j int := 0; begin
      for ch in select jsonb_array_elements_text(grp -> 'c') loop
        insert into channels(group_id, category_id, name, position) values (gid, cat, ch, j);
        j := j + 1;
      end loop;
    end;
    i := i + 1;
  end loop;
  for roles in select * from jsonb_array_elements(spec -> 'roles') loop
    insert into group_roles(group_id, name, color, perms, pickable)
      values (gid, roles ->> 'n', roles ->> 'c', coalesce(array(select jsonb_array_elements_text(roles -> 'p')), '{}'), (roles ->> 'pick')::boolean);
  end loop;
  update groups set welcome = spec ->> 'w' where id = gid and coalesce(welcome, '') = '';
  perform audit_add(gid, 'template', null, tpl);
end $$;
grant execute on function apply_group_template(uuid, text) to authenticated;
