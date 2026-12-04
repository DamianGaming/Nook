-- Update 81: update notes from Nook arrive as embeds, roles have no built-in icons, adult links are blocked in group chats.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v80.sql.

-- ───────────── Roles: pictures only ─────────────
update group_roles set icon = null where icon is not null and icon not like 'https://%';
alter table group_roles drop constraint if exists group_roles_icon_ok;
alter table group_roles add constraint group_roles_icon_ok check (icon is null or (char_length(icon) <= 500 and icon ~ '^https://[^\s]+/storage/v1/object/public/media/[^\s]+$'));

create or replace function set_role_icon(rid uuid, new_icon text) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not can_manage_roles(gid) then raise exception 'You need the Manage roles power to do that'; end if;
  if nullif(new_icon, '') is not null and new_icon !~ '^https://[^\s]+/storage/v1/object/public/media/[^\s]+$' then raise exception 'A role icon is a picture you upload'; end if;
  update group_roles set icon = nullif(new_icon, '') where id = rid;
  perform recalc_member_perms(gid);
end $$;
grant execute on function set_role_icon(uuid, text) to authenticated;

-- ───────────── Adult links are not allowed in group chats ─────────────
-- Direct messages are end-to-end encrypted, so only group channels can be checked. GIF search is also limited to PG ratings in the app.
create or replace function block_adult_links() returns trigger language plpgsql as $$
begin
  if new.channel_id is not null and new.content ~* '(^|[^a-z0-9-])([a-z0-9-]+\.)*(pornhub|xvideos|xnxx|xhamster|redtube|youporn|spankbang|rule34|e621|nhentai|hanime|chaturbate|stripchat|onlyfans|fansly|brazzers|porntrex|eporner|erome|hentai[a-z0-9-]*)\.[a-z]{2,}' then
    raise exception 'Links to adult sites are not allowed on Nook';
  end if;
  return new;
end $$;
drop trigger if exists messages_block_adult_links on messages;
create trigger messages_block_adult_links before insert or update of content on messages for each row execute function block_adult_links();

-- ───────────── Update notes arrive as embeds ─────────────
create or replace function nook_update_embed(note_title text, note_body text) returns text
language sql immutable as $$
  select '<embed>' || jsonb_build_object(
    'a', jsonb_build_object('n', 'Nook'),
    't', left(note_title, 120),
    'd', left(regexp_replace(note_body, '(^|\n)- ', E'\\1\u2022 ', 'g'), 1500),
    'c', '#6475f5',
    'f', 'What''s new in Nook',
    'ts', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  )::text
$$;

-- New accounts already get the welcome note, so they start with nothing to catch up on. Everyone else gets up to the latest three notes once.
create or replace function nook_send_updates() returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); last bigint; r record; n integer := 0; top bigint; fresh boolean;
begin
  if me is null then return 0; end if;
  if exists (select 1 from profiles where id = me and (is_bot or coalesce(is_webhook, false))) then return 0; end if;
  select coalesce(max(id), 0) into top from changelog_posts;
  select last_id into last from nook_updates_seen where user_id = me;
  if last is null then
    select created_at > now() - interval '1 day' into fresh from profiles where id = me;
    if coalesce(fresh, false) then
      insert into nook_updates_seen (user_id, last_id) values (me, top) on conflict (user_id) do nothing;
      return 0;
    end if;
    last := 0;
  end if;
  for r in select id, title, body from (select id, title, body from changelog_posts where id > last order by id desc limit 3) x order by id loop
    perform nook_dm(me, nook_update_embed(r.title, r.body));
    n := n + 1;
  end loop;
  insert into nook_updates_seen (user_id, last_id) values (me, top) on conflict (user_id) do update set last_id = excluded.last_id;
  return n;
end $$;
grant execute on function nook_send_updates() to authenticated;

-- The notes from this round.
insert into changelog_posts (title, body)
select 'Message bots, ban people and more', E'- Bots can take direct messages, so modmail and support chats work. Those chats are not end-to-end encrypted and the bot''s profile says so.\n- Groups can ban people. Banned people cannot rejoin until unbanned.\n- Command options can offer pickers for people, channels and roles, long lists you can search, and live suggestions from the bot.\n- Bots can manage roles, nicknames, bans, slowmode and forum posts.'
where not exists (select 1 from changelog_posts where title = 'Message bots, ban people and more');
insert into changelog_posts (title, body)
select 'Private channels and cleaner profiles', E'- Channels can be limited to certain roles, and posting can be limited too.\n- Decorated avatars show your status as a ring around the picture, so the decoration stays clear.\n- Roles use pictures you upload instead of built-in icons, and there are no built-in soundboard sounds.\n- Updates from Nook now arrive as tidy cards.'
where not exists (select 1 from changelog_posts where title = 'Private channels and cleaner profiles');
notify pgrst, 'reload schema';
