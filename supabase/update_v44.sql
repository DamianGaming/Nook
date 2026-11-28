-- Update 44: group insights for founders (and anyone who can customise the group).
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v43.sql.
-- Everything is counted, nothing is read: no message text leaves the database.
create or replace function group_insights(gid uuid) returns jsonb
language plpgsql security definer stable set search_path = public as $$
begin
  if not (is_group_founder(gid) or has_perm(gid, 'customize')) then raise exception 'Not allowed'; end if;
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
end $$;
grant execute on function group_insights(uuid) to authenticated;
