-- v53: shorter, cleaner tokens. Bot tokens look like nk_ followed by 32 letters and numbers, webhook tokens like wh_ plus 32.
-- Tokens you already have keep working; new and regenerated ones use the new shape. Safe to run again.
create or replace function bot_new_token() returns text language sql volatile as $$
  select 'nk_' || replace(gen_random_uuid()::text, '-', '')
$$;

create or replace function webhook_new_token() returns text language sql volatile as $$
  select 'wh_' || replace(gen_random_uuid()::text, '-', '')
$$;
revoke all on function webhook_new_token() from public, anon, authenticated;

create or replace function create_webhook(gid uuid, channel uuid, wname text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare bid uuid := gen_random_uuid(); wid uuid; tok text := webhook_new_token();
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

create or replace function regenerate_webhook_token(wid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare gid uuid; tok text := webhook_new_token();
begin
  select group_id into gid from group_webhooks where id = wid;
  if gid is null or not webhook_can_manage(gid) then raise exception 'Not allowed'; end if;
  update group_webhooks set token_hash = bot_hash(tok) where id = wid;
  return tok;
end $$;
