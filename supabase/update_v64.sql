-- v64: webhooks that never appear as members, webhook embeds and names, bots that can make webhooks and have a dashboard,
-- uploaded role icons, and a list of signed-in devices.

-- ───────────── Webhooks are not people ─────────────
alter table profiles add column if not exists is_webhook boolean not null default false;
alter table profiles add column if not exists bot_dashboard text;
alter table profiles drop constraint if exists profiles_bot_dashboard_ok;
alter table profiles add constraint profiles_bot_dashboard_ok check (bot_dashboard is null or (bot_dashboard ~ '^https://[^\s]{3,255}$'));
update profiles set is_webhook = true where id in (select bot_id from group_webhooks) and not is_webhook;

-- These two columns can only be changed by the functions below, never by editing your own profile.
create or replace function profiles_locked_cols() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('nook.locked', true), '') <> '1' then
    if tg_op = 'INSERT' then new.is_webhook := false; new.bot_dashboard := null;
    else new.is_webhook := old.is_webhook; new.bot_dashboard := old.bot_dashboard; end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_locked on profiles;
create trigger profiles_locked before insert or update on profiles for each row execute function profiles_locked_cols();

create or replace function mark_webhook_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform set_config('nook.locked', '1', true);
  update profiles set is_webhook = true where id = new.bot_id;
  perform set_config('nook.locked', '', true);
  return new;
end $$;
drop trigger if exists mark_webhook on group_webhooks;
create trigger mark_webhook after insert on group_webhooks for each row execute function mark_webhook_profile();

-- ───────────── A webhook can post under another name and picture ─────────────
alter table messages add column if not exists wh_name text;
alter table messages add column if not exists wh_avatar text;
alter table messages drop constraint if exists messages_wh_ok;
alter table messages add constraint messages_wh_ok check ((wh_name is null or char_length(wh_name) between 1 and 40) and (wh_avatar is null or wh_avatar ~ '^https://[^\s]{3,255}$'));
create or replace function messages_wh_guard() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('nook.wh', true), '') <> '1' then new.wh_name := null; new.wh_avatar := null; end if;
  return new;
end $$;
drop trigger if exists messages_wh on messages;
create trigger messages_wh before insert or update of wh_name, wh_avatar on messages for each row execute function messages_wh_guard();

create or replace function webhook_post(token text, content text, uname text, avatar text) returns void
language plpgsql security definer set search_path = public as $$
declare w group_webhooks%rowtype;
begin
  select * into w from group_webhooks where token_hash = bot_hash(token);
  if w.id is null then raise exception 'Invalid webhook token'; end if;
  perform bot_hit(w.bot_id, 'webhook', 30, interval '1 minute');
  content := coalesce(content, '');
  if char_length(content) < 1 or char_length(content) > 2000 then raise exception 'Messages must be 1 to 2000 characters'; end if;
  uname := nullif(left(btrim(coalesce(uname, '')), 40), '');
  if avatar is not null and avatar !~ '^https://[^\s]{3,255}$' then avatar := null; end if;
  perform set_config('nook.wh', '1', true);
  insert into messages(channel_id, author_id, content, wh_name, wh_avatar) values (w.channel_id, w.bot_id, content, uname, avatar);
  perform set_config('nook.wh', '', true);
end $$;
grant execute on function webhook_post(text, text, text, text) to anon, authenticated;

-- ───────────── Bots: webhooks and a dashboard link ─────────────
create or replace function clean_bot_perms(p text[]) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(coalesce(p, '{}')) x where x in ('channels', 'messages', 'emoji', 'invites', 'members', 'customize', 'webhooks')
$$;

