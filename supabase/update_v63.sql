-- v63: custom soundboard sounds. A group's people with the emoji power upload short clips; everyone in the group can play them
-- in any call they are in, including private calls. The clips live in the existing media bucket, so nothing else to set up.
create table if not exists group_sounds (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 24),
  url text not null check (char_length(url) <= 500 and url like '%/storage/v1/object/public/media/%/sound-%'),
  ms integer not null check (ms between 100 and 8000),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists group_sounds_group on group_sounds (group_id, created_at);
alter table group_sounds enable row level security;
drop policy if exists "sounds read" on group_sounds;
create policy "sounds read" on group_sounds for select to authenticated using (is_group_member(group_id));
drop policy if exists "sounds add" on group_sounds;
create policy "sounds add" on group_sounds for insert to authenticated
  with check ((has_perm(group_id, 'emoji') or is_group_founder(group_id)) and created_by = auth.uid());
drop policy if exists "sounds remove" on group_sounds;
create policy "sounds remove" on group_sounds for delete to authenticated using (has_perm(group_id, 'emoji') or is_group_founder(group_id));

create or replace function limit_group_sounds() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from group_sounds where group_id = new.group_id) >= 24 then
    raise exception 'A group can have up to 24 sounds';
  end if;
  new.name := btrim(new.name);
  return new;
end $$;
drop trigger if exists limit_group_sounds on group_sounds;
create trigger limit_group_sounds before insert on group_sounds for each row execute function limit_group_sounds();
notify pgrst, 'reload schema';
