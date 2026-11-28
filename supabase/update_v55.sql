-- v55: avatar frames are retired (decorations replace them), and names get more fonts plus an effect.
-- The frame columns stay in the table but are no longer used or shown. Safe to run again.
update profiles set frame = 'none', frame_color = null where frame <> 'none' or frame_color is not null;

alter table profiles drop constraint if exists profiles_name_font_check;
alter table profiles add constraint profiles_name_font_check check (name_font in (
  'default','round','bold','serif','elegant','classic','mono','typewriter','hand','script','cartoon','poster','wide','smallcaps','tech'
));

alter table profiles add column if not exists name_effect text not null default 'none';
alter table profiles drop constraint if exists profiles_name_effect_check;
alter table profiles add constraint profiles_name_effect_check check (name_effect in ('none','glow','shadow','outline','underline','marker'));