create or replace function bot_create_webhook(token text, channel uuid, wname text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid; wbid uuid := gen_random_uuid(); wid uuid; tok text := webhook_new_token();
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  perform bot_hit(bid, 'webhook_create', 20, interval '1 hour');
  select group_id into gid from channels where id = channel;
  if gid is null or not bot_can(bid, gid, 'webhooks') then raise exception 'This bot needs the webhooks power in that group'; end if;
  wname := left(btrim(coalesce(wname, '')), 32);
  if char_length(wname) < 1 then raise exception 'Give the webhook a name'; end if;
  if (select count(*) from group_webhooks where group_id = gid) >= 10 then raise exception 'A group can have up to 10 webhooks'; end if;
  insert into profiles(id, username, display_name, bio, is_bot, bot_owner, avatar_emoji, status)
    values (wbid, 'wh_' || substr(replace(wbid::text, '-', ''), 1, 12), wname, 'Webhook', true, (select owner from bots where id = bid), '🔔', 'online');
  insert into group_members(group_id, user_id) values (gid, wbid);
  insert into group_webhooks(group_id, channel_id, bot_id, name, token_hash, created_by)
    values (gid, channel, wbid, wname, bot_hash(tok), (select owner from bots where id = bid)) returning id into wid;
  perform audit_add(gid, 'webhook_add', wbid, wname);
  return jsonb_build_object('id', wid, 'token', tok);
end $$;

create or replace function bot_list_webhooks(token text, gid uuid) returns table (id uuid, name text, channel_id uuid)
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token);
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  if not bot_can(bid, gid, 'webhooks') then raise exception 'This bot needs the webhooks power in that group'; end if;
  return query select w.id, w.name, w.channel_id from group_webhooks w where w.group_id = gid order by w.created_at;
end $$;

create or replace function bot_delete_webhook(token text, wid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid := bot_auth(token); gid uuid; wbid uuid;
begin
  if bid is null then raise exception 'Invalid bot token'; end if;
  select group_id, bot_id into gid, wbid from group_webhooks where id = wid;
  if gid is null or not bot_can(bid, gid, 'webhooks') then raise exception 'Not allowed'; end if;
  delete from group_webhooks where id = wid;
  delete from profiles where id = wbid and is_webhook;
end $$;
grant execute on function bot_create_webhook(text, uuid, text), bot_list_webhooks(text, uuid), bot_delete_webhook(text, uuid) to anon, authenticated;

-- A bot's owner can link a dashboard (a web page). It shows as a button on the bot's profile and in group settings.
create or replace function set_bot_dashboard(bid uuid, url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bots where id = bid and owner = auth.uid()) then raise exception 'That is not your bot'; end if;
  url := nullif(btrim(coalesce(url, '')), '');
  if url is not null and url !~ '^https://[^\s]{3,255}$' then raise exception 'The dashboard address must start with https://'; end if;
  perform set_config('nook.locked', '1', true);
  update profiles set bot_dashboard = url where id = bid;
  perform set_config('nook.locked', '', true);
end $$;
grant execute on function set_bot_dashboard(uuid, text) to authenticated;

-- ───────────── Uploaded role icons ─────────────
alter table group_roles drop constraint if exists group_roles_icon_ok;
alter table group_roles add constraint group_roles_icon_ok check (icon is null or icon in ('shield','crown','star','heart','sparkle','rocket','gamepad','music','headphones','mic','bot','code','megaphone','flag','bell','leaf','moon','key','lock','globe','calendar','pin','hand','like','users','smile','settings')
  or (char_length(icon) <= 500 and icon ~ '^https://[^\s]+/storage/v1/object/public/media/[^\s]+$'));

-- ───────────── Signed-in devices ─────────────
create or replace function my_sessions() returns table (id uuid, created_at timestamptz, last_seen timestamptz, user_agent text, current boolean)
language sql stable security definer set search_path = public, auth as $$
  select s.id, s.created_at, s.updated_at, left(s.user_agent, 300), s.id::text = coalesce(auth.jwt() ->> 'session_id', '')
  from auth.sessions s where s.user_id = auth.uid() order by s.updated_at desc nulls last limit 30
$$;
create or replace function revoke_session(sid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if sid::text = coalesce(auth.jwt() ->> 'session_id', '') then raise exception 'Use Sign out to leave this device'; end if;
  delete from auth.sessions where id = sid and user_id = auth.uid();
end $$;
grant execute on function my_sessions(), revoke_session(uuid) to authenticated;
notify pgrst, 'reload schema';
