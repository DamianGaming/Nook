-- Update 41: automod and raid protection for groups.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v40.sql.
-- The founder (and anyone with "Manage messages") is never blocked. Bots are not checked.
create table if not exists group_automod (
  group_id uuid primary key references groups(id) on delete cascade,
  cfg jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table group_automod enable row level security;
drop policy if exists "automod read" on group_automod;
create policy "automod read" on group_automod for select to authenticated using (is_group_founder(group_id) or has_perm(group_id, 'customize'));

alter table groups add column if not exists raid_until timestamptz;

create or replace function set_automod(gid uuid, new_cfg jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare words text[]; clean jsonb;
begin
  if not (is_group_founder(gid) or has_perm(gid, 'customize')) then raise exception 'Not allowed'; end if;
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
end $$;
grant execute on function set_automod(uuid, jsonb) to authenticated;

create or replace function automod_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare gid uuid; c jsonb; txt text; w text;
begin
  if new.channel_id is null or new.content is null then return new; end if;
  if tg_op = 'UPDATE' and new.content = old.content then return new; end if;
  if exists (select 1 from profiles where id = new.author_id and is_bot) then return new; end if;
  select group_id into gid from channels where id = new.channel_id;
  select cfg into c from group_automod where group_id = gid;
  if c is null then return new; end if;
  if exists (select 1 from group_members where group_id = gid and user_id = new.author_id and (role = 'founder' or 'messages' = any(perms))) then return new; end if;
  -- stickers, polls, embeds and Giphy GIFs are made by the app, not typed
  if left(new.content, 1) = '<' or new.content ~* '^https://media\d*\.giphy\.com/' then return new; end if;
  txt := lower(new.content);
  if coalesce((c ->> 'links')::boolean, false) and txt ~ '(https?://|www\.)[^\s]+' then
    raise exception 'This group does not allow links in messages.';
  end if;
  if coalesce((c ->> 'mentions')::int, 0) > 0
     and (select count(*) from regexp_matches(txt, '@[a-z0-9_]{2,}', 'g')) > (c ->> 'mentions')::int then
    raise exception 'Too many mentions in one message (this group allows %).', (c ->> 'mentions');
  end if;
  for w in select jsonb_array_elements_text(coalesce(c -> 'words', '[]')) loop
    if position(w in txt) > 0 then raise exception 'That message contains a word this group blocks.'; end if;
  end loop;
  if tg_op = 'INSERT' and coalesce((c ->> 'repeats')::boolean, false) and exists (
    select 1 from messages m where m.author_id = new.author_id and m.channel_id = new.channel_id
      and lower(m.content) = txt and m.created_at > now() - interval '2 minutes') then
    raise exception 'Please do not repeat the same message.';
  end if;
  return new;
end $$;
drop trigger if exists messages_automod on messages;
create trigger messages_automod before insert or update of content on messages for each row execute function automod_check();

-- Raid protection: a burst of new people pauses joining for a while.
create or replace function automod_raid() returns trigger
language plpgsql security definer set search_path = public as $$
declare c jsonb; until_ timestamptz;
begin
  if new.role <> 'member' then return new; end if;
  if exists (select 1 from profiles where id = new.user_id and is_bot) then return new; end if;
  select cfg into c from group_automod where group_id = new.group_id;
  if c is null or not coalesce((c ->> 'raid')::boolean, false) then return new; end if;
  select raid_until into until_ from groups where id = new.group_id;
  if until_ is not null and until_ > now() then
    raise exception 'This group has paused new members for a few minutes. Please try again soon.';
  end if;
  if (select count(*) from group_members where group_id = new.group_id and role = 'member' and joined_at > now() - interval '2 minutes') >= 10 then
    update groups set raid_until = now() + interval '10 minutes' where id = new.group_id; -- this join goes through; the next ones wait
    perform audit_add(new.group_id, 'raid', null, 'Joining paused for 10 minutes after a burst of new members');
  end if;
  return new;
end $$;
drop trigger if exists group_members_raid on group_members;
create trigger group_members_raid before insert on group_members for each row execute function automod_raid();
