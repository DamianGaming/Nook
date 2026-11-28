-- v50: multi-image posts. A message keeps its first image in attachment_url
-- and up to three more in extra_attachments (so older clients still see one).
-- Safe to run again.
alter table messages add column if not exists extra_attachments text[] not null default '{}';

create or replace function extra_attachments_ok(urls text[]) returns boolean
language sql immutable as $$
  select cardinality(urls) <= 3 and not exists (
    select 1 from unnest(urls) u
    where u is null or char_length(u) > 500 or u not like '%/storage/v1/object/public/media/%'
  )
$$;

alter table messages drop constraint if exists messages_extra_attachments_ok;
alter table messages add constraint messages_extra_attachments_ok check (
  extra_attachments_ok(extra_attachments)
  and (cardinality(extra_attachments) = 0 or attachment_url is not null)
);
