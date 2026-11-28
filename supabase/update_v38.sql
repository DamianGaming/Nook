-- Update 38: download everything you have in Nook.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v37.sql.
create or replace function export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); out jsonb;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'muted_until' from profiles p where p.id = uid),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'joined', gm.joined_at)) from group_members gm join groups g on g.id = gm.group_id where gm.user_id = uid), '[]'),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('requester', f.requester, 'addressee', f.addressee, 'status', f.status)) from friendships f where uid in (f.requester, f.addressee)), '[]'),
    'group_messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'channel', m.channel_id, 'content', m.content, 'at', m.created_at) order by m.created_at) from (select * from messages where author_id = uid and channel_id is not null order by created_at desc limit 20000) m), '[]'),
    'dm_messages_you_sent', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'dm', m.dm_id, 'content', m.content, 'at', m.created_at) order by m.created_at) from (select * from messages where author_id = uid and dm_id is not null order by created_at desc limit 20000) m), '[]')
  ) into out;
  return out;
end $$;
grant execute on function export_my_data() to authenticated;
