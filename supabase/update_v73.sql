-- Nook v73: update notes are sent as a message from Nook.
-- Staff publish an update note. Each person gets it once, as a direct message from the official Nook account,
-- the next time they open Nook. Run after update_v72.sql. Safe to run more than once.

create table if not exists changelog_posts (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 1500),
  created_at timestamptz not null default now()
);
alter table changelog_posts enable row level security;   -- no policies: only the functions below touch it

create table if not exists nook_updates_seen (
  user_id uuid primary key references profiles(id) on delete cascade,
  last_id bigint not null default 0
);
alter table nook_updates_seen enable row level security; -- no policies: only the functions below touch it

-- New accounts start up to date, so they get the welcome note and not a pile of old notes.
create or replace function nook_welcome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_bot or new.is_system or coalesce(new.is_webhook, false) then return new; end if;
  insert into nook_updates_seen (user_id, last_id) values (new.id, coalesce((select max(id) from changelog_posts), 0)) on conflict do nothing;
  perform nook_dm(new.id, 'Welcome to Nook! Make a group chat or join one with an invite code, and add friends from their profile. Open Settings to change your picture, banner and badges. If anything looks wrong, use Report on a message and our team will take a look.');
  return new;
end $$;

-- Called by the app when it opens. Sends any update notes this person has not had yet, as messages from Nook.
create or replace function nook_send_updates() returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); last bigint; r record; n integer := 0;
begin
  if me is null then return 0; end if;
  if exists (select 1 from profiles where id = me and (is_bot or coalesce(is_webhook, false))) then return 0; end if;
  select last_id into last from nook_updates_seen where user_id = me;
  if last is null then last := 0; end if;
  for r in select id, title, body from changelog_posts where id > last order by id loop
    perform nook_dm(me, 'What''s new in Nook: ' || r.title || E'\n\n' || r.body);
    last := r.id; n := n + 1;
  end loop;
  insert into nook_updates_seen (user_id, last_id) values (me, last) on conflict (user_id) do update set last_id = excluded.last_id;
  return n;
end $$;
grant execute on function nook_send_updates() to authenticated;

-- Staff publish an update note. People get it the next time they open Nook.
create or replace function admin_publish_update(note_title text, note_body text) returns bigint
language plpgsql security definer set search_path = public as $$
declare nid bigint;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  note_title := btrim(coalesce(note_title, '')); note_body := btrim(coalesce(note_body, ''));
  if char_length(note_title) not between 1 and 80 then raise exception 'The title needs 1 to 80 characters'; end if;
  if char_length(note_body) not between 1 and 1500 then raise exception 'The note needs 1 to 1500 characters'; end if;
  insert into changelog_posts (title, body) values (note_title, note_body) returning id into nid;
  perform log_admin('publish_update', nid::text, left(note_title, 200));
  return nid;
end $$;
grant execute on function admin_publish_update(text, text) to authenticated;

-- The notes from this round, so existing people hear about them.
insert into changelog_posts (title, body)
select 'Edit things where they live',
  E'- Your status dot on your picture is the status picker, and your status message is typed into the speech bubble.\n- Badges can be reordered or hidden right where they show on your card.\n- Avatar decorations, name styles and card colours open from buttons on the card itself.\n- Official messages from Nook, like this one, arrive here.'
where not exists (select 1 from changelog_posts);
