-- v52: webhooks. A webhook posts into one channel when something calls its URL, so tools like GitHub,
-- a build server or a script can talk in a group without being a full bot. Safe to run again.
create table if not exists group_webhooks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  channel_id uuid not null references channels(id) on delete cascade,
  bot_id uuid not null references profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  token_hash text not null unique,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists group_webhooks_group_idx on group_webhooks (group_id);
alter table group_webhooks enable row level security; -- no policies: only the functions below touch it

create or replace function webhook_can_manage(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_group_founder(gid) or has_perm(gid, 'customize')
$$;

create or replace function create_webhook(gid uuid, channel uuid, wname text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare bid uuid := gen_random_uuid(); wid uuid; tok text := 'wh_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not webhook_can_manage(gid) then raise exception 'You need to be the founder or be able to customise the group to manage webhooks'; end if;
  perform hit('webhook_create', 20, interval '1 hour');
  wname := left(btrim(coalesce(wname, '')), 32);
  if char_length(wname) < 1 then raise exception 'Give the webhook a name'; end if;
  if not exists (select 1 from channels where id = channel and group_id = gid) then raise exception 'That channel is not in this group'; end if;
  if (select count(*) from group_webhooks where group_id = gid) >= 10 then raise exception 'A group can have up to 10 webhooks'; end if;
  insert into profiles(id, username, display_name, bio, is_bot, bot_owner, avatar_emoji, status)
    values (bid, 'wh_' || substr(replace(bid::text, '-', ''), 1, 12), wname, 'Webhook', true, auth.uid(), '🔔', 'online');
  insert into group_members(group_id, user_id) values (gid, bid);
  insert into group_webhooks(group_id, channel_id, bot_id, name, token_hash, created_by)
    values (gid, channel, bid, wname, bot_hash(tok), auth.uid()) returning id into wid;
  perform audit_add(gid, 'webhook_add', bid, wname);
  return jsonb_build_object('id', wid, 'token', tok);
end $$;

create or replace function webhook_list(gid uuid) returns table (id uuid, name text, channel_id uuid, channel_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select w.id, w.name, w.channel_id, c.name, w.created_at
  from group_webhooks w join channels c on c.id = w.channel_id
  where w.group_id = gid and webhook_can_manage(gid) order by w.created_at
$$;

create or replace function regenerate_webhook_token(wid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare gid uuid; tok text := 'wh_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select group_id into gid from group_webhooks where id = wid;
  if gid is null or not webhook_can_manage(gid) then raise exception 'Not allowed'; end if;
  update group_webhooks set token_hash = bot_hash(tok) where id = wid;
  return tok;
end $$;

-- Deleting a webhook stops it posting. Messages it already sent stay.
create or replace function delete_webhook(wid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid; bid uuid; wname text;
begin
  select group_id, bot_id, name into gid, bid, wname from group_webhooks where id = wid;
  if gid is null or not webhook_can_manage(gid) then raise exception 'Not allowed'; end if;
  delete from group_webhooks where id = wid;
  delete from group_members where group_id = gid and user_id = bid;
  perform audit_add(gid, 'webhook_remove', bid, wname);
end $$;

-- The public endpoint: POST /rest/v1/rpc/webhook_post with {"token": "...", "content": "..."}.
create or replace function webhook_post(token text, content text) returns void
language plpgsql security definer set search_path = public as $$
declare w group_webhooks%rowtype;
begin
  select * into w from group_webhooks where token_hash = bot_hash(token);
  if w.id is null then raise exception 'Invalid webhook token'; end if;
  perform bot_hit(w.bot_id, 'webhook', 30, interval '1 minute');
  content := coalesce(content, '');
  if char_length(content) < 1 or char_length(content) > 2000 then raise exception 'Messages must be 1 to 2000 characters'; end if;
  insert into messages(channel_id, author_id, content) values (w.channel_id, w.bot_id, content);
end $$;

revoke all on function webhook_can_manage(uuid) from public, anon, authenticated;
grant execute on function webhook_post(text, text) to anon, authenticated;
