-- v57: more role powers, role icons.
-- New powers are finer slices of the old ones: someone with the old power can still do everything; the new power allows just that one thing.

alter table group_roles add column if not exists icon text;
alter table group_roles drop constraint if exists group_roles_icon_ok;
alter table group_roles add constraint group_roles_icon_ok check (icon is null or icon in ('shield','crown','star','heart','sparkle','rocket','gamepad','music','headphones','mic','bot','code','megaphone','flag','bell','leaf','moon','key','lock','globe','calendar','pin','hand','like','users','smile','settings'));
alter table group_members add column if not exists role_icon text;

CREATE OR REPLACE FUNCTION public.add_bot_to_group(gid uuid, code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare bid uuid; want text[]; give text[];
begin
  if not (has_perm(gid, 'members') or has_perm(gid, 'bots')) then raise exception 'You need the members permission to add a bot'; end if;
  perform hit('bot_add', 20, interval '1 hour');
  select id, default_perms into bid, want from bots where add_code = btrim(code);
  if bid is null then raise exception 'That bot code is not valid'; end if;
  if (select count(*) from group_members m join profiles p on p.id = m.user_id where m.group_id = gid and p.is_bot) >= 10 then raise exception 'A group can have up to 10 bots'; end if;
  if is_group_founder(gid) then give := want;
  else give := coalesce((select array_agg(x) from unnest(want) x where x = any(coalesce((select perms from group_members where group_id = gid and user_id = auth.uid()), '{}'))), '{}');
  end if;
  insert into group_members(group_id, user_id, perms) values (gid, bid, give) on conflict do nothing;
  perform audit_add(gid, 'bot_add', bid, array_to_string(give, ','));
  return bid;
end $function$;

CREATE OR REPLACE FUNCTION public.bulk_delete_messages(gid uuid, uid uuid, hours integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  if not (is_group_member(gid) and (has_perm(gid, 'messages') or has_perm(gid, 'purge'))) then raise exception 'You need the messages permission'; end if;
  if exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'founder') and uid <> auth.uid() then
    raise exception 'The founder''s messages cannot be bulk deleted';
  end if;
  perform set_config('nook.bulk', '1', true); -- the single audit line below covers all of these
  with doomed as (
    select m.id from messages m join channels c on c.id = m.channel_id
    where c.group_id = gid and m.author_id = uid and m.created_at > now() - make_interval(hours => least(greatest(coalesce(hours, 1), 1), 720))
    order by m.created_at desc limit 1000
  ), gone as (delete from messages where id in (select id from doomed) returning 1)
  select count(*) into n from gone;
  perform audit_add(gid, 'bulk_delete', uid, n || ' messages');
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.cancel_event(eid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e record;
begin
  select * into e from group_events where id = eid;
  if e.id is null then return; end if;
  if not (is_group_founder(e.group_id) or e.created_by = auth.uid() or (has_perm(e.group_id, 'channels') or has_perm(e.group_id, 'events'))) then raise exception 'Not allowed'; end if;
  delete from group_events where id = eid;
  perform audit_add(e.group_id, 'event_cancel', null, e.title);
end $function$;

CREATE OR REPLACE FUNCTION public.create_event(gid uuid, etitle text, edetails text, estart timestamp with time zone, echannel uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare eid uuid;
begin
  if not (is_group_founder(gid) or (has_perm(gid, 'channels') or has_perm(gid, 'events'))) then raise exception 'You need the "Manage channels" power to make events'; end if;
  perform hit('event', 20, interval '1 hour');
  if estart < now() - interval '5 minutes' then raise exception 'An event has to start in the future'; end if;
  if estart > now() + interval '1 year' then raise exception 'Events can be at most a year ahead'; end if;
  if (select count(*) from group_events where group_id = gid and starts_at > now() - interval '3 hours') >= 50 then raise exception 'A group can have up to 50 upcoming events'; end if;
  if echannel is not null and not exists (select 1 from channels where id = echannel and group_id = gid) then raise exception 'That channel is not in this group'; end if;
  insert into group_events(group_id, title, details, starts_at, channel_id, created_by)
    values (gid, btrim(etitle), coalesce(btrim(edetails), ''), estart, echannel, auth.uid()) returning id into eid;
  insert into event_rsvps(event_id, user_id, status) values (eid, auth.uid(), 'going');
  perform audit_add(gid, 'event_new', null, btrim(etitle));
  return eid;
end $function$;

CREATE OR REPLACE FUNCTION public.group_insights(gid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (is_group_founder(gid) or (has_perm(gid, 'customize') or has_perm(gid, 'insights'))) then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'members', (select count(*) from group_members where group_id = gid),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d::date,
        'messages', (select count(*) from messages m join channels c on c.id = m.channel_id where c.group_id = gid and m.created_at >= d and m.created_at < d + interval '1 day'),
        'active', (select count(distinct m.author_id) from messages m join channels c on c.id = m.channel_id where c.group_id = gid and m.created_at >= d and m.created_at < d + interval '1 day'),
        'joined', (select count(*) from group_members gm where gm.group_id = gid and gm.joined_at >= d and gm.joined_at < d + interval '1 day')
      ) order by d), '[]')
      from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d),
    'hours', (select coalesce(jsonb_agg(coalesce(n, 0) order by h), '[]')
      from generate_series(0, 23) h
      left join (select extract(hour from m.created_at)::int hh, count(*) n from messages m join channels c on c.id = m.channel_id
                 where c.group_id = gid and m.created_at > now() - interval '30 days' group by 1) x on x.hh = h),
    'channels', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'messages', n) order by n desc), '[]')
      from (select c.name, count(*) n from messages m join channels c on c.id = m.channel_id
            where c.group_id = gid and m.created_at > now() - interval '30 days' group by c.name order by count(*) desc limit 6) t),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(p.display_name, p.username), 'messages', n) order by n desc), '[]')
      from (select m.author_id, count(*) n from messages m join channels c on c.id = m.channel_id
            where c.group_id = gid and m.created_at > now() - interval '30 days' and not exists (select 1 from profiles b where b.id = m.author_id and b.is_bot)
            group by m.author_id order by count(*) desc limit 5) t join profiles p on p.id = t.author_id),
    'quiet', (select count(*) from group_members gm where gm.group_id = gid and gm.role = 'member'
        and not exists (select 1 from messages m join channels c on c.id = m.channel_id where c.group_id = gid and m.author_id = gm.user_id and m.created_at > now() - interval '30 days'))
  );
