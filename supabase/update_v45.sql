-- Update 45: a mentions inbox: every recent message in your groups that @mentions you, @everyone or @here.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v44.sql.
create or replace function my_mentions(lim int default 40) returns table (
  id uuid, channel_id uuid, channel_name text, group_id uuid, group_name text, author_id uuid, content text, created_at timestamptz, direct boolean)
language plpgsql stable security definer set search_path = public as $$
declare uname text; pat text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select username into uname from profiles where profiles.id = auth.uid();
  pat := '(^|[^a-z0-9_])@(' || uname || '|everyone|here)([^a-z0-9_]|$)';
  return query
    select m.id, m.channel_id, c.name, g.id, g.name, m.author_id, m.content, m.created_at,
           (m.content ~* ('(^|[^a-z0-9_])@' || uname || '([^a-z0-9_]|$)')) as direct
    from messages m
    join channels c on c.id = m.channel_id
    join groups g on g.id = c.group_id
    join group_members gm on gm.group_id = g.id and gm.user_id = auth.uid()
    where m.created_at > now() - interval '30 days'
      and m.author_id <> auth.uid()
      and left(m.content, 1) <> '<'
      and m.content ~* pat
      and not is_blocked_between(auth.uid(), m.author_id)
    order by m.created_at desc
    limit least(greatest(coalesce(lim, 40), 1), 100);
end $$;
grant execute on function my_mentions(int) to authenticated;
