-- v54: optional time zone on profiles, so people can show their local time on their card and in member lists.
-- Empty means hidden. Safe to run again.
alter table profiles add column if not exists timezone text;
alter table profiles drop constraint if exists profiles_timezone_check;
alter table profiles add constraint profiles_timezone_check check (
  timezone is null or (char_length(timezone) between 3 and 64 and timezone ~ '^[A-Za-z][A-Za-z0-9_+-]*(/[A-Za-z0-9_+-]+){0,2}$')
);
