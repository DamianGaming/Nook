-- Update 39: staff "Health" view: a week of activity, what is busiest right now, how big things are getting.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v38.sql.
create or replace function admin_health() returns jsonb
language plpgsql security definer stable set search_path = public as $$
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  return jsonb_build_object(
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d::date,
        'messages', (select count(*) from messages m where m.created_at >= d and m.created_at < d + interval '1 day'),
        'signups', (select count(*) from profiles p where not p.is_bot and p.created_at >= d and p.created_at < d + interval '1 day'),
        'commands', (select count(*) from interactions i where i.created_at >= d and i.created_at < d + interval '1 day')
      ) order by d), '[]')
      from generate_series(date_trunc('day', now()) - interval '6 days', date_trunc('day', now()), interval '1 day') d),
    'busy_now', (select coalesce(jsonb_agg(jsonb_build_object('action', key, 'times', n, 'people', u) order by n desc), '[]')
      from (select key, count(*) n, count(distinct user_id) u from rate_events where at > now() - interval '1 hour' group by key order by count(*) desc limit 8) b),
    'active_1h', (select count(distinct user_id) from rate_events where at > now() - interval '1 hour'),
    'errors_24h', (select coalesce(sum(1), 0) from client_errors where created_at > now() - interval '24 hours'),
    'open_reports', (select count(*) from reports where not resolved),
    'bots_total', (select count(*) from bots),
    'db_bytes', pg_database_size(current_database()),
    'biggest_tables', (select coalesce(jsonb_agg(jsonb_build_object('table', relname, 'bytes', sz) order by sz desc), '[]')
      from (select c.relname, pg_total_relation_size(c.oid) sz from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r' order by sz desc limit 5) t)
  );
end $$;
grant execute on function admin_health() to authenticated;
