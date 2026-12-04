-- v56: roles can be shown as their own section in the member list. Safe to run again.
alter table group_roles add column if not exists hoist boolean not null default false;

create or replace function set_role_hoist(rid uuid, show_separately boolean) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from group_roles where id = rid;
  if gid is null or not is_group_founder(gid) then raise exception 'Only the founder can change roles'; end if;
  update group_roles set hoist = show_separately where id = rid;
end $$;
