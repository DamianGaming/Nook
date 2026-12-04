-- v69: per-group nicknames. Anyone can set their own in a group; people who manage members (founder or Administrator) can set or clear others'.
-- The nickname only changes how the person is named inside that group. Their account name and username stay the same.

alter table group_members add column if not exists nickname text;
alter table group_members drop constraint if exists group_members_nickname_check;
alter table group_members add constraint group_members_nickname_check check (nickname is null or (char_length(nickname) between 1 and 32 and nickname = btrim(nickname)));

create or replace function set_nickname(gid uuid, uid uuid, nick text) returns void
language plpgsql security definer set search_path = public as $$
declare clean text := nullif(btrim(coalesce(nick, '')), '');
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not is_group_member(gid) then raise exception 'You are not in this group'; end if;
  if uid <> auth.uid() and not (is_group_admin(gid) or has_perm(gid, 'members')) then
    raise exception 'You cannot change other people''s nicknames here';
  end if;
  if clean is not null and char_length(clean) > 32 then raise exception 'Nicknames can be up to 32 characters'; end if;
  if exists (select 1 from group_members where group_id = gid and user_id = uid and timeout_until is not null and timeout_until > now()) and uid = auth.uid() then
    raise exception 'You cannot change your nickname while timed out';
  end if;
  update group_members set nickname = clean where group_id = gid and user_id = uid;
  if not found then raise exception 'That person is not in this group'; end if;
end $$;
revoke all on function set_nickname(uuid, uuid, text) from public;
grant execute on function set_nickname(uuid, uuid, text) to authenticated;
notify pgrst, 'reload schema';
