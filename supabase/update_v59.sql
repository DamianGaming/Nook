-- v59: announcement channels and forum channels.
alter table channels add column if not exists kind text not null default 'text';
alter table channels drop constraint if exists channels_kind_ok;
alter table channels add constraint channels_kind_ok check (kind in ('text', 'announcement', 'forum'));
alter table channels add column if not exists parent_id uuid references channels(id) on delete cascade;
alter table channels add column if not exists title text check (title is null or char_length(title) between 3 and 100);
alter table channels add column if not exists created_by uuid references profiles(id) on delete set null;
alter table channels add column if not exists created_at timestamptz not null default now();
alter table channels add column if not exists pinned boolean not null default false;
create index if not exists channels_parent on channels (parent_id) where parent_id is not null;

create or replace function set_channel_kind(cid uuid, new_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare ch channels%rowtype;
begin
  select * into ch from channels where id = cid;
  if not found then raise exception 'Channel not found'; end if;
  if not (is_group_founder(ch.group_id) or has_perm(ch.group_id, 'channels')) then raise exception 'You need the Manage channels power'; end if;
  if new_kind not in ('text', 'announcement', 'forum') then raise exception 'Unknown channel type'; end if;
  if ch.parent_id is not null then raise exception 'Posts cannot change type'; end if;
  if new_kind = 'forum' and exists (select 1 from messages where channel_id = cid) then raise exception 'Only an empty channel can become a forum'; end if;
  if ch.kind = 'forum' and new_kind <> 'forum' and exists (select 1 from channels where parent_id = cid) then raise exception 'Delete the forum posts first'; end if;
  update channels set kind = new_kind where id = cid;
end $$;

create or replace function enforce_channel_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare ch channels%rowtype; last_at timestamptz;
begin
  if new.channel_id is null then return new; end if;
  select * into ch from channels where id = new.channel_id;
  if not found then return new; end if;
  if ch.kind = 'forum' and ch.parent_id is null then raise exception 'This is a forum. Start a post instead.'; end if;
  if has_perm(ch.group_id, 'messages') then return new; end if;
  if ch.kind = 'announcement' then
    if has_perm(ch.group_id, 'announce') then return new; end if;
    raise exception 'Only people with the announcements power can post here';
  end if;
  if ch.read_only then raise exception 'Only moderators can post in this channel'; end if;
  if ch.slowmode > 0 then
    select max(created_at) into last_at from messages where channel_id = new.channel_id and author_id = new.author_id;
    if last_at is not null and last_at > now() - make_interval(secs => ch.slowmode) then
      raise exception 'Slowmode is on. Wait a little before sending another message.';
    end if;
  end if;
  return new;
end $$;

create or replace function create_forum_post(forum uuid, ptitle text, body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare f channels%rowtype; pid uuid;
begin
  select * into f from channels where id = forum;
  if not found or f.kind <> 'forum' or f.parent_id is not null then raise exception 'That is not a forum'; end if;
  if not is_group_member(f.group_id) then raise exception 'You are not in that group'; end if;
  if exists (select 1 from profiles where id = auth.uid() and banned_at is not null) then raise exception 'Your account cannot post'; end if;
  perform hit('forum_post', 10, interval '1 hour');
  if ptitle is null or char_length(btrim(ptitle)) not between 3 and 100 then raise exception 'Give the post a title (3 to 100 characters)'; end if;
  if body is null or btrim(body) = '' or char_length(body) > 4000 then raise exception 'Write the first message (up to 4000 characters)'; end if;
  insert into channels(group_id, category_id, name, position, kind, parent_id, title, created_by)
    values (f.group_id, f.category_id, 'post-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), 0, 'text', forum, btrim(ptitle), auth.uid()) returning id into pid;
  insert into messages(channel_id, author_id, content) values (pid, auth.uid(), btrim(body));
  return pid;
end $$;

create or replace function forum_posts(forum uuid) returns table (id uuid, title text, created_at timestamptz, created_by uuid, username text, display_name text, avatar_url text, pinned boolean, locked boolean, replies bigint, last_at timestamptz, preview text)
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_group_member(channel_group(forum)) then raise exception 'You are not in that group'; end if;
  return query
    select c.id, c.title, c.created_at, c.created_by, p.username, p.display_name, p.avatar_url, c.pinned, c.read_only,
      greatest((select count(*) from messages m where m.channel_id = c.id) - 1, 0),
      coalesce((select max(m.created_at) from messages m where m.channel_id = c.id), c.created_at),
      (select left(m.content, 160) from messages m where m.channel_id = c.id order by m.created_at limit 1)
    from channels c left join profiles p on p.id = c.created_by
    where c.parent_id = forum
    order by c.pinned desc, 11 desc limit 200;
end $$;

create or replace function set_forum_post(pid uuid, pin boolean, lock boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c channels%rowtype; mod boolean;
begin
  select * into c from channels where id = pid and parent_id is not null;
  if not found then raise exception 'Post not found'; end if;
  mod := is_group_founder(c.group_id) or has_perm(c.group_id, 'forum') or has_perm(c.group_id, 'channels') or has_perm(c.group_id, 'messages');
  if not (mod or c.created_by = auth.uid()) then raise exception 'Not allowed'; end if;
  if pin is not null then
    if not mod then raise exception 'Only moderators can pin posts'; end if;
    update channels set pinned = pin where id = pid;
  end if;
  if lock is not null then update channels set read_only = lock where id = pid; end if;
end $$;

create or replace function delete_forum_post(pid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c channels%rowtype;
begin
  select * into c from channels where id = pid and parent_id is not null;
  if not found then raise exception 'Post not found'; end if;
  if not (c.created_by = auth.uid() or is_group_founder(c.group_id) or has_perm(c.group_id, 'forum') or has_perm(c.group_id, 'channels')) then raise exception 'Not allowed'; end if;
  delete from channels where id = pid;
end $$;
grant execute on function set_channel_kind(uuid, text), create_forum_post(uuid, text, text), forum_posts(uuid), set_forum_post(uuid, boolean, boolean), delete_forum_post(uuid) to authenticated;
