-- v61: a shared cache for link previews, so each link is fetched once a day instead of once per reader.
-- Only the link-preview function (service role) reads or writes it, so nobody can plant a fake card.
create table if not exists link_previews (
  url text primary key,
  data jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table link_previews enable row level security;

-- The function calls this (as the signed-in person) before fetching a page that is not cached.
create or replace function link_preview_hit() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform hit('preview', 60, interval '1 minute');
end $$;
grant execute on function link_preview_hit() to authenticated;
notify pgrst, 'reload schema';