end $function$;

CREATE OR REPLACE FUNCTION public.message_history(mid uuid)
 RETURNS TABLE(content text, edited_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m record; gid uuid;
begin
  select id, channel_id, author_id into m from messages where messages.id = mid;
  if m.id is null or m.channel_id is null then return; end if;
  select group_id into gid from channels where channels.id = m.channel_id;
  if not (m.author_id = auth.uid() or is_group_founder(gid) or (has_perm(gid, 'messages') or has_perm(gid, 'history'))) then raise exception 'Not allowed'; end if;
  return query select e.content, e.edited_at from message_edits e where e.message_id = mid order by e.id desc;
end $function$;

CREATE OR REPLACE FUNCTION public.set_automod(gid uuid, new_cfg jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare words text[]; clean jsonb;
begin
  if not (is_group_founder(gid) or (has_perm(gid, 'customize') or has_perm(gid, 'automod'))) then raise exception 'Not allowed'; end if;
  perform hit('automod', 30, interval '1 hour');
  select coalesce(array_agg(distinct w), '{}') into words from (
    select lower(btrim(x)) w from jsonb_array_elements_text(coalesce(new_cfg -> 'words', '[]')) x
  ) t where char_length(w) between 2 and 40;
  if coalesce(array_length(words, 1), 0) > 100 then raise exception 'Up to 100 blocked words'; end if;
  clean := jsonb_build_object(
    'links', coalesce((new_cfg ->> 'links')::boolean, false),
    'repeats', coalesce((new_cfg ->> 'repeats')::boolean, false),
    'mentions', least(greatest(coalesce((new_cfg ->> 'mentions')::int, 0), 0), 50),
    'raid', coalesce((new_cfg ->> 'raid')::boolean, false),
    'words', to_jsonb(words)
  );
  insert into group_automod(group_id, cfg) values (gid, clean)
    on conflict (group_id) do update set cfg = excluded.cfg, updated_at = now();
  if not (clean ->> 'raid')::boolean then update groups set raid_until = null where id = gid; end if;
  perform audit_add(gid, 'automod', null, 'links ' || (clean ->> 'links') || ', repeats ' || (clean ->> 'repeats') || ', mentions ' || (clean ->> 'mentions') || ', words ' || coalesce(array_length(words, 1), 0) || ', raid ' || (clean ->> 'raid'));
end $function$;

CREATE OR REPLACE FUNCTION public.set_pin(mid uuid, pin boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m messages; gid uuid;
begin
  select * into m from messages where id = mid;
  if not found then raise exception 'Message not found'; end if;
  if m.dm_id is not null then
    if not is_dm_member(m.dm_id) then raise exception 'Not allowed'; end if;
  else
    gid := channel_group(m.channel_id);
    if not (is_group_member(gid) and (has_perm(gid, 'messages') or has_perm(gid, 'pin'))) then raise exception 'You need the messages permission to pin'; end if;
  end if;
  if pin then
    if (select count(*) from pins where channel_id is not distinct from m.channel_id and dm_id is not distinct from m.dm_id) >= 50 then
      raise exception 'You can pin up to 50 messages here.';
    end if;
    insert into pins(message_id, channel_id, dm_id, pinned_by) values (mid, m.channel_id, m.dm_id, auth.uid()) on conflict do nothing;
  else
    delete from pins where message_id = mid;
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.timeout_member(gid uuid, uid uuid, minutes integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (is_group_member(gid) and (has_perm(gid, 'members') or has_perm(gid, 'timeout'))) then raise exception 'You need the members permission'; end if;
  if uid = auth.uid() then raise exception 'You cannot time yourself out'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then
    raise exception 'That person cannot be timed out';
  end if;
  if minutes is null or minutes <= 0 then
    update group_members set timeout_until = null where group_id = gid and user_id = uid;
  else
    update group_members set timeout_until = now() + make_interval(mins => least(minutes, 40320)) where group_id = gid and user_id = uid;
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.webhook_can_manage(gid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select is_group_founder(gid) or (has_perm(gid, 'customize') or has_perm(gid, 'webhooks'))
$function$;

CREATE OR REPLACE FUNCTION public.music_clear(r uuid, k text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not music_can(r, k) then raise exception 'You are not in this conversation'; end if;
  if k = 'group' and not (is_group_founder(r) or (has_perm(r, 'channels') or has_perm(r, 'music'))) then raise exception 'Only a group manager can clear the queue'; end if;
  perform pg_advisory_xact_lock(hashtext(r::text));
  update music_state set current_item = null, started_at = null, updated_by = auth.uid() where room = r;
  delete from music_items where room = r;
end $function$;

CREATE OR REPLACE FUNCTION public.music_remove(item uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m music_items; cur uuid;
begin
  select * into m from music_items where id = item;
  if not found then return; end if;
  if not music_can(m.room, m.room_kind) then raise exception 'You are not in this conversation'; end if;
  if not (m.added_by = auth.uid() or m.room_kind = 'dm' or is_group_founder(m.room) or (has_perm(m.room, 'channels') or has_perm(m.room, 'music'))) then
    raise exception 'Only the person who added it, or a group manager, can remove this';
  end if;
  perform pg_advisory_xact_lock(hashtext(m.room::text));
  select current_item into cur from music_state where room = m.room;
  if cur = item then perform music_advance(m.room); else delete from music_items where id = item; end if;
end $function$;

drop policy if exists "audit read" on group_audit;
create policy "audit read" on group_audit for select to authenticated using (is_group_founder(group_id) or has_perm(group_id, 'members') or has_perm(group_id, 'audit'));

CREATE OR REPLACE FUNCTION public.create_role(gid uuid, rname text, rcolor text, rperms text[], rpickable boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare clean text[]; rid uuid;
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  perform hit('role', 30, interval '1 hour');
  if (select count(*) from group_roles where group_id = gid) >= 20 then raise exception 'A group can have up to 20 roles'; end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(rperms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize', 'pin', 'events', 'webhooks', 'audit', 'insights', 'automod', 'bots', 'history', 'purge', 'timeout', 'music', 'announce', 'forum');
  if coalesce(rpickable, false) and clean <> '{}' then raise exception 'A role people can pick for themselves cannot have powers'; end if;
  insert into group_roles(group_id, name, color, perms, pickable) values (gid, btrim(rname), coalesce(rcolor, '#7c8cff'), clean, coalesce(rpickable, false)) returning id into rid;
  perform audit_add(gid, 'role_new', null, btrim(rname));
  return rid;
end $function$;

CREATE OR REPLACE FUNCTION public.update_role(rid uuid, rname text, rcolor text, rperms text[], rpickable boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare clean text[]; gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(rperms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize', 'pin', 'events', 'webhooks', 'audit', 'insights', 'automod', 'bots', 'history', 'purge', 'timeout', 'music', 'announce', 'forum');
  if coalesce(rpickable, false) and clean <> '{}' then raise exception 'A role people can pick for themselves cannot have powers'; end if;
  update group_roles set name = btrim(rname), color = coalesce(rcolor, color), perms = clean, pickable = coalesce(rpickable, false) where id = rid;
  perform recalc_member_perms(gid);
  perform audit_add(gid, 'role_edit', null, btrim(rname));
end $function$;

CREATE OR REPLACE FUNCTION public.set_member_perms(gid uuid, uid uuid, new_perms text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare clean text[];
begin
  if not is_group_founder(gid) then raise exception 'Only the founder can change permissions'; end if;
  if not exists (select 1 from group_members where group_id = gid and user_id = uid and role = 'member') then
    raise exception 'That person is not a regular member of this group';
  end if;
  select coalesce(array_agg(distinct x), '{}') into clean from unnest(coalesce(new_perms, '{}')) x
    where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize', 'pin', 'events', 'webhooks', 'audit', 'insights', 'automod', 'bots', 'history', 'purge', 'timeout', 'music', 'announce', 'forum');
  update group_members set extra_perms = clean where group_id = gid and user_id = uid;
  perform recalc_member_perms(gid, uid);
end $function$;

CREATE OR REPLACE FUNCTION public.recalc_member_perms(gid uuid, uid uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update group_members gm set
    perms = (select coalesce(array_agg(distinct x), '{}') from unnest(gm.extra_perms || coalesce((select array_agg(p) from group_roles r, unnest(r.perms) p where r.id = any(gm.role_ids) and r.group_id = gm.group_id), '{}')) x),
    role_color = (select r.color from group_roles r where r.id = any(gm.role_ids) and r.group_id = gm.group_id order by array_position(gm.role_ids, r.id) limit 1),
    role_icon = (select r.icon from group_roles r where r.id = any(gm.role_ids) and r.group_id = gm.group_id order by array_position(gm.role_ids, r.id) limit 1)
  where gm.group_id = gid and (uid is null or gm.user_id = uid) and gm.role = 'member';
$function$;

create or replace function set_role_icon(rid uuid, new_icon text) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not is_group_founder(gid) then raise exception 'Only the founder can manage roles'; end if;
  update group_roles set icon = nullif(new_icon, '') where id = rid;
  perform recalc_member_perms(gid);
end $$;
grant execute on function set_role_icon(uuid, text) to authenticated;

select recalc_member_perms(id) from groups;
