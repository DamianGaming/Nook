-- v60: polls repair. Voting, results, who voted and ending a poll no longer depend on row-level rules for the poll table, and the API is told to reload.
create table if not exists poll_votes (
  message_id uuid not null references messages(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  opt smallint not null,
  voted_at timestamptz not null default now(),
  primary key (message_id, user_id, opt)
);
alter table poll_votes enable row level security;

create or replace function poll_can_see(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from messages m
    where m.id = mid and ((m.channel_id is not null and is_group_member(channel_group(m.channel_id))) or (m.dm_id is not null and is_dm_member(m.dm_id)))
  )
$$;

create or replace function poll_info(mid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t text;
begin
  if not poll_can_see(mid) then raise exception 'That poll is not available'; end if;
  select content into t from messages where id = mid;
  if t is null or left(t, 6) <> '<poll>' then raise exception 'That is not a poll'; end if;
  return substr(t, 7)::jsonb;
exception when invalid_text_representation then raise exception 'That is not a poll';
end $$;

create or replace function poll_toggle(mid uuid, o int) returns void
language plpgsql security definer set search_path = public as $$
declare info jsonb; n int; ends timestamptz; multi boolean; have int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform hit('vote', 60, interval '1 minute');
  info := poll_info(mid);
  n := jsonb_array_length(info->'o');
  multi := coalesce((info->>'m')::boolean, false);
  begin ends := (info->>'e')::timestamptz; exception when others then ends := null; end;
  if ends is not null and ends <= now() then raise exception 'This poll has ended'; end if;
  if o is null then delete from poll_votes where message_id = mid and user_id = auth.uid(); return; end if;
  if o < 0 or o >= n then raise exception 'That option does not exist'; end if;
  if multi then
    delete from poll_votes where message_id = mid and user_id = auth.uid() and opt = o;
    if not found then insert into poll_votes(message_id, user_id, opt) values (mid, auth.uid(), o); end if;
  else
    select count(*) into have from poll_votes where message_id = mid and user_id = auth.uid() and opt = o;
    delete from poll_votes where message_id = mid and user_id = auth.uid();
    if have = 0 then insert into poll_votes(message_id, user_id, opt) values (mid, auth.uid(), o); end if;
  end if;
end $$;

create or replace function poll_vote(mid uuid, o int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform poll_toggle(mid, o);
end $$;

drop function if exists poll_results(uuid[]);
create or replace function poll_results(ids uuid[]) returns table (message_id uuid, opt smallint, n bigint, mine boolean, voters bigint)
language sql stable security definer set search_path = public as $$
  select v.message_id, v.opt, count(*), bool_or(v.user_id = auth.uid()),
         (select count(distinct x.user_id) from poll_votes x where x.message_id = v.message_id)
  from poll_votes v where v.message_id = any(ids) and poll_can_see(v.message_id) group by v.message_id, v.opt
$$;

create or replace function poll_voters(mid uuid) returns table (opt smallint, user_id uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  if not poll_can_see(mid) then return; end if;
  if coalesce((poll_info(mid)->>'a')::boolean, false) then return; end if;
  return query select v.opt, v.user_id from poll_votes v where v.message_id = mid order by v.voted_at limit 200;
end $$;

create or replace function poll_close(mid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare info jsonb;
begin
  if not exists (select 1 from messages m where m.id = mid and m.author_id = auth.uid()) then raise exception 'Only the person who posted the poll can end it'; end if;
  info := poll_info(mid);
  update messages set content = '<poll>' || (info || jsonb_build_object('e', now()))::text where id = mid;
end $$;

grant execute on function poll_can_see(uuid), poll_info(uuid), poll_toggle(uuid, int), poll_vote(uuid, int), poll_results(uuid[]), poll_voters(uuid), poll_close(uuid) to authenticated;
notify pgrst, 'reload schema';
