-- v68: people can reorder their badges and hide the ones they do not want to show.
-- Stored as {"order": ["early", "supporter"], "hidden": ["sprout"]}. Hiding only changes what is shown: staff powers still come from the real badge.

alter table profiles add column if not exists badge_prefs jsonb not null default '{}'::jsonb;
alter table profiles drop constraint if exists profiles_badge_prefs_check;
alter table profiles add constraint profiles_badge_prefs_check check (
  jsonb_typeof(badge_prefs) = 'object' and octet_length(badge_prefs::text) <= 600
  and (not badge_prefs ? 'order' or jsonb_typeof(badge_prefs->'order') = 'array')
  and (not badge_prefs ? 'hidden' or jsonb_typeof(badge_prefs->'hidden') = 'array')
);
notify pgrst, 'reload schema';
