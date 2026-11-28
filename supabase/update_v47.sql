-- Update 47: disappearing messages, per channel or per private chat.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v46.sql.
-- Expired messages are hidden from everyone straight away and deleted for good the next time anyone has Nook open
-- (the app asks for a clean-up every couple of minutes). Pictures and files are not removed from storage by this.
alter table messages add column if not exists expires_at timestamptz;
alter table channels add column if not exists ttl_seconds int check (ttl_seconds is null or ttl_seconds in (3600, 86400, 604800));
alter table dms add column if not exists ttl_seconds int check (ttl_seconds is null or ttl_seconds in (3600, 86400, 604800));
create index if not exists messages_expires on messages (expires_at) where expires_at is not null;

create or replace function stamp_expiry() returns trigger
language plpgsql security definer set search_path = public as $$
declare t int;
begin
  if new.channel_id is not null then select ttl_seconds into t from channels where id = new.channel_id;
  else select ttl_seconds into t from dms where id = new.dm_id; end if;
  if t is not null then new.expires_at := now() + make_interval(secs => t); end if;
  return new;
end $$;
drop trigger if exists messages_stamp_expiry on messages;
create trigger messages_stamp_expiry before insert on messages for each row execute function stamp_expiry();

drop policy if exists "messages read" on messages;
create policy "messages read" on messages for select to authenticated using (
  (expires_at is null or expires_at > now()) and (
    (channel_id is not null and is_group_member(channel_group(channel_id)))
    or (dm_id is not null and is_dm_member(dm_id))
  )
);

-- Deletes expired messages (a few hundred at a time). Anyone signed in may ask; it only ever removes expired ones.
create or replace function purge_expired() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return 0; end if;
  with gone as (delete from messages where id in (select id from messages where expires_at <= now() limit 500) returning 1)
  select count(*) into n from gone;
  return n;
end $$;

-- kind is 'channel' or 'dm'; seconds is null (off), 3600, 86400 or 604800
create or replace function set_disappearing(kind text, tid uuid, seconds int) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if seconds is not null and seconds not in (3600, 86400, 604800) then raise exception 'Choose 1 hour, 1 day or 1 week'; end if;
  perform hit('ttl', 30, interval '1 hour');
  if kind = 'channel' then
    select group_id into gid from channels where id = tid;
    if gid is null or not (is_group_founder(gid) or has_perm(gid, 'channels')) then raise exception 'You need the "Manage channels" power for that'; end if;
    update channels set ttl_seconds = seconds where id = tid;
    perform audit_add(gid, 'disappearing', null, coalesce(seconds::text || 's', 'off'));
  elsif kind = 'dm' then
    if not is_dm_member(tid) then raise exception 'You are not in that chat'; end if;
    update dms set ttl_seconds = seconds where id = tid;
  else
    raise exception 'Unknown kind';
  end if;
end $$;
grant execute on function purge_expired(), set_disappearing(text, uuid, int) to authenticated;
