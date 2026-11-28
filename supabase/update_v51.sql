-- v51: illustrated avatar decorations (32, eight of them with an animated version).
-- The value is 'none', '<id>' (still) or '<id>~a' (animated). The old drawn ones are retired:
-- the crown becomes Gilded Crown, the rest are cleared. Safe to run again.
alter table profiles drop constraint if exists profiles_deco_check;
update profiles set deco = 'gilded-crown' where deco = 'crown';
update profiles set deco = 'none' where deco in ('halo','ears','sprout','bow','antenna','sparkles','hearts','wreath');
alter table profiles add constraint profiles_deco_check check (deco in ('none','arcade-glow','beat-drop','bunny-bows','captains-charm','catnap','celestial-wings','cocoa-season','coral-kingdom','cosmic-voyage','crimson-imp','fern-dragon','forest-lantern','fox-dreams','gilded-crown','glacier-gems','koi-blossom','little-phantom','magic-elixir','midnight-rose','moonlit-dream','neon-visor','night-shift','petal-drift','pond-pal','rainy-mood','raven-feathers','ribbon-kitty','starfall','starweaver','sunblade','sunflower-buzz','wildfire','arcade-glow~a','catnap~a','celestial-wings~a','cosmic-voyage~a','glacier-gems~a','magic-elixir~a','moonlit-dream~a','starfall~a'));
