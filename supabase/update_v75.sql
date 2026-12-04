-- v75: a group can have as many roles as it needs (up to 250, a safety limit, instead of 20),
-- and a structure import brings over up to 250 roles. Safe to run more than once.

create or replace function create_role(gid uuid, rname text, rcolor text, rperms text[], rpickable boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare clean text[]; rid uuid;
begin
  if not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  perform hit('role', 200, interval '1 hour');
  if (select count(*) from group_roles where group_id = gid) >= 250 then raise exception 'A group can have up to 250 roles'; end if;
  clean := clean_group_perms(rperms);
  perform guard_admin_power(gid, clean);
  if coalesce(rpickable, false) and clean <> '{}' then raise exception 'A role people can pick for themselves cannot have powers'; end if;
  insert into group_roles(group_id, name, color, perms, pickable) values (gid, btrim(rname), coalesce(rcolor, '#7c8cff'), clean, coalesce(rpickable, false)) returning id into rid;
  perform audit_add(gid, 'role_new', null, btrim(rname));
  return rid;
end $$;


create or replace function apply_group_spec(gid uuid, spec jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  cat0 uuid; cat uuid; i int := 0; j int; grp jsonb; ch jsonb; r jsonb; nm text; col text; ncat int; nch int := 0; nrole int := 0;
  cname text; ctopic text; ckind text; cslow int; cro boolean; perms text[];
  valid constant text[] := array['channels','customize','emoji','invites','events','webhooks','bots','messages','pin','purge','history','announce','forum','music','members','timeout','audit','insights','automod','roles','admin'];
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can do that'; end if;
  if (select count(*) from channels where group_id = gid) > 1 or exists (select 1 from messages m join channels c on c.id = m.channel_id where c.group_id = gid) then
    raise exception 'You can only import into a group that has not been set up yet';
  end if;
  if jsonb_typeof(spec) <> 'object' or jsonb_typeof(spec -> 'cats') <> 'array' then raise exception 'That file does not look like a group structure'; end if;
  ncat := jsonb_array_length(spec -> 'cats');
  if ncat = 0 or ncat > 20 then raise exception 'A structure needs between 1 and 20 categories'; end if;
  select id into cat0 from categories where group_id = gid order by position limit 1;
  delete from channels where group_id = gid;
  for grp in select * from jsonb_array_elements(spec -> 'cats') loop
    nm := left(btrim(coalesce(grp ->> 'n', 'Channels')), 40);
    if nm = '' then nm := 'Channels'; end if;
    if i = 0 and cat0 is not null then update categories set name = nm, position = 0 where id = cat0; cat := cat0;
    else insert into categories(group_id, name, position) values (gid, nm, i) returning id into cat; end if;
    j := 0;
    if jsonb_typeof(grp -> 'c') = 'array' then
      for ch in select * from jsonb_array_elements(grp -> 'c') loop
        if jsonb_typeof(ch) = 'string' then
          cname := ch #>> '{}'; ctopic := ''; ckind := 'text'; cslow := 0; cro := false;
        elsif jsonb_typeof(ch) = 'object' then
          cname := coalesce(ch ->> 'n', ''); ctopic := left(coalesce(ch ->> 't', ''), 120);
          ckind := case when ch ->> 'k' in ('announcement', 'forum') then ch ->> 'k' else 'text' end;
          cslow := case when coalesce(ch ->> 's', '') ~ '^[0-9]{1,5}$' then least((ch ->> 's')::int, 21600) else 0 end;
          cro := coalesce(ch ->> 'r', '') in ('true', 't', '1');
        else continue; end if;
        cname := left(regexp_replace(lower(btrim(cname)), '[^a-z0-9-]+', '-', 'g'), 30);
        cname := btrim(cname, '-');
        continue when cname = '';
        nch := nch + 1;
        if nch > 60 then raise exception 'A structure can have up to 60 channels'; end if;
        insert into channels(group_id, category_id, name, topic, kind, slowmode, read_only, position) values (gid, cat, cname, ctopic, ckind, cslow, cro and ckind = 'text', j);
        j := j + 1;
      end loop;
    end if;
    i := i + 1;
  end loop;
  if nch = 0 then raise exception 'That structure has no channels'; end if;
  if jsonb_typeof(spec -> 'roles') = 'array' then
    for r in select * from jsonb_array_elements(spec -> 'roles') loop
      nrole := nrole + 1;
      exit when nrole > 250;
      nm := left(btrim(coalesce(r ->> 'n', '')), 30);
      continue when nm = '';
      col := r ->> 'c';
      if col is null or col !~ '^#[0-9a-fA-F]{6}$' then col := '#99aab5'; end if;
      perms := '{}';
      if jsonb_typeof(r -> 'p') = 'array' then
        select coalesce(array_agg(distinct x), '{}') into perms from jsonb_array_elements_text(r -> 'p') x where x = any(valid);
      end if;
      insert into group_roles(group_id, name, color, perms, pickable, hoist) values (gid, nm, col, perms, false, coalesce(r ->> 'h', '') in ('true', 't', '1'));
    end loop;
  end if;
  if coalesce(spec ->> 'w', '') <> '' then update groups set welcome = left(spec ->> 'w', 600) where id = gid and coalesce(welcome, '') = ''; end if;
  perform audit_add(gid, 'template', null, 'imported structure');
end $$;
revoke all on function apply_group_spec(uuid, jsonb) from public;
grant execute on function apply_group_spec(uuid, jsonb) to authenticated;
notify pgrst, 'reload schema';
