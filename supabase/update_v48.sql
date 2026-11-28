-- Update 48: forward a message to another channel.
-- Safe to run more than once. Run it in the Supabase SQL editor after update_v47.sql.
-- A forwarded message is a normal message with a small "Forwarded from" label.
alter table messages add column if not exists forwarded_from text check (forwarded_from is null or char_length(forwarded_from) <= 60);
