# Nook

A free, web-only chat app: private DMs and group chats with categories and channels. No servers.

## Setup

1. Create a free project at supabase.com.
2. In the Supabase **SQL editor**, run these files in this order (`schema.sql` is for the first run only; the others are safe to re-run):
   1. `supabase/schema.sql`
   2. `supabase/fix_profiles.sql`
   3. `supabase/update_media.sql`
   4. `supabase/update_v3.sql`
   5. `supabase/update_v4.sql` (calls)
   6. `supabase/update_v5.sql` (keeps the voice roster accurate in background tabs)
   7. `supabase/update_v6.sql` (group voice rooms, drag-and-drop saving, badges, statuses)
   8. `supabase/update_v7.sql` (friends)
   9. `supabase/update_v8.sql` (social links on profiles)
   10. `supabase/update_v9.sql` (video uploads up to 50 MB, avatar frames, name fonts, card themes)
   11. `supabase/update_v10.sql` (voice messages and audio files, gradient name colour, frame colour)
   12. `supabase/update_v11.sql` (end-to-end encrypted DMs, group banners, terms acceptance, report categories, data export)
   13. `supabase/update_v12.sql` (custom emoji, Staff badge, per-member group permissions, channel and group customisation)
   14. `supabase/update_v13.sql` (automatic always-on encryption, staff admin panel, picture icons for channels)
   15. `supabase/update_v14.sql` (staff two-factor requirement, announcements, group tools, signup chart)
   16. `supabase/update_v15.sql` (activity statuses, unread @mention counts)
   17. `supabase/update_v16.sql` (automatic activity, on/off switch)
   18. `supabase/update_v17.sql` (instant message deletes for everyone)
   19. `supabase/update_v18.sql` (automatic activity marker, used by the desktop app and calls)
   20. `supabase/update_v19.sql` (program icon on automatic activity, steady start time)
   21. `supabase/update_v20.sql` (several activities at once, "Using" an app)
   22. `supabase/update_v21.sql` (reactions with any emoji, pinned messages, whole-group search, per-chat notification settings, timeouts, bulk delete and activity log, rate limits, web push table, error log)
   23. `supabase/update_v22.sql` (shared music queue for calls)
   24. `supabase/update_v23.sql` (group invite previews)
   25. `supabase/update_v24.sql` (bots, threads, polls, saved messages, search filters, welcome/rules, stickers)
   26. `supabase/update_v25.sql` (many more bot abilities; also tidies away the voice rooms that v24 briefly had)
   27. `supabase/update_v26.sql` (favourite GIFs, bot default permissions, even more bot abilities)
   28. `supabase/update_v27.sql` (slash commands, buttons and menus, hidden replies)
   29. `supabase/update_v28.sql` (removes the old built-in bot storage)
   30. `supabase/update_v29.sql` (200 commands per bot, bots show online, Activities)
   31. `supabase/update_v30.sql` (four more Activities)
   32. `supabase/update_v31.sql` (bigger staff panel, site settings, forms for bots, bot status)
3. Copy `.env.example` to `.env` and add your project URL and anon key (Project Settings, then API).
4. `npm install` then `npm run dev`.
5. Calls need a little extra setup, see `CALLS_SETUP.md`.
6. Deploy: connect the repo to Netlify (`netlify.toml` is included) or upload `dist/` after `npm run build`. Set the two env vars there, and add your site URL in Supabase under Authentication, URL Configuration (needed for password reset links).

## What works

- Accounts, password reset, change username (every 14 days) and password, delete account
- DMs by username, group chats with categories and channels, invite codes (founder can regenerate)
- No true owner: the **founder** manages channels, categories, topics, members and can delete messages; everyone else has equal chat abilities; the role can be passed on
- Profiles: picture and banner uploads (animated GIF/WebP supported), display name, pronouns, bio, status, colours, live preview
- Online, idle and do-not-disturb presence (idle after 5 quiet minutes, invisible hides you)
- Unread badges (per channel, group and DM), tab title count, optional desktop notifications
- Typing indicators, replies, reactions, image attachments (button, paste or drag and drop), links, `code` and **bold**
- Message search, date dividers, jump to latest, edit with the up arrow, load older history
- Reports, blocking (with an unblock list), rate limiting, community guidelines screen
- Voice and video calls in DMs (rings the other person) and one voice room per group (join from the top of the group's sidebar, see who is in it), camera, mic, deafen, screen sharing on desktop browsers (LiveKit); calls rejoin by themselves after a tab sleep or network drop
- Voice and video settings (devices, noise suppression, volume, test mic) and call sounds, all synthesised so there are no audio files
- In-app confirmations, prompts and toasts instead of browser popups (`src/dialog.jsx`)
- Nooky, the mascot (V2 artwork): `src/components/Mascot.jsx` picks a sticker from `public/mascot/` by `mood` (happy, wink, wave, sleepy, oops, wow, love, celebrate, laugh, sad, angry, thinking, gaming, music, reading, cosy, error). With `animated`, happy/wink/wave/love/celebrate play a short WebP loop; reduced motion shows the still. The favicon and install icons are made from the same artwork.
- Friends: add by username, accept requests, and friends appear in your private chats (profile cards have an Add friend button)
- One Settings screen (gear by your name): profile, account, voice and video, notifications and sounds, privacy, about
- Messages send, edit and delete instantly (delete has a 5 second Undo); replies to you and reactions on your messages are highlighted
- Social links on profiles (up to 5, set in Settings, My profile), and a roomier profile card
- Right-click menus on messages, channels, categories, private chats and members
- Offline banner, installable on phones and desktops (Add to Home Screen), responsive layout

## Styling

All UI rules (tokens, spacing, motion, performance, accessibility) are in `STYLE_GUIDE.md`. Follow it for any new UI. Colours and timings live as variables at the top of `src/styles.css`.

## Before a public launch

- Replace the guidelines text with proper Terms of Service and a Privacy Policy, and add a contact address for reports. Get legal advice on wording (UK Online Safety Act, UK GDPR).
- Reports are stored in the `reports` table (Supabase, Table editor). Decide who reviews them and how quickly.
- Image uploads are public-by-URL. Consider adding moderation or scanning if the community grows.
- Deleting an account removes its messages and profile but not its uploaded files from storage; clean these up periodically.
- Free-tier limits apply (Supabase database, storage and realtime connections).

## Badges

Badges are shown on profiles. Nobody can give themselves one; you hand them out in the Supabase SQL editor:

```sql
update profiles set badges = array['team','early'] where username = 'damian';
```

Available: `team`, `early`, `supporter`, `bughunter`, `creator`. Automatic ones (Fresh Sprout, One Year In, All Set Up, group Founder) need no setup. Add more in `src/badges.jsx`.

## Video, emoji and profile style

- **Videos:** MP4, WebM and MOV up to 50 MB can be attached in chats (button, drag and drop, or paste). They play in Nook's own player: seek bar, volume, speed, picture in picture, download, full screen, and keyboard shortcuts (space, arrows, M, F). Run `update_v9.sql` first so storage accepts them. Supabase's free plan caps uploads at 50 MB.
- **Emoji:** type `:smile:` and it turns into the emoji. Typing `:smi` shows suggestions (arrow keys then Enter or Tab). The list loads only when you first type a colon.
- **Voice messages and audio:** tap the mic in the message box to record (up to 5 minutes), then send, or bin it. MP3, M4A, WAV and OGG files up to 50 MB can be attached and play in a small player with a waveform and speed control. Needs `update_v10.sql`.
- **Profile style** (Settings, Profile style): avatar frames (some take your own colour), name fonts, a second name colour for a gradient, and card themes. They are stored on the profile and checked by the database, so only the listed options are accepted.
- **Badges:** hand out the given ones in the SQL editor, for example `update profiles set badges = array['team','mod','tester'] where username = 'damian';`. Given: team, early, supporter, bughunter, creator, mod, partner, tester, translator, champion. Automatic: sprout, month, halfyear, year, allset, linked, styled, storyteller, founder.
- Every profile card (popup, your menu, editor preview) is the same `CardBody` component in `ProfileUI.jsx`.

- The card in the menu above your name is a compact version on purpose; every other profile card is the full one.
- Unread badges: counts are refreshed when you come back to the tab, and the chat you are looking at is cleared as read.


## Privacy, safety and legal (v11)

- **End-to-end encryption (DMs only):** turn it on in Settings, Privacy and safety. Keys are made in the browser and locked with a passphrase Nook never sees. Text, voice messages and attachments in DMs are sealed; the server only holds scrambled data. Group chats and calls are encrypted in transit only, not end-to-end. If someone forgets their passphrase they must reset, and older encrypted messages are lost. Compare safety numbers to verify a contact.
- **Legal pages:** Terms, Privacy, Guidelines, Copyright and Safety live at `#/terms`, `#/privacy`, `#/rules`, `#/copyright`, `#/safety`. Sign-up needs an age (13+) and terms tick, and everyone is asked again when `TERMS_VERSION` in `src/legal/config.js` changes.
- **Set these env vars before launch:** `VITE_CONTACT_EMAIL`, `VITE_COMPANY_NAME`, `VITE_COMPANY_ADDRESS`, `VITE_LEGAL_JURISDICTION` (default England and Wales).
- **Not legal advice:** the policies are a strong, plain-language starting point. Have a qualified lawyer review them for where you operate.
- **Reports, group banners, data export and Light screen-share quality** all arrive with `update_v11.sql` and this version. Redeploy the `livekit-token` function so call tiles show frames and name styles.

## Emoji, permissions and customisation (v12)

- **Emoji button** in the message box opens a picker with search, recents, every standard emoji, and your groups' custom emoji. Typing `:name:` still works, with suggestions.
- **Custom emoji:** people with the Manage emoji permission add pictures (under 256 KB, up to 50 per group) in Group settings. They can be used in any group and in DMs, and show for people outside the group too (messages store `<e:ID:name>`).
- **Permissions, no roles:** the founder switches individual powers on per member in Group settings, Members, Permissions: manage channels, manage messages, manage emoji, create invites, remove members, customise the group. The founder always has all of them.
- **Channel settings** (sliders icon on a channel): name, topic, icon, slowmode, and read-only announcement channels. **Group settings** also gain a description and group colour.
- **Staff badge:** an official gradient badge, only given from the SQL editor: `update profiles set badges = array['staff'] where username = 'yourname';`
- Badges show as a short row with a +N chip in chat, and as full labelled pills on profile cards, most important first.


## Always-on encryption, staff panel, channel pictures (v13)

- **Encryption is always on.** Keys are created automatically the first time someone opens Nook and follow them to every device, with nothing to type. Each person's key backup is opened by a random secret kept in their own row (`key_secrets`). That means encrypted DMs are unreadable to the database and to normal staff access, but the person running the Supabase project could technically unlock them. People who want it to be impossible can add their own passphrase in Settings, Privacy and safety (then only they can unlock it, and a forgotten passphrase means lost history). Signing out wipes the key from that browser. The Privacy Policy says all of this plainly, so keep it in sync if you change the design.
- **Staff panel:** people with the `staff` badge see a shield button next to Settings. It has Reports (resolve, reopen, delete the reported message, suspend), People (search, suspend, lift, give or remove badges), Overview (counts) and Log (every action, with who did it). The checks are enforced in the database (`is_staff()`), not just hidden in the page. Suspended accounts can read but not send.
- **Channel pictures:** Channel settings has a picture upload, shown in the sidebar and header. A picture wins over the symbol.
- **Speed:** fewer re-renders for names, badges and avatars, and the database connection is opened early.


## Two-factor, full end-to-end, more staff tools (v14)

- **Two-factor sign-in (authenticator app):** Settings, Privacy and safety, Set up two-factor (scan the QR, enter a code). After the password, a 6-digit check appears. Turn on TOTP in Supabase under Authentication, Multi-Factor first. If someone loses their phone, remove their factor in the Supabase dashboard (Authentication, Users).
- **Staff need two-factor:** `is_staff()` now also requires a two-factor session, so the staff panel stays locked until the person has set it up and signed in with a code.
- **Full end-to-end:** Settings, Switch to full end-to-end creates a recovery key (shown once, copy or download). The automatic secret is deleted, so only the person holds the key and Nook cannot unlock their messages. New devices need the recovery key (a passphrase of their own works too).
- **Staff panel additions:** Groups tab (search, member and channel counts, delete with a reason), Announce tab (a dismissible banner for everyone), CSV export of reports, and a 7-day signups chart.


## Encrypted calls, tidier panel (v14b)

- **Encrypted calls, like Discord:** one-to-one DM calls (voice, video and screen sharing) are end-to-end encrypted with LiveKit's built-in call encryption. The key is worked out on both devices from the two people's encryption keys and is never sent anywhere. A green "End-to-end encrypted" chip shows in the call. If either person has no key yet (or has not unlocked a passphrase account), the call falls back to normal transport encryption and the chip says so. Group voice channels are encrypted in transit only.
- Settings no longer shows the encryption heading twice, and the staff panel is a compact list.

## Home page and activity statuses (v15)

- Signed-out visitors land on a home page (`Landing.jsx`) with info about Nook, a **Use in web** button (opens sign in) and a **Download for Windows** button that only shows "coming soon" for now. Signed-in users skip it.
- **Activity status**: pick Playing, Listening, Watching, Streaming, Competing or Building plus a name from your profile menu. It shows on your profile card, in member lists and in Friends, and disappears after 24 hours. Needs `update_v15.sql`.
- **Automatic activity** (v16): while you are in a group call Nook shows "In a call in <group>", and "Sharing their screen in <group>" while you share. DM calls only say "a private call". Switch it off with **Show what I'm doing** in your profile menu. Activities you set yourself are never replaced. Needs `update_v16.sql`.
- **Home page when signed in**: profile menu, **Nook home page** (address `#/home`). It opens over the app so a running call keeps going.
- **Mentions**: `@username`, `@everyone` and `@here`. Unread mentions give a red badge on groups and channels, and persist across reloads via `mention_counts` in `update_v15.sql`.
- The call bar stays visible in group chats too, and voice rosters skip re-rendering when nothing changed.

## Voice presence, mentions, ping (v15)

- **See who is in voice from anywhere:** a green headphone badge with a count appears on a group's icon in the left bar when people are in its voice channel, and hovering shows who. The Home sidebar also has an "In voice now" list that jumps you to the group.
- **Ping and connection quality:** while in a call, the sidebar bar and the call header show your round trip to the call server in ms (green, amber, red), and each person's tile shows signal bars.
- **@mentions** in groups and DMs: type `@` to pick someone (arrow keys and Enter). `@everyone` and `@here` are offered to founders and people with Manage messages. Mentions are highlighted chips, messages that mention you get a gold edge, and in groups a red dot or badge marks channels where you were mentioned. They are plain text, so they work in encrypted DMs. The check for who may use `@everyone` happens in the app, so it is a courtesy and not a security control.

## Windows desktop app

**Step-by-step instructions to get the installer: see `WINDOWS_APP.md`** (double-click `desktop/build-windows.bat` on a Windows PC, or let GitHub build it).

The `desktop/` folder holds the Windows app. It is the website in its own window, running the very same built files, so every screen and feature is identical. The only differences are things that only make sense on a computer:

- **No home page.** It opens straight on sign in.
- **Automatic activity, any app.** Every 30 seconds the app takes one quick look at what is running and shows **everything that is true at once**, as a neat stack on your profile card: **Playing** a game (matched against about 180 popular games in `desktop/games.json`), **Streaming** (OBS, Streamlabs), **Listening to** *artist - song* on Spotify, **Using** the app you are working in (any app: Visual Studio Code, Photoshop, a game that is not on the list...), plus **In a call** or **Sharing their screen** from Nook itself. Each card shows the program's own icon (read from its `.exe`, saved as a tiny picture in your media folder), the name, and how long, counting up live.
  - "Using" is the app that stays in front for two checks in a row, so quick alt-tabbing is ignored. Only the app's name is shared, never window titles or contents (Spotify's song title is the one exception). It clears after 5 minutes away from the keyboard. The desktop itself, system parts, Nook and password managers are never shared.
  - **Your controls:** the profile menu switch **Show games and what I'm doing** turns all automatic activity off. The tray menu item **Show the app I am using (not just games)** turns off just the "Using" card. To hide particular apps, create `hidden-apps.json` in the app's data folder (`%APPDATA%\Nook`), like `["notepad", "My Banking App"]` (program name or the name shown). To teach it a game, create `custom-games.json` there, like `{ "mygame": "My Game" }` (program name without `.exe`, lower case).
  - It refreshes every few minutes and vanishes within about 15 minutes if the app closes. One you set yourself is separate and is never replaced. Needs `update_v18.sql`, `update_v19.sql` and `update_v20.sql`.
- **Tray icon.** Closing the window keeps Nook running in the tray, so calls and messages carry on. Right-click the tray icon for **Start with Windows**, **Check for updates** and **Quit**.
- **Taskbar flash** when something new arrives while Nook is in the background, and the tray tooltip shows the unread count.
- **Screen sharing picker.** Windows shows a "Choose what to share" window (sound is included when sharing a whole screen).
- **Automatic updates** from your GitHub releases. When an update has downloaded, a toast offers **Restart**; otherwise it installs the next time you quit.

### Publish it on GitHub (installer, updates and the download button)

1. Put the project in a GitHub repository. In **Settings, Secrets and variables, Actions** add the secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and optionally the variables `VITE_CONTACT_EMAIL` and `VITE_COMPANY_NAME`).
2. Set `"version"` in `desktop/package.json` (for example `0.1.0`), then push a tag with the same number: `git tag desktop-v0.1.0 && git push origin desktop-v0.1.0`.
3. The workflow **Build and publish Windows app** builds the installer and publishes a GitHub release containing `Nook-Setup.exe`. Every later tag becomes an update that installed apps pick up by themselves. Raise `"version"` each time.
4. Set `VITE_GITHUB_REPO=owner/repo` for the website and rebuild it. The home page's **Download for Windows** button then downloads the latest `Nook-Setup.exe` from your releases (it shows "coming soon" until then, and is not shown in the desktop app).

To build it on your own Windows PC instead: put your keys in `.env`, then in `desktop/` run `npm install` and `npm run dist` (installer in `desktop/release/`; set `NOOK_REPO=owner/repo` first if you want that copy to receive updates), or `npm start` to try it without installing.

Notes: confirmation and password-reset emails open in your browser, so finish them there and then sign in on the app. The installer is not code-signed, so Windows may show a SmartScreen warning on first run.

## Latest additions (v21)

- **Reactions with any emoji** (the "+" in the reaction bar opens the full picker, custom emoji included). **Platform icons** next to the status dot show whether someone is on the website or the desktop app.
- **Pinned messages** (pin button on a message for the founder, and in DMs for both people; pin list in the chat header). **Search** this channel or the **whole group**; clicking a result jumps to it, even from another channel. Encrypted DMs are searched on your device.
- **Notification settings** per group, channel or DM (all / mentions / mute for a while) from the bell in the chat header.
- **Moderation:** in Group settings > Members: timeouts (5 min to 1 week), delete someone's recent messages, and an activity log. Spam rate limits are enforced in the database.
- **Staff panel > Errors:** crashes people hit, grouped. Reporting sends only the error text and page name.
- **Appearance:** light, dark or match-my-device, plus an accent colour (Settings > Appearance). Big pictures are shrunk before upload; GIFs are never touched.
- **Voice keys:** push to talk (while Nook is in front) and, in the desktop app, global mute/deafen keys (Voice and video settings).
- **Alerts when Nook is closed:** see `WEB_PUSH.md`. The site is also installable (service worker) and opens offline-shell.
- **Backups:** `.github/workflows/backup.yml` saves the database weekly (private repositories only; it covers database tables, not uploaded files or login accounts, which Supabase backs up itself on paid plans).
- Not done: a custom title bar, a windowed (virtualised) message list, an on-device message cache and link embeds. The app remains fast with the lighter row rendering described below.

## Music in calls (v22)

Everyone in a call (group voice room or DM call) has a **music button** in the call controls. Anyone can paste a **YouTube link, a YouTube playlist link, or a direct link to an audio file** (.mp3, .m4a, .ogg, .wav). Songs join one shared queue and everyone in the call hears the same song at the same point. Anyone can skip; the person who added a song (or a group manager) can remove it; managers can clear the queue. **Mute and volume are personal**: they only change what you hear, and are remembered on your device. Being deafened silences the music for you too.

How it works and its limits:
- Run `supabase/update_v22.sql`. The queue and "what is playing since when" live in the database, so people who join late start in the right place.
- Songs are never downloaded or stored by Nook. YouTube songs play in YouTube's own embedded player on each person's device, so a video whose owner blocked embedding, or a private one, is skipped with a message. Spotify, Apple Music and SoundCloud do not allow this and are refused with an explanation. YouTube "Mix" playlists cannot be added.
- Playlists are read by loading them in a hidden player (up to 50 songs at a time, 100 in the queue).
- Browsers sometimes block sound until you click once; then the panel shows **Tap to start the music**.
- Not paused-and-resumed: the queue plays continuously, like a radio. Skip moves everyone on.

## Right-click moderation, picker and desktop polish (v22b)

- **Timeouts and bulk delete are right-click actions**: right-click a member (in the member list) or a message from someone else. "Time out" and "Delete their messages" open small submenus. They only appear if you have the Members / Messages permission. The activity log stays in Group settings.
- **Emoji picker is much faster**: the list is prepared once, opens instantly after the app has been idle for a moment, draws long categories in two steps, and uses one click handler for the whole grid. The reaction picker now opens next to its button and always stays fully on screen.
- **Music** opens as a dropdown attached to its button.
- **Desktop screen share window** now matches the app (screens and windows tabs, search, selection check, same buttons).

## Smoothness pass (v22c)

- Typing indicators are sent at most every 2.5 s; scroll measurement runs once per frame; chat scrolling keeps its position when older messages load.
- Rows in long lists (members, friends, search results, emoji) are only laid out when near the screen. Hover effects are skipped on touch screens. Animations respect "reduce motion".
- LiveKit (calls) is its own cached file; production builds drop debug logging.
- Spacing made consistent for settings rows, modal footers, section headings and right-click menus.

## Formatting, embeds and invite links (v23)

- **Markdown in messages:** `**bold**`, `*italic*`, `__underline__`, `~~strike~~`, `||spoiler||` (click to reveal), `` `code` ``, code blocks with three backticks, `> quote`, `# heading` (1 to 3), `- list`, `1. list`, `---` line, `[text](https://link)` and plain links. No raw HTML is ever shown as HTML.
- **Typing toolbar:** a small bar appears above the message box while you type (bold, italic, underline, strike, spoiler, code, quote, list, link, **Embed**). Ctrl+B / Ctrl+I / Ctrl+U work too, and pressing a button again removes the formatting.
- **Embeds:** the Embed button opens a builder (title, description, side colour, up to 4 fields, large and small picture, footer, title link) with a live preview. They work in channels and in encrypted DMs. Pictures must be https links and load from that address.
- **Invite links:** Group settings > Invite code has **Copy invite link** and **Send to someone** (sends it straight into a DM, encrypted like any message). Anyone who receives the link sees a card with the group's picture, name, description and member count and a **Join** button. Opening the link in a browser keeps it through sign-in and then shows the same card. Run `supabase/update_v23.sql` first. If your site address differs from where the app runs (for example the desktop app), set `VITE_SITE_URL=https://your-site` so copied links point at the website.
- **Fixed:** the profile card banner and close button misplacement.

## Bots, threads, polls and more (v24)

Run `supabase/update_v24.sql` and `supabase/update_v25.sql`, then deploy the new `link-preview` function (`supabase functions deploy link-preview`). Everything degrades quietly if a piece is missing.

- **Developer portal and bots:** the `</>` button in the top bar opens the portal. Create a bot, copy its token (shown once), and paste its *add code* in Group settings > Members > **Add a bot** (needs the Manage members permission, up to 10 bots per group). Group settings is now tabbed (Overview, Invites, Welcome, Emoji and stickers, Members, Audit log, Leave). Bots show a BOT tag, cannot be DMed, and only ever make outgoing requests, so they run fine on a home PC with no ports open. The public guide lives at `/developers` (also inside the portal) and covers setup, Windows auto-start, the `nook-bot.mjs` library (`public/sdk`, also in `examples/`) and Python. Bots talk to Postgres functions through the normal API with the anon key, so no extra server is needed.
- **Threads:** hover a message and press the speech bubble (channels only). Replies appear in the channel and in a side panel with a reply count under the original.
- **Polls:** the **Poll** button in the formatting bar (channels). 2 to 6 options, one vote each, live results. Bots can post polls too.
- **Saved messages:** the star on a message saves it privately; the star in the chat header lists them.
- **Search filters:** `from:name`, `has:image|video|audio|file|link`, `before:2026-10-31`, `after:2026-09-01`, mixed with normal words. Whole-group search runs on the server; direct messages are searched on your device because they are encrypted.
- **Welcome and rules:** Group settings > Welcome and rules. People see a welcome screen; if rules are set they must press **I agree** before posting (the founder and bots are exempt; editing the rules asks everyone again). Optionally jump new people to a first channel.
- **Stickers and GIFs:** groups add stickers like emoji (Group settings, up to 30, under 512 KB). The emoji picker gets Stickers and GIF tabs. GIF search uses **GIPHY**: create a free app at developers.giphy.com (choose API), copy its key and set `VITE_GIPHY_KEY` (in Netlify and in your desktop build). With no key the GIF tab says it is off. Showing a GIF contacts GIPHY.
- **Link previews:** channels show a card under the first link, fetched by the `link-preview` function (blocks private addresses, 5 s and 512 KB limits). Each person can turn it off in Settings > Notifications > Messages.
- **Offline and reconnect:** the newest messages of each chat are kept in the browser (encrypted chats stay encrypted) and wiped on sign-out. A banner shows when you are offline, and chats catch up when the connection returns.
- **Accessibility:** an axe scan of the home, sign-in and developer pages is clean in light and dark; added a skip link, a labelled message log, labelled controls and better contrast on buttons.

## Performance notes

- **Small first load:** each screen (home, sign in, chat, two-factor, recovery) loads only when needed; popups are fetched in the background once the app is idle, and the call library is fetched a few seconds after sign in (skipped on data saver or slow connections), so the first call starts quickly.
- **Long chats:** message rows far off screen are not laid out or painted until they come near (`content-visibility`).
- **Fewer timers and requests:** the typing-indicator timer only runs while someone is typing; the voice roster stops polling while the tab is hidden and refreshes when you come back; unread counts are batched.
- **Fewer re-renders:** avatars, group icons, channel icons, custom emoji, names and badges are memoised; emoji search stays instant while the long list catches up.
- **Caching:** built files are cached for a year, icons for a week (`netlify.toml`).
- **Desktop:** program detection is one quick look every 30 seconds, and a program's icon is only read when the activity changes.

## Bots, round two (v25)

Run `supabase/update_v25.sql`. Bots can now do much more, each action limited by the permissions the founder gives that bot in Group settings > Members > Permissions (the same list people have):

- **Everything in one feed:** new messages, edits, reactions and people joining (`bot_events2`; older bots using `bot_events` keep working).
- **Reading:** channel history, member lists, single messages with reaction counts, poll results, the channels and permissions of each group.
- **Acting:** delete other people's messages and pin (needs *messages*), kick and time out (needs *members*), create and delete channels (needs *channels*). Everything shows in the audit log under the bot's name.
- **Itself:** a "Playing/Watching..." status, leaving a group, and a private key-value store (500 keys) so a bot remembers things without its own database.
- **Library v2** (`/sdk/nook-bot.mjs`, also in `examples/`): `m.reply()`, command descriptions with an automatic `!help`, per-person cooldowns, `bot.history/members/pin/kick/timeout/kv/setStatus` and more. New example `examples/mod-bot.mjs`.
- **Docs** at `/developers` are now a paged guide (Welcome, Quick start, Running your bot, Library, Events, Messages and style, Permissions, Storing data, Limits, Troubleshooting).
- Voice rooms (briefly in v24) were removed on request; update_v25.sql drops their table if you had already run v24.

## GIF favourites, connect keys and AI-built bots (v26)

Run `supabase/update_v26.sql` (after v25). It is safe to run again.

- **More GIFs:** the GIF tab now loads 48 at a time and keeps loading as you scroll (or press Load more), with category chips (Trending, Reactions, Happy, Funny, Love, Sad, Angry, Wow, Thumbs up, Dance, Celebrate and more). Needs `VITE_GIPHY_KEY`.
- **Favourite GIFs:** tap the star on any GIF, in the picker or on a GIF in chat, and it appears under the Favourites chip. They are stored in your account (up to 300) so they follow you to every device.
- **One connect key:** the Developer portal gives each bot a single `nkc_...` key (site address + public key + the bot's token). In code it is just `new NookBot({ key })`, or set the `NOOK_KEY` environment variable and write `new NookBot()`. The long form with `url`, `anonKey` and `token` still works. The key is shown when a bot is made or when you press New key (the token is only stored hashed, so it cannot be shown again).
- **Default permissions:** when you create a bot you choose what it may do (Chat only, Moderator, Full control, or tick your own). When a group founder adds it with its add code it joins with exactly those permissions. Someone with only "manage members" can only pass on permissions they hold themselves. The Add bot box shows the permissions before you confirm, and the founder can still change them in Group settings > Members.
- **More powerful bots:** rename channels, set topics, change the group name and description, read the invite code, purge the latest messages, list pins, search messages, read the audit log and look up users (each limited by its permission). Library: `renameChannel`, `setTopic`, `updateGroup`, `inviteCode`, `purge`, `pins`, `search`, `audit`, `user`.
- **Build with ChatGPT or any AI:** the docs page "Build with AI" (and the portal's "Copy brief for ChatGPT") produces a ready-made brief that teaches an AI the whole library, so it can write a working bot from a plain description. A bot that answers with ChatGPT needs its owner's own OpenAI key, kept in the `OPENAI_API_KEY` environment variable on their PC.
- **Do it yourself without code:** the portal's Download starter gives a single `mybot.mjs` (library included, key inside) plus `start.bat`, which checks Node.js, runs the bot and restarts it if it stops. Starters: Hello bot, Welcome and rules, Moderator, Auto-replies, AI chat bot, Blank.

Tested here: all SQL against a local Postgres 16 (`supabase/tests/smoke.sh`), the starter files parse, the connect key decodes, the site builds. Not tested here: the signed-in app against a real Supabase project, live GIPHY calls, the bot library against a live project, Windows `start.bat`, or a real OpenAI call.

## Slash commands, buttons, hidden replies and single-file bots (v27)

Run `supabase/update_v27.sql` (after v26). Safe to run again.

- **Slash commands:** bots publish commands with descriptions and options. Type `/` in a group and every bot command appears above the message box (arrow keys, Enter or Tab to pick). Commands with options open a small form above the box (text, numbers, yes/no switch, member list, fixed choices); typing `/roll 20` in full works too. Nook validates required options, numbers, members and choices before the bot hears about it.
- **Buttons and dropdown menus:** bot messages can carry up to 10 buttons (primary, secondary, success, danger, or link buttons) and a dropdown with up to 25 options. Presses reach the bot, which can reply, reply privately, or update the message the button was on.
- **Hidden replies ("Only you can see this"):** a bot can answer a command or button press so only that person sees it. They live in their own table with row-level security, never in the chat, and disappear after about an hour or when dismissed.
- **Richer embeds:** author line, inline fields (up to 6), footer picture, timestamp, longer text, plus text above the card. Spoilers (`||text||`) work everywhere.
- **Cleaner composer bar:** proper icons for bold, italic, underline, strikethrough, spoiler, code, code block, quote, list and link, with Commands, Embed and Poll buttons grouped on the right.
- **Libraries fetched, not built in:** the site hosts installable packages, like discord.js and discord.py (`npm install https://YOUR-SITE/sdk/nook-bot.tgz`, `pip install https://YOUR-SITE/sdk/nook_bot-4.0.0-py3-none-any.whl`). A bot is as many files as it likes and imports the library normally. Rebuild them after editing the library with `python3 scripts/build_sdk.py`.
- **Library v3:** `bot.slash(...)`, `bot.button(...)`, `bot.select(...)`, `i.reply/hidden/update/say`, message objects `{ content, embed, buttons, select }` accepted by `send`, `edit` and `reply`. Raw API: `bot_register_commands`, `bot_interactions`, `bot_respond`.

Tested here: all SQL (including validation, privacy of hidden replies, expiry and button presses) against local Postgres 16; the library end to end through the real SQL (register, run a command, public and hidden replies, button update, dropdown); starters and AI-assembled files parse; the new interface pieces rendered in a browser and checked for accessibility. Not tested here: the signed-in app against a real Supabase project (so the live "/" menu in the chat window is untested end to end), live GIPHY, Windows `start.bat`, a real OpenAI call.

## Node.js and Python bots, your own database, user embeds with buttons (v28)

Run `supabase/update_v28.sql` (after v27). Safe to run again.

- **Node.js or Python:** pick a language in the Developer portal. "Download bot folder" gives a zip with your bot file, `.env` (the connect key), `start.bat`, and `package.json` or `requirements.txt`. `start.bat` installs the newest Nook library from your site (plus anything else the bot imports), runs the bot, and restarts it if it stops. Python has the same features as Node (`@bot.slash`, `@bot.button`, `@bot.select`, `i.reply / hidden / update`, embeds, moderation).
- **Library is fetched:** `start.bat` always downloads the current library, so updates reach every bot. Nothing is pasted into the bot file, and a bot can be split into as many files as you want.
- **No built-in bot storage:** the old `bot.kv` is gone (v28 removes its tables). A bot that must remember things keeps its own database: SQLite (a single file; the "Points" starter shows it) or MySQL. The docs page "Remembering things" explains both, and the ChatGPT brief tells the AI to use them.
- **No raw API in the docs:** the docs only show the libraries.
- **People can add buttons to their own embeds:** the embed builder now has link buttons (up to 5), author, text above the card, footer picture, timestamp, inline fields (up to 6) and a live preview beside the form. Buttons that do things need a bot, so people get link buttons.
- **Examples:** `examples/node/` and `examples/python/` hold a complete folder for every starter.

Tested here: all SQL against local Postgres 16; the Node package (installed from the built `.tgz`) and the Python package (installed from the built `.whl`) both run slash commands, hidden replies, buttons, dropdowns and `!` commands end to end through the real SQL; every example file parses; the embed encoder and parser round-trip; the site builds. Not tested here: the signed-in app on a real Supabase project, installing from your deployed site, Windows `start.bat`, a real OpenAI or MySQL connection.

## Bigger command lists, online bots, a tidier message bar and Activities (v29)

Run `supabase/update_v29.sql` (after v28). Safe to run again.

- **Up to 200 slash commands per bot** (was 50). The "/" list scrolls and filters by name, bot or description, and shows how many matches there are.
- **"/" always shows something:** Nook has built-in commands (`/shrug`, `/tableflip`, `/unflip`, `/me`, `/spoiler`, `/embed`, `/poll`, `/activity`) that sit in the same list as bot commands. The Commands button in the message bar is always there too.
- **Bots show online:** while a bot is running (any call it makes counts) it gets the green dot, and it clears about a minute after it stops. The site asks the server every 30 seconds.
- **Message bar fixed:** the bold/italic/etc bar, the command list and the option form now line up exactly with the message box's edges, with the same border thickness, on desktop and phone widths.
- **Activities:** the gamepad button in a channel's top bar starts a shared activity that everyone in the group can join: **Tic-Tac-Toe**, **Connect Four** (rules and turns are enforced by the database, with scores and rematch), **Watch Together** (a YouTube video that plays, pauses and seeks in sync for everyone) and **Sketch Pad** (one shared canvas with colours, brush size, undo and clear). One activity runs per channel at a time. The person who started it, the founder, or anyone with the Messages permission can end it. Starting one posts a small note in the chat.

Tested here: all SQL against Postgres 16 (command limit, online status, every game rule, wrong-turn and outsider checks, YouTube link validation, stroke validation); the build; the new pieces rendered in a browser (message bar alignment, "/" list, option form, all four activities, the Activities menu). Not tested here: Realtime updates and YouTube playback on a real Supabase project and a real browser session (the sync logic is written but untested live), the "/" list with real bots in a signed-in app.

## More Activities (v30)

Run `supabase/update_v30.sql` (after v29). Safe to run again. Four new things in the gamepad menu:

- **Wordle:** the whole channel guesses one five-letter word together (six tries, green/yellow/grey tiles, a colour-coded keyboard you can also type on). The word stays on the server in a table nobody can read, and is only revealed when the round ends, so no one can peek. Then pick "New word". Any five letters count as a guess (there is no dictionary check); the answers come from a list of about 640 common words.
- **Hangman:** anyone can guess a letter; seven mistakes and the drawing is complete. About 100 words, also secret until the end.
- **Rock Paper Scissors:** two players, picks are hidden on the server until both have chosen, first to three wins, then rematch.
- **Memory Match:** 16 cards, 1 to 4 players take turns flipping pairs; a match scores and lets you go again. The card layout is secret until flipped. A missed pair stays visible until the next player flips.

Tested here: all SQL against Postgres 16 (tile colours including repeated letters, the secret never appearing in shared state or readable by players, win/lose/new-round for Wordle and Hangman, hidden picks and match scoring for Rock Paper Scissors, seat/turn/match/miss rules for Memory); the screens were rendered in a browser. Not tested: Realtime updates between two real browsers on a real Supabase project.

## UI polish (v30.1, no new SQL)

- The formatting bar (bold, italic, Commands, Embed, Poll) is now a floating pill above the message box.
- All icons are now [Lucide](https://lucide.dev) (ISC licence) in `src/components/Icon.jsx`. Same `<Icon name size />` API.
- Wordle follows the real game: NYT colours, tile flip reveal, pop on typing, toasts (Not enough letters, Already tried, Not in word list), praise on a win, on-screen keyboard with a delete key. Hangman keys, Rock Paper Scissors (icons instead of emoji) and the dock were tidied.

## Bot dropdowns and library fixes (no new SQL)

- Bot dropdowns are now a custom menu that opens over the chat (the old native one closed whenever the chat refreshed and never showed what was picked). It shows the picked value, option descriptions, defaults, keyboard control (arrows, Enter, Escape), and pick-many menus with a Send button.
- Libraries: `select: { id, placeholder, min, max, disabled, options: [{ label, value, description, default }] }`, `selects: [...]` for up to 4 dropdowns, plain strings as options, `i.followUp`, `i.defer`, `i.user`. A button or menu from an old message now gets "That button is no longer active" instead of silence. Pressing on an offline bot shows a notice.
- Rebuilt `public/sdk/nook-bot.tgz` and the Python wheel.

## v31: staff panel, developer portal, forms, user embeds

Run `supabase/update_v31.sql` (after v30). Safe to run again.

- **Staff panel** now has a sidebar: Overview (numbers and 7-day charts), Reports, People (with a Details view per person), Groups, Bots (online status, suspend), Settings (pause sign-ups, read-only mode, announcement), Activity log (with filter) and Errors. Pausing sign-ups blocks new accounts; read-only mode lets only staff post. Both are logged.
- **Developer portal** is a list of your bots on the left (online dot) and one bot on the right with tabs: General, Permissions, Connect, Danger zone.
- **Forms (modals) for bots:** `i.modal({ id, title, fields })` opens a form for the person; when they send it, `bot.modal(id, fn)` runs and the answers are in `i.fields`. Node and Python libraries are rebuilt.
- **Embeds people make** can now have a dropdown (each option shows an answer or opens a link to whoever picks it) and note buttons (text shown to whoever presses it), no bot needed.
- Tested: the SQL (read-only and sign-up pause really block, forms are checked, answers reach the bot) in the smoke test; the dropdowns, notes, staff panel and portal rendered in a browser with sample data.

## Activities: live and polished (no new SQL)

- Everyone in an activity sees who else is there (avatars in the header). Realtime catches up after a dropped connection, when the tab wakes, and every 10 seconds as a safety net.
- Sketch Pad: you see other people's strokes while they draw (shared over Realtime broadcast, saved when the pen lifts).
- Wordle: you see what a teammate is typing as dashed letters, with "Sam is typing…".
- Watch Together: a quiet line says who paused, played or jumped, and an In sync / Syncing badge shows if your video matches everyone else.
- One calmer look for every game (hairline borders, pill seats and status, board panels, win pulse, mobile sizes).

## v4.1.0: bots and profile editor

- Bot libraries (Node and Python) 4.1.0: `bot.every('10m', fn)` / `bot.daily('09:30', fn)` timers, `waitForMessage`, an `Embed` builder, forms (`i.modal`, `bot.modal`), follow-ups, automatic retry when rate limited. New "Feedback and reminders" template.
- The AI brief and docs come from one table in `src/botDocs.js`. `node scripts/check_docs.mjs` (run automatically by `python3 scripts/build_sdk.py`) fails if a library function is undocumented or versions differ, so the brief cannot go stale.
- Settings > profile: new editor (`ProfileCustomize.jsx`) with click-to-change banner and picture, counters, link validation, status chips, quick looks, and live Card / Chat / Members previews. Save is enabled only when something changed; Close asks before discarding.

## v32: command replies, polls, profile editor polish

- **Run `supabase/update_v32.sql`** (after v31). Bot replies to a slash command now show "<person> used /command" above them, and bot messages carry a BOT tag. Only `bot_respond` can set that line, so it cannot be faked.
- Polls: new card (option dots, percent and count, leading option highlighted) and a builder with counters, Enter to add the next option and a live preview.
- Profile editor: padding and alignment fixes, header/hint layout, "Surprise me" random look.
- Smoke tests cover v32 (`supabase/tests/smoke.sh`).

## v33: bots are not friends, more staff controls

- **Run `supabase/update_v33.sql`** (after v32).
- Bots cannot be added as friends (checked in the database as well as the button). Their profile shows a clean BOT pill, an "Automated account" panel, and no Message or Add friend buttons.
- Staff panel: People gets time-outs (10 minutes to 1 week, can read but not post, lift any time); Groups gets Freeze/Unfreeze, a member list and Remove member (not the founder); Bots gets Revoke token (cuts the bot off until its owner makes a new token). All are logged and need two-factor like the rest of the staff tools.
- Smoke tests cover all of it.

## v34: polls and settings spacing

- **Run `supabase/update_v34.sql`** (after v33).
- Polls: pick-one or pick-many, an end time (1 hour to 1 week) that closes voting on its own, anonymous polls, "Who voted" (avatars under each option), the author can end a poll early, "Clear my vote", final results view, and a live preview in the builder. A poll's data is still a message (`<poll>` + JSON: `q`, `o`, `m` many, `e` ends, `a` anonymous), so older polls keep working.
- Settings pages: consistent section spacing and dividers, aligned input and button rows.
- Smoke tests cover v34, and the older poll tests now use a real poll message.

## v35: polish pass (no SQL)

- **Ctrl+K / Cmd+K quick switcher**: type part of a group or person's name and press Enter.
- Checkbox rows (terms gate, poll builder, and others) now show the box beside its text everywhere.
- Performance: removed the last blur effects (landing and legal bars), removed standing `will-change` hints, message highlight no longer loops forever, spinning avatar frames are static inside message lists, and everything stops for people who prefer reduced motion. First load is still only the app core (about 140 kB gzipped with the stylesheet); calls, emoji and the admin panel load on demand.

## v36: accounts, decorations, badges, bot commands with permissions

- **Run `supabase/update_v36.sql`** (after v34).
- **Several accounts on one device:** click your name at the bottom left, then "Switch account". Add up to 5 accounts; switching needs no password. "Forget" removes one from this device, and Sign out removes the current one and moves to the next saved account. Sign-ins are kept in this browser's storage, the same place the app already keeps yours, so only use it on your own device.
- **Avatar decorations:** 9 drawings (crown, halo, cat ears, sprout, bow, antenna, sparkles, hearts, wreath) that work on top of any frame, shown wherever the avatar is 28px or bigger. Quick looks and "Surprise me" use them.
- **Badges** show just the icon everywhere (hover or focus for the name).
- **Bots (library 4.3.0):** slash commands can require a group permission (`perm: 'members'` / `perm='members'`); people without it do not see or run the command. `bot.poll(...)` supports `multi`, `hours` and `anonymous`.

## v37: bot direct messages, decorations in calls

- **Run `supabase/update_v37.sql`** (after v36).
- **Bots can DM people:** `bot.dm(userId, text)` in both libraries (`bot_dm` on the token API). The bot must share a group with the person, blocked people never receive it, and it is limited to 20 per minute. The DM shows up in the person's DMs; the composer there is read-only ("This is an automated account. You can't reply here.").
- **Avatar decorations in calls:** the `livekit-token` edge function now includes `deco` in the participant metadata (**redeploy the function** after running v36), and call tiles and voice cards draw it.
- **Bot typing indicator:** `bot.typing(channelId)` shows "is typing" in the channel for about 4 seconds (table `bot_typing` + Realtime, 30 per minute).
- **Message commands:** `bot.messageCommand(name, { description, perm }, fn)` (Python `@bot.message_command`) adds an action under **Apps** in the menu of every message. `i.message` has `id`, `author_id`, `content`. Run from the menu via `invoke_message_command`; they never appear in the "/" list.
- Account-switcher menu checked visually at 1280 and 360px wide (long names truncate, current account highlighted, add and forget buttons visible).
- Libraries are 4.3.0. Tested: smoke test (bot_dm: success, thread reuse, no shared group, empty text, bad token). Not tested in a browser: the read-only bot DM composer and decorations in a live call (no LiveKit here).

## v38: data export, one-file install, what's new

- **Run `supabase/update_v38.sql`** (after v37).
- **Download my data** in Settings > Account (`export_my_data`).
- **New project?** Run only `supabase/install_all.sql` (made by `python3 scripts/bundle_sql.py`; run the script again after adding any update file). Existing projects keep running only the updates they have not run.
- **What's new** popup shows once after an update; add entries to `src/changelog.js`.
- See `ROADMAP.md` for what is planned.

## v39: staff health tab, tests

- **Run `supabase/update_v39.sql`** (after v38).
- **Staff panel > Health:** seven-day charts (messages, new people, bot commands), the most-used actions in the last hour, app errors, open reports, database and biggest-table sizes (`admin_health`, staff only).
- **Tests:** `npm run test:db` (SQL smoke test, needs a local Postgres, see above) and `npm run test:ui` (renders the search bar, encryption notices, What's new and account switcher in a real browser at 1000px and 360px, checks for errors and sideways scrolling, saves screenshots in `tests/ui/out/`). Needs `npm install` and Playwright with Chromium.
- `Chat.jsx` lost its search bar and encryption notices to `ChatSearch.jsx` and `ChatNotices.jsx`.

## v40: roles

- **Run `supabase/update_v40.sql`** (after v39). It adds `group_roles`, and `extra_perms`, `role_ids`, `role_color` on `group_members`. Existing personal permissions become `extra_perms` automatically. `perms` is now always "personal ticks plus every role's powers", so all existing permission checks work unchanged.
- **Group settings > Roles** (founder): make roles with a name, one of twelve colours and any of the six powers; edit or delete them (people lose a deleted role's powers). Up to 20 roles per group.
- **Members tab:** pick a person's roles, plus "Extra powers for this person" as before. A coloured dot shows in the member list.
- Roles and powers changes appear in the group audit log.
- Not yet: role icons, `@role` mentions, role colour on names in chat.

## v41: automod and raid protection

- **Run `supabase/update_v41.sql`** (after v40). Adds `group_automod`, `groups.raid_until`, and the `messages_automod` and `group_members_raid` triggers.
- **Group settings > Automod** (founder, or anyone with "Customise the group"): block links, block the same message twice in two minutes, limit @mentions per message (2 to 10), a blocked-words list (up to 100, not case sensitive, matches inside longer words), and raid protection (ten joins within two minutes pause joining for ten minutes).
- Checked when a message is sent or edited. The founder and anyone with "Manage messages" are never blocked, bots are not checked, and stickers, polls, embeds and Giphy GIFs are not treated as links. Direct messages are never checked.
- The blocked-words list can only be read by the founder and people who can customise the group (not by ordinary members). Changes and raid pauses appear in the audit log.
- Not yet: an allowed-links list, a log of blocked messages (a refused message is not stored, so there is nothing to log), automatic timeouts for repeat offenders.

## v42: group templates and pick-your-roles

- **Run `supabase/update_v42.sql`** (after v41). It adds `group_roles.pickable`, replaces `create_role` and `update_role` with versions that take a `rpickable` argument, and adds `pick_my_roles` and `apply_group_template`.
- **Templates:** when creating a group, choose Blank, Friends, Study group, Gaming or Community. This sets up categories, channels, roles and a welcome message (`apply_group_template`, founder only, only on a group that has not been set up yet).
- **Pickable roles:** in Group settings > Roles, switch on "Let people pick this role" (only for roles with no powers). Members then see "Pick your interests" in the welcome window and can reopen it from the people icon in the group header. Roles the founder gave by hand are never touched by their picks.

## v43: events

- **Run `supabase/update_v43.sql`** (after v42). Adds `group_events`, `event_rsvps`, and `create_event`, `cancel_event`, `rsvp_event`, `group_events_list`.
- **Events** (calendar icon in the group header): anyone can see upcoming events and answer Going or Maybe. The founder and anyone with "Manage channels" can create them (title, start time in your own time zone, optional channel, details) and cancel any event; the creator can cancel their own. An event stays in the list for three hours after it starts. Up to 50 upcoming per group.
- **Reminder:** while Nook is open, a bar appears in the group when an event you answered is within 15 minutes of starting (or in its first hour). The list refreshes every minute. There are no push reminders when the app is closed yet.

## v44: group insights

- **Run `supabase/update_v44.sql`** (after v43). Adds `group_insights(gid)`, usable by the founder and anyone with "Customise the group".
- **Group settings > Insights:** members, messages in 30 days, busiest hour, members quiet for 30 days; charts for messages, people who posted and new members (14 days) and busiest hours (shifted to your own time zone); top channels and most active people (30 days, bots left out). Counts only, no message text is read.
- Shared chart pieces live in `src/components/Charts.jsx` (the staff Health tab uses them too). An earlier Health-tab style accidentally clashed with the older admin bar chart; that is fixed.

## v45: mentions inbox

- **Run `supabase/update_v45.sql`** (after v44). Adds `my_mentions(lim)`.
- **Mentions** (bell icon at the top of the sidebar): the last 30 days of messages in your groups that name you (@yourname), or use @everyone or @here, newest first, with a count of ones you have not opened yet. "Only when you are named" hides @everyone and @here. Tapping one opens its channel (it does not scroll to the exact message yet). Messages from people you blocked, your own messages, and email addresses are not counted.

## v46: drafts and reminders

- **Run `supabase/update_v46.sql`** (after v45). Adds `message_reminders`, `set_reminder`, `cancel_reminder`, `take_due_reminders`, `my_reminders`.
- **Drafts:** an unsent message in a group channel is kept (in this browser, in `localStorage`) when you switch chats or reload, and removed once sent or emptied. Direct messages are deliberately never saved, because they can be end-to-end encrypted.
- **Remind me:** message menu > Remind me > 20 minutes, 1 hour, 3 hours, or tomorrow at 9:00. While Nook is open it checks every 30 seconds and shows a notice with an Open button (and a desktop notification if notifications are on and Nook is in the background). Up to 50 reminders at once. For group messages the notice includes the message text; for direct messages it only names the chat.
- Not yet: reminders while Nook is closed (needs push, see `WEB_PUSH.md`), a list of your reminders, scheduled sending.

## v47: disappearing messages

- **Run `supabase/update_v47.sql`** (after v46). Adds `messages.expires_at`, `channels.ttl_seconds`, `dms.ttl_seconds`, `set_disappearing`, `purge_expired`, a trigger that stamps new messages, and a read policy that hides expired ones.
- **Clock icon in the chat header** (group channels: founder or "Manage channels"; private chats: either person): Off, 1 hour, 1 day or 1 week. It only affects messages sent afterwards, and a clock highlight shows when it is on.
- **How deletion works:** expired messages are hidden from everyone immediately. They are deleted for good the next time any signed-in person has Nook open (the app asks every two minutes), so a quiet group can keep expired rows stored for a while, hidden. Direct reads through database functions that bypass row security (search, mentions inbox) may show an expired message until it is purged. Pictures and files are not removed from storage. Anyone can still copy or screenshot a message before it goes.

## v48: forward messages

- **Run `supabase/update_v48.sql`** (after v47). Adds `messages.forwarded_from`.
- **Forward** is in the message menu (text, stickers, pictures and files; not polls, embeds or messages you cannot decrypt). Pick any channel in any of your groups; the copy is sent as you, with a small "Forwarded from <name>" line. The normal rules apply in the destination (read-only channels, slowmode, automod). You cannot forward into a private chat yet. The label is plain text set by the sender, so treat it as "said to be from", like any quote.

## v49: edit history

- **Run `supabase/update_v49.sql`** (after v48). Adds `message_edits`, a trigger that saves the old text whenever a group message is edited (last 10 versions kept), and `message_history(mid)`.
- **Edit history** appears in the menu of an edited group message for its author, the founder and anyone with "Manage messages". Only edits made after this update are recorded. Private chats are never recorded (they can be end-to-end encrypted). The history is deleted with the message, including when a disappearing message expires.

## v50: image galleries

- **Run `supabase/update_v50.sql`** (after v49). Adds `messages.extra_attachments` (up to 3 more images; the first stays in `attachment_url`, so older clients still show one) and a check that every link is one of your own media uploads.
- Choose or drop several images at once, or add them one at a time, to post up to four as a gallery. Each can be removed before sending. Videos, audio and voice messages stay one per post.
- End-to-end encrypted DMs still send one file at a time, because the images are sealed inside the message.

## v51: illustrated avatar decorations

- **Run `supabase/update_v51.sql`** (after v50). The old drawn decorations are retired (the crown becomes Gilded Crown, the others are cleared) and the allowed values are now the 32 new ones. An animated choice is stored as `<id>~a`.
- Artwork lives in `public/decorations/` (`<id>.webp` still at 256px, `<id>-a.webp` animated). Each decoration has its own avatar-size ratio in `src/decorations.jsx`, so the picture always sits in the middle of the art. To add one: drop the files in, add a row to `DECO_LIST`, and add the id to the check in a new update file.
- There is one grid with collection chips. Decorations with an animated version show an "Animated option" tag and, when chosen, a Still / Animated switch. Animation is skipped for avatars under 36px and for people who ask their system for reduced motion (they get the still image).
- Polish: even spacing in settings lists, eased hover/press states on controls, short staggered entrances (transform and opacity only).

Also in v51: profile badges are a single slim pill (`.bpill`, one coloured dot per badge, `+N` for extras) beside the name in chat (up to 3) and on the profile card (up to 6, hover or focus for the name). Buttons, tabs and cards share a softer, tactile "cartoony but tidy" layer at the end of `styles.css` (static inset lip on buttons, no blur or animated shadows).

## v52: webhooks and keyboard shortcuts

- **Run `supabase/update_v52.sql`** (after v51). Adds `group_webhooks` and the functions `create_webhook`, `webhook_list`, `regenerate_webhook_token`, `delete_webhook` and the public `webhook_post(token, content)`.
- **Webhooks tab** (group settings, founder or "Customise the group"): name it, pick a channel, copy the token (shown once; only a hash is stored). Up to 10 per group. A webhook shows in the member list as a bot, is limited to 30 posts a minute, and deleting it keeps the messages it sent.
- **Posting:** see v53 below: a webhook is a single URL.
- **Keyboard shortcuts:** press `?` outside a text box. The list in `src/components/Shortcuts.jsx` only contains keys that really work, so update it when you add one.

## v53: cleaner tokens and one-URL webhooks

- **Run `supabase/update_v53.sql`** (after v52) and **deploy the new edge function:** `supabase functions deploy webhook --no-verify-jwt` (the `--no-verify-jwt` is needed so other tools can call it without signing in; the webhook token in the URL is the only secret and the database checks it).
- A webhook is now one address: `https://<project>.supabase.co/functions/v1/webhook/wh_...`. Paste it into the other tool, or send `POST` with `{"content": "Hello"}` (also accepts `{"text": ...}` or a plain text body). No keys or headers. The Webhooks tab only shows that URL, once; "New URL" replaces it.
- Replies: 200 `{ok:true}`, 401 for a wrong address, 400 for empty or over-long text, 429 when posting too fast.
- Tokens are shorter: bot tokens are `nk_` plus 32 characters, webhook tokens `wh_` plus 32. Existing tokens keep working until you make a new one. A bot's one-string connect key is still a longer string because it also carries your site address and public key.
- `npm run test:webhook` checks the function's request handling with a fake database call.

## v54: time zones, cropping, tidier settings

- **Run `supabase/update_v54.sql`** (after v53). Adds `profiles.timezone` (IANA name such as `Europe/London`, empty means hidden, validated by a check). Saving a profile still works before the SQL is run; only the time zone waits.
- **Time zone:** My profile > Time zone, with a one-click "Use my device". Shown as the local time plus "3 hours ahead / behind / same time as you" on the profile card, and as a small clock on the right of each member in the member list. Helpers are in `src/timezone.js`, the display in `src/components/Clock.jsx`.
- **Pictures:** still images open `ImageCropper` first. Profile picture: square, shown round, minimum 128 x 128, saved at 512 x 512. Banner: 17:6 (680 x 240), minimum 600 x 240, saved at 1360 x 480. Banners are shown at 17:6 everywhere. GIFs and animated WebPs skip the cropper so they keep moving. A small picture still works but shows a warning.
- **Fewer tabs:** user settings are My profile (Profile / Style), Account and privacy, Appearance, Notifications, Voice and video, About. Group settings are General (Overview / Invites), Customise (Welcome / Emoji and stickers), People (Members / Roles), Safety (Automod / Audit log), Insights and webhooks, and Leave. Tabs you have no permission for are left out.
- **Fixes:** the Messages header buttons sit together on the right; the status dot is drawn above frames and decorations with a thicker ring on bigger avatars; badges are rounded squares.
- `npm run test:unit` checks the time zone maths.

## v55: frames removed, name fonts and effects
Run `supabase/update_v55.sql`, then redeploy the `livekit-token` function (it no longer sends frame data).
- Avatar frames are removed everywhere and cleared from profiles. Decorations stay fully visible on large avatars; the status dot hides there and a status chip shows on the profile card instead.
- Name styling: 15 fonts (system stacks only, so how they look depends on the device) and 6 effects (glow, shadow, outline, underline, marker). Every option previews in your own name.

## v56: roles and member list
Run `supabase/update_v56.sql`.
- Role presets (Moderator, Helper, and so on) fill in colour and powers in one click.
- A role can be shown separately: the member list then groups its members under the role's name. Others stay under Members.
- Founders can right-click a member and tick or untick roles in a Roles submenu.

## Desktop app 0.2.0
- Cached serving of the built web files, background throttling when the window is hidden (calls are exempt), a lighter activity loop and fewer timers.
- Update detection rewritten: checks on launch and periodically, shows progress, and the About tab has a Check for updates button with the current state. Publish a new GitHub release (tag) for it to be offered. This is untested on Windows here.

## v57: new mascot
The V2 mascot replaces the drawn one everywhere (logo tile, sign-in, empty states, calls, landing page, favicon, install and desktop icons). Assets total about 0.5 MB and only load where shown.

## v58: roles, scheduled messages, announcement and forum channels
Run `update_v57.sql`, `update_v58.sql` and `update_v59.sql` (all are in `install_all.sql`).
- **Powers** (`src/perms.js` and `update_v57.sql`): 13 new finer powers next to the old six (pin, bulk delete, edit history, announce, forum, music, events, webhooks, bots, timeout, audit, insights, automod). Someone with the old broader power can still do everything they could; the new ones allow just one thing. The editor groups them (Group, Messages, People) with Select all / Clear.
- **Role icons**: pick from 27 icons (shown in the role's colour); stored on the role and shown beside members in the member list and in section headings.
- **Scheduled messages** (`update_v58.sql`): the clock beside Send. Messages are delivered by `deliver_due_scheduled()`. If the `pg_cron` extension can be enabled it runs every minute (enable it under Database > Extensions, then re-run update_v58.sql); otherwise open clients call it every minute, so a message can be late if nobody has Nook open. A message that is blocked at send time (muted, left the group, read-only channel) stays in the list with the reason.
- **Announcement channels**: only people with Manage messages or the new announcements power can post. **Forum channels**: members start posts (title + first message); each post is a hidden child channel, so replies, reactions, mentions and moderation work as in any channel. Pin, lock and delete from the post list or the post's options button. Set the type when adding a channel (three small icons beside the name box) or in Channel settings; only an empty channel can become a forum.

## v60: polls repair and honest error messages
Run `update_v60.sql` (it also tells the API to reload its function list).
- Poll functions now run with their own membership checks instead of depending on row-level rules for the votes table, and the votes table is created if missing.
- The app used to say "run update_vNN.sql" for any error that merely contained the word "function" or "schema". `src/dbErrors.js` (`isMissingDb`) now matches only the API's real "could not find the function / schema cache" errors, so other errors are shown as written. Vote errors are also logged to the browser console. If polls still fail after update_v60, the message on screen is the real cause.

## v61: calmer UI, update alerts, desktop options
No SQL.
- Chat header: Saved messages, Activities and Disappearing messages moved under a More menu (Activities and the timer button appear on their own while active). The schedule clock shows only when the message box has text; the queue is under More.
- Get set up checklist on the welcome screen (profile picture, a friend, a group). Hides itself when finished or dismissed.
- Website update detection: each build writes `/version.json` (`vite.config.js`); open tabs check it every 10 minutes and on return, and offer Refresh (`src/updateCheck.js`). Not used by the desktop app, which has its own updater.
- Desktop (tray menu): close-to-tray on/off, start in the tray at login (`--hidden`), hardware acceleration on/off (applies after restart). Untested on Windows.

## v62: catch-up marker, per-person call volume, sign out other devices
No SQL.
- A New marker appears above the first unread message when a chat opens (based on the unread count when it opened, so it can be off by a message or two if you were also sent messages that do not count as unread).
- Calls: hover a tile for a volume slider; stored per person in this browser (`nook.userVol`), applied on top of the output volume in voice settings. Untested with a live call here.
- Account and privacy: Sign out other devices (`auth.signOut({ scope: 'others' })`).

- Opening a mention from the inbox now jumps to the mentioned message (when it is in a different channel than the one you have open; if it is already open, the inbox just closes).

## v63: faster, safer link previews
Run `update_v61.sql`, then redeploy the function: `supabase functions deploy link-preview`.
- Previews are now cached for a day in `link_previews` (an hour for links with no preview), so a link shared in a busy channel is fetched once instead of once per reader. Only the function (service role) can read or write that table; the browser cannot plant a fake card.
- A signed-in person can trigger at most 60 uncached lookups a minute (`link_preview_hit`). Cached lookups are not counted.
- If update_v61.sql has not been run the function still works, just without the cache. Previews stay off in private messages by design (they are end-to-end encrypted, so the server must not see the links).
- Untested here: the function itself needs Deno and a live Supabase. The SQL and the rate limit are covered by the smoke tests, and the TypeScript was checked for syntax only.

## v64: member list and status dots
No SQL.
- Member list sections: displayed (hoisted) roles for people who are on, then Online, then Offline (dimmed, full strength on hover). Needs live presence, so it follows who is connected right now (`usePresenceVersion`, `statusOf` in `src/presence.jsx`).
- Decorated avatars (28px and up) place the status dot just outside the art's bottom-right corner; at 64px and up the dot is still replaced by the status chip. Checked against all 32 decorations at 28, 36 and 48px (`decodot` test scene).
- The bottom user panel has more room around the avatar so decorations are not squeezed; the Developer portal button moved into the user menu.

## v65: call reactions and soundboard
No SQL, no new edge function.
- Reactions (six icons) and the soundboard (ten synthesised sounds, nothing recorded or uploaded) are sent as tiny LiveKit data messages (`publishData`, `src/call/fx.js`). Both ends validate: only known kinds and ids are accepted, each sender is limited to 4 a second, and you can send one every 0.6s.
- Floating bubbles use transform and opacity only and fall back to a fade with reduced motion. Sounds are skipped when you are deafened or switch off "Soundboard sounds" in Voice settings (`prefs.soundboard`), and follow the output volume.
- Tested: `tests/unit/fx.mjs` (validation and rate limit) and the build. NOT tested in a real call or in the browser UI, since the harness has no LiveKit room; check the popover is not clipped on a short stage.

## v66: group tools
Run `update_v62.sql` (adds `groups.tools`, `group_items`, `set_group_tools`, `item_add`, `item_set_done`, `item_delete`).
- Admins (founder or the Customise power) switch tools on in Group settings, Tools and insights, then Tools. Today there are two: Tasks (tick-off list) and Notes (short board). Members get a Tools button in the group header only when one is on.
- Enforced in SQL: switched-off tools refuse new items, only members read or add, authors or admins remove, up to 200 items per list, rate limited. Unknown tool names are dropped.
- To add another tool: add its name to the whitelist in `set_group_tools`, to `TOOLS` in `src/components/GroupTools.jsx`, and give it a kind in `group_items`.
- Tested: 11 SQL smoke checks and 4 browser checks (desktop and phone). Not tested against live Supabase.
- Status dot: back on the avatar circle's bottom-right corner for everyone (the v64 "outside the art" placement looked detached). It stays above the decoration; at 64px and up decorated avatars still show the status chip instead. The harness now seeds presence (`seedPresence`) so the member list and `mebar` scenes show real dot colours.

## v67: custom soundboard sounds
Run `update_v63.sql` (`group_sounds`, RLS, 24 per group, 8 s max, URL must be in the media bucket). Nothing new to set up in Storage: clips go in the existing `media` bucket, which already allows audio.
- Upload: Group settings, Customise, Emoji, stickers and sounds (needs the Emoji power, or founder). Client checks 600 KB and 8 s before uploading.
- Use: the call smiley menu lists the built-in sounds plus every sound from every group you are in (`src/call/mySounds.js`), so they work in DM and group calls. The sender publishes only the file's path (`csound`); receivers accept only `<uuid>/sound-<digits>….<audio ext>` and build the address from Nook's own storage URL, so a call cannot make anyone's device fetch an arbitrary site. Playback is capped at 8 s, follows output volume, and is skipped when deafened or with Soundboard sounds off.
- Free: it uses only Supabase storage you already have (a few hundred KB per sound).
- Tested: 8 SQL checks, unit tests for path validation (rejects other hosts, traversal, other file kinds). Not tested with real uploads or a live call.

## v68: webhooks, bots, role icons, devices, polish
Run `update_v64.sql`. Redeploy the webhook function: `supabase functions deploy webhook --no-verify-jwt`.
- **Webhooks are not people.** `profiles.is_webhook` (set by a trigger, cannot be edited by users). Shell keeps their profiles only to show names on their posts; they never reach the member list, counts or @ suggestions.
- **Webhook posts:** JSON `{ content, username, avatar_url, embeds: [{ title, description, color, url, image, thumbnail, footer, fields, author, timestamp }] }`. Only the first embed is used; non-https links are dropped; too-large embeds get a 400. Name/picture are stored on the message (`wh_name`, `wh_avatar`), only the webhook function can set them.
- **Bots:** new power `webhooks` and `bot.createWebhook(channelId, name)`, `listWebhooks`, `deleteWebhook` in both SDKs (rebuilt in `public/sdk`). Owners can set a dashboard link in the Developer portal (General tab); it shows as an "Open dashboard" button on the bot's profile.
- **Role icons:** upload your own picture (256 KB) in the role form; stored in the media bucket and allowed by the SQL check.
- **Devices:** Settings, Account lists signed-in devices from `auth.sessions` (security-definer `my_sessions`, `revoke_session`).
- **Search:** `in:channel` filters whole-group results.
- **Polish:** ping bars (green / amber / red), per-activity colours, quieter menu icons, slightly lighter icon strokes at larger sizes, clearer text for Announcement and Forum channels.
- **Not done:** closed-app push alerts still need your own VAPID keys (see WEB_PUSH.md), nothing I can set up for you. Untested live: webhook function, uploads, calls, session revoking on a real Supabase project.

## v68: webhooks, bots, role pictures, devices
Run `update_v64.sql`. Redeploy the webhook function: `supabase functions deploy webhook --no-verify-jwt`.
- Webhook profiles are flagged `is_webhook` (only the database can set it) and filtered from the member list, counts and @ suggestions; their posts still show a name.
- Webhooks accept `username`, `avatar_url` (https only) and Discord-style `embeds` (first embed used: title, description, colour, fields, image, thumbnail, footer, author, timestamp). Stored as the same card bots use. `messages.wh_name/wh_avatar` are guarded so people cannot fake them.
- Bots: new `webhooks` power, `createWebhook`, `listWebhooks`, `deleteWebhook` in the Node and Python SDKs (rebuilt with `python3 scripts/build_sdk.py`); `set_bot_dashboard` and a Dashboard field in the developer portal; profile shows an "Open dashboard" button.
- Role icons: the picker has an upload tile (256 KB). Pictures must live in our media bucket (checked in SQL).
- Settings, Account: list of signed-in devices with sign out per device (`my_sessions`, `revoke_session`).
- Search: `in:channel` (whole-group search). Ping badge: three signal bars, green under 100 ms, amber under 220, red above.
- Tested: 16 more SQL checks, webhook function tests, search unit test, browser checks (ping). NOT tested live: edge function deploy, real uploads, the devices list against real `auth.sessions`, bots from the SDKs.

## v69: owner roles, Manage roles, Administrator, staff from the panel
Run `update_v65.sql`.
- Soundboard upload bug fixed: the sound uploader now passes `{ video: true }` so audio (MP3, M4A, WAV, OGG) is accepted.
- New powers `roles` (Manage roles) and `admin` (Administrator, everything). `has_perm()` treats admin as every power; the client does the same (`can` in Shell).
- Roles, role icons, hoisting and giving roles now need Manage roles (owner always has it) instead of founder only. Manage-roles holders may grant any power except `admin`; only the owner or an Administrator may grant `admin`, or change a person or role that already has it (`guard_admin_power`).
- The owner can be given roles (and pick pickable roles). Their stored powers stay empty because they already have everything; only colour, icon and member list section apply.
- Admin panel, Users, Edit badges: Make staff / Remove staff (`admin_set_staff`, logged). You cannot remove yourself. Staff still need two-factor. Staff can promote and remove each other, so keep the list short.
- Tested: 17 more SQL checks, browser checks (role form now has 4 power groups).

## v70: platform owner, staff tab, more staff tools
Run `update_v66.sql`.
- Platform owner: `platform_owner` table (one row). Until you set it, the oldest staff account counts as the owner. Set it yourself in the SQL editor: `insert into platform_owner(id, user_id) values (1, 'YOUR-USER-ID') on conflict (id) do update set user_id = excluded.user_id;`
- `admin_set_staff` is owner only (replaces the v65 version where any staff could). Staff cannot act on other staff or on the owner (`admin_guard_target`); the owner can suspend, time out, sign out, purge and reset staff accounts.
- Admin panel: new Staff tab (list, owner can add and remove), People rows show a Staff chip and hide moderation buttons on staff for non-owners, Details now has Sign out everywhere, Delete recent messages (1 h to 30 days) and Reset profile, plus the person's groups. All logged.
- Soundboard: clips over 8 seconds open a picker (waveform, slider, preview). The chosen part is cut and saved as a small mono WAV (`src/wav.js`, about 380 KB for 8 s).
- Tested: 19 more SQL checks, unit test for the WAV cutter, browser checks for the staff tab and the picker (desktop and phone). Not tested with a real MP3 in a real browser, or against live Supabase.

## v71: group and people controls for staff

Run `supabase/update_v67.sql` (also in `install_all.sql`).

- **Groups > Manage** (admin panel): stats (members, channels, messages, roles, webhooks, bots), rename, clear picture/banner/description/rules/welcome, reset the invite link, transfer ownership to a member, delete channels (a group always keeps one), list and remove members.
- **Staff notes** on any person or group (`admin_notes`, no RLS policies, only the staff functions can read it). Authors can delete their own; the owner can delete any.
- **People**: newest accounts list when the search is empty, and "Reset username" (staff accounts and the owner are protected by `admin_guard_target`).
- `admin_reset_invites` sets `nook.admin` so the invite-code protection trigger (now updated in v67) lets it through.
- Every action writes to the admin log. Tested in `supabase/tests/smoke.sh` (v67 block) and the Group manage scene in `tests/ui`.

## v72: iPhone (website)

- Safe-area handling so nothing hides under the notch, status bar or home bar when added to the Home Screen; toasts, sheets and the jump button respect it.
- One-time install hint (`InstallTip`): Share > Add to Home Screen on iPhone, an Install button on Android.
- Manifest gets id, scope and category.
(The separate iOS app project was removed in v81. Nook on iPhone is the website, added to the Home Screen.)

Polish pass: restored missing styles for the sound trim picker and the admin detail rows (found by scanning components for class names with no CSS), and aligned names with @handles in admin cards.

## v73: picture and banner editing

- **Profile settings**: the separate banner/picture block is gone. The preview card is the editor: hover the banner or picture for Change / Remove (always visible on touch screens). Still pictures open the crop window (move and zoom); animated GIFs and animated WebPs upload untouched so they keep moving, and the card says so.
- **Group settings > Overview**: `GroupBrand` is a banner + picture preview you edit in place, with the same crop windows (`gicon` square, `gbanner` 3:1 in `ImageCropper.jsx`).
- Terms (section 4) now say pictures and banners may be still or animated and how they are handled. The date is updated; `TERMS_VERSION` is unchanged so nobody is forced to re-accept. Bump it in `src/legal/config.js` if you want everyone to accept again.
- Cropping animated images would flatten them, so repositioning only applies to still images. A true GIF cropper would need a GIF encoder; not done.

## v74: badge order and visibility

Run `supabase/update_v68.sql` (adds `profiles.badge_prefs`, a small checked JSON object `{order, hidden}`).

- Settings > Profile > Badges: arrows to reorder, eye to hide. Order and hiding apply everywhere badges are drawn (`applyPrefs` in `badges.jsx`). Hiding changes only what is shown: staff powers use the real `badges` column.
- Without the SQL, saving still works and a notice says to run it.
- The pill around badges and the ping indicator is removed; they sit directly on the surface.

## v75: edit everything on the profile card

- **Profile tab**: the card is the editor. Display name, @username, pronouns, status (with message), About me, links and name colour are edited in place; picture and banner by hover. Each field looks like the text it becomes and shows its box on hover/focus. Time zone and badge order sit under the card; Chat/Members previews are beside it (below it on phones).
- **Username** is now saved with the rest of the profile (same rules: 3 to 20 letters, numbers, underscores; once every 14 days; taken names are reported). The Account tab still works too.
- **Crop window** rewritten: the whole picture shows dimmed around the crop area, scroll-wheel and pinch zoom, +/- buttons, rotate left/right, reset (or double-click), arrow keys to nudge, and live previews at the real sizes (round avatar at 72/40/24 px, banner strip). Animated GIF/WebP are still uploaded untouched.
- Looked at Discord (profile, banner, decorations, effects, nameplates, per-server profiles), Root (free animated avatars/banners/themes, server import, call transfer) and Yapper (little public information found). Nook already covers most of it. Not built: per-group nicknames/profiles and server import. Both are good next steps.

## v76: nicknames and importing a layout

Run `supabase/update_v69.sql` (nicknames) and `supabase/update_v70.sql` (import). Both are in `install_all.sql`.

- **Nicknames per group**: right-click a member (or tap and hold) > "Change my nickname" / "Set nickname". Founders and Administrators can set or clear others'. Shown in the member list, messages and the profile card (which also says what they go by elsewhere). Works without the SQL (the member list falls back); setting one needs it.
- **Import a layout**: Create group > Import. Paste or choose a Nook structure file (Group settings > Overview > Export, founder only) or a Discord server template JSON. Channels get clean names, roles come in with name and colour but no powers, and it only works on a brand-new group (`apply_group_spec`). Voice channels, bots and messages are not imported.
- Tests: smoke (v69, v70 blocks), `tests/unit/groupSpec.mjs`, browser check for the Import tab.

## v77: cleaner profile settings and bot admin tools

- **Profile settings** show only your card. Name, username, pronouns, status, about me, links, colour, time zone and badge order and visibility are all on it. The Style tab keeps a card-only preview.
- **Cropping** happens inside the banner box (profile and group banners). The cropper has zoom, rotate and reset, and no preview panel. Avatars still use a small crop window.
- **Importing a layout** takes a Discord template link (`discord.new/CODE`). If the browser blocks the lookup, a paste box appears as a fallback. This lookup has not been tested against real Discord.
- **Admin panel, Bots:** a Manage view per bot shows its owner, message count, groups and commands, and lets staff remove it from a group, clear its commands, clear its picture and dashboard link, or delete it. Every action asks for a reason inside the app and is logged. Buttons explain themselves on hover (`data-tip`; hidden on touch and phone widths).
- **Run `supabase/update_v71.sql`** (bot admin tools). Earlier files still needed if not run: v68 (badge order), v69 (nicknames), v70 (import).

## v78: official Nook messages, announcements, one-screen profile editor

- **Run `supabase/update_v72.sql`.** It adds a built-in **Nook** account (marked `is_system`). It sends direct messages that people cannot reply to: a welcome note for new accounts, a notice when an account is suspended or the suspension is lifted, a thanks when a report you sent is closed, and a note when staff delete one of your messages. Staff can also send a message as Nook from People (**Message as Nook**), and send one to everyone with an announcement. Nook's notices skip the rate limit and maintenance mode, and can never block a sign-up. The account cannot be deleted. Existing people do not get a welcome note, only new accounts.
- **Announcements** (Admin, Settings): Info, News and Warning styles, a live preview, a Live/Not showing status, and an option to also send it as a message from Nook to everyone. The banner is checked again when you come back to the tab.
- **Profile editor:** on wide screens the card uses two columns, so name, status, about me, links, colour, time zone and badges all fit without long scrolling.
- Fixed: "mem is not defined" when loading group members. The `window.ethereum` error in your error log comes from a browser wallet extension on someone's device, not from Nook.

## v79: edit things where they live

On the profile card editor: the status dot on your picture opens the status picker, the status message is typed into the speech bubble, the sparkle button on your picture opens avatar decorations (no longer on the Style tab), and badges are picked on the card to move earlier/later or hide. No SQL needed for this update.

## v80: name style on the card, update notes from Nook

- **Run `supabase/update_v73.sql`.** Staff publish an update note in Admin, Settings, Update note. Each person gets it once as a direct message from the official Nook account the next time they open the app (`nook_send_updates`). New accounts start up to date, so they only get the welcome note. The old "What's new" pop-up is removed. The SQL also adds the latest changes as the first note, so current people get it once.
- **Profile editor:** the T button next to your name opens name style, quick looks and name colours. The Card colours button on the banner opens the card theme and banner colour. The Style tab is gone, so every setting is on the one card.

## v81: richer Discord import, banner header spacing, iOS app removed

- **Run `supabase/update_v74.sql`.** Importing a Discord template (or a Nook export) now brings over channel topics, slowmode, announcement and forum channel types, and read-only channels (a channel where Discord denies Send Messages to everyone). Roles come over with their colour, "show apart" setting and powers. Discord permissions are matched to Nook's powers (Administrator becomes Administrator, Manage Messages becomes messages, pin, purge and history, Manage Server becomes customise, bots and auto-moderation, and so on; see `powersFrom` in `src/groupSpec.js`). Nook's own export now includes the same details. Not brought over: voice channels (calls start from any chat), who is in which role, private channels (they become normal channels, and the import says so), bots and messages. The import screen lists what was left out.
- **Groups with a banner:** the name and buttons now sit above the bottom edge with room around them, and the buttons get a soft dark background so they read on any picture.
- **iOS app project removed** (`ios-app/`, `IOS_APP.md` and its build workflow). The add-to-Home-Screen tip for iPhone stays, because it belongs to the website.

## v82: lots of roles

- **Run `supabase/update_v75.sql`.** A group can have up to 250 roles (was 20; 250 is a safety limit), role creation allows 200 per hour, and structure imports bring over up to 250 roles. The Roles tab and the per-person role picker get a search box when there are many roles.
- Popovers on the profile card (badge options, status, decorations, name style, card colours) slide back inside the card and screen if they would run past an edge.

## v83: bots you can message, pickers, roles for bots

Run `supabase/update_v76.sql` after v75 (v72 to v75 first if you have not yet).

- **Direct messages to bots (modmail).** The bot owner turns on "Let people message this bot directly" in the Developer portal (`set_bot_dms`). People then see a Message button on the bot's profile and in the member menu. The bot receives messages as `dm` events (`bot_dm_events`) and answers with `m.reply(text)` or `bot.dm(userId, text)`. A bot may reply to anyone who has written to it, even without a shared group. Bots that do not opt in still refuse (`start_dm` explains why). The official Nook account stays send-only.
- **Encryption is labelled honestly.** DMs between people stay end-to-end encrypted. Chats with bots are plain text so the bot can read them: the composer shows a note, the lock button is hidden for those chats and the bot's profile says so.
- **Pickers in slash commands.** Option types `user`, `channel` and `role` show a list in the command form. Role names are checked without regard to case.
- **Roles for bots.** New `roles` power; `bot.roles(group)`, `bot.giveRole(group, user, roleName)`, `bot.takeRole(...)` (Python: `roles`, `give_role`, `take_role`). Command `perm` now accepts any group power.
- **Official account icon.** The Nook account always shows the Nook icon, drawn by the app.
- SDKs rebuilt (Node and Python) with the `dm` event and role helpers; both tolerate a database that has not run v76 yet. Docs (Developer docs, library reference, AI prompt) cover all of it.
- Tests: `smoke.sh` v76 block, a UI scene for the command pickers.

## v84: more bot actions, honest labels for the Nook account

Run `supabase/update_v77.sql` after v76.

- New bot actions: `bot.createRole`, `deleteRole` (roles power), `setNickname` (members power), `memberInfo` (any bot in the group). Python: `create_role`, `delete_role`, `set_nickname`, `member_info`.
- **The official Nook account is not end-to-end encrypted, by design.** Nook's server writes those notes (welcome, report outcomes, updates), so the server necessarily sees the text. A claim of E2EE there would be false, so the composer and the account's profile say it is protected in transit and storage only. Chats between people remain end-to-end encrypted.

## v85: bans, removing people, more bot actions (Discord parity)

Run `supabase/update_v78.sql` after v77.

- **Bans.** New `group_bans` table. A trigger on `group_members` refuses any insert by a banned person, so invites, codes, bots and imports are all covered. `ban_member`, `unban_member`, `kick_member`, `group_ban_list` need the Manage members power (or admin). The member menu has Remove and Ban; group settings, Members, lists the banned with an Unban button. The audit log shows bans, unbans and removals.
- **Bot actions:** `bot.ban`, `unban`, `bans` (members), `bot.setChannel(id, { slowmode, readOnly })` (channels), `bot.reactions(messageId)`. Python equivalents are snake_case.
- Compared with Discord bots, Nook now has: slash commands with typed options and pickers, buttons, menus, forms, hidden replies, message-menu commands, embeds, polls, webhooks, DMs and modmail, roles, nicknames, bans, timeouts, purge, pins, channel management, audit log, storage, timers and presence. Not here: voice for bots, per-channel permission overrides, threads for bots, command autocomplete.

## v86: forum posts for bots, searchable command choices

Run `supabase/update_v79.sql` after v78.

- `bot.createPost(forumId, title, body)`, `bot.setPost(postId, { pin, lock })` (Python `create_post`, `set_post`). Posts are Nook's threads; the bot writes in a post with `bot.send(postId, ...)`.
- Command options accept up to 100 choices; over 25 the command form shows a type-to-search box.
- **Since built (v87):** per-channel role access and live autocomplete, see below. Bots in voice calls are deliberately not built (needs a media worker alongside LiveKit, which a website-only project cannot ship).

## v87: role access for channels, live autocomplete

Run `supabase/update_v80.sql` after v79.

- **Channel access by role.** Channel settings has "Who can see this channel" and "Who can post". Empty means everyone. `channels.view_roles` and `post_roles` are cleaned to roles of the same group. The founder, admins (and, for posting, people with the messages power) always pass. A forum post follows its forum. Enforced in: the channels and messages read policies, a before-insert trigger on messages, search, mentions, unread and mention counts, forum posts and every bot read (events, history, pins, search, reactions, poll results). Webhooks still post wherever their owner pointed them. The composer shows "Only certain roles can post" when posting is limited. Deleting a role removes it from the lists; a list that becomes empty means everyone again, so check channel access after deleting a role.
- **Live autocomplete.** Mark an option `autocomplete: true` (or register `bot.autocomplete(command, option, fn)`); the command form asks the bot as you type (`autocomplete_ask`, answered through `bot_autocomplete_requests` and `bot_autocomplete_answer`, up to 25 suggestions). Suggestions arrive after the bot's next poll, usually one to two seconds.
- Bots: `bot.setChannelAccess(channelId, { view, post })` (role names, channels power), `bot.autocomplete(...)`. Python: `set_channel_access`, `@bot.autocomplete`.
- Tests: 25 new smoke checks (private channel invisible, unreadable, unsearchable, unpostable, bot blind, role gives access, post roles, foreign roles dropped, autocomplete round trip and privacy) and a UI check for the suggestion field.

## v88: polish pass, status rings, safer GIFs, update embeds

Run `supabase/update_v81.sql` after v80.

- **Status on decorated avatars** is a coloured ring around the picture (online, idle, do not disturb; none when offline or invisible); undecorated avatars keep the dot, including the platform badge. The profile card also names the status in words.
- **Update notes are embeds.** `nook_send_updates` delivers up to the latest three unseen notes as an embed from the Nook account (title, bullet list, footer, time). Older accounts get them once; accounts under a day old start with nothing, since they already get the welcome note. Staff keep publishing from Admin, Settings. The notes for this round are added by the SQL.
- **GIFs.** Search uses GIPHY's PG rating, drops anything rated higher, and refuses a list of explicit search words. A pasted GIPHY link is checked against its rating before it is sent, and a GIF that is not G or PG shows a "hidden" note instead of the picture. Without a GIPHY key there is nothing to check against, so this part needs `VITE_GIPHY_KEY`. A database trigger also blocks links to well-known adult sites in group channels (direct messages are end-to-end encrypted, so they cannot be checked).
- **No built-ins:** role icons are uploaded pictures only (constraint tightened, old names cleared) and the call soundboard has no bundled sounds, only the clips a group uploads.
- **Icons:** every glyph used as an icon in the interface is now an SVG (the group-sidebar chevrons, arrows and check marks in text were replaced); decorative emoji were removed from the bot templates and docs. Emoji that are the content itself (reactions) stay.
- **Spacing:** padding, margin and gap values that were off the 4px grid (5, 7, 9, 11, 18 and 22) were snapped to the grid.
- Right-click a group in the rail: Mark group as read, Copy group name.

## v103: apps on the main screen, permissions, review, clearer restrictions

**Run `supabase/update_v94.sql`** (after v93), then deploy the site. If you use push notifications, redeploy the `send-push` function.

- Apps open in the main area and can be dragged into any category (by people who can manage channels). Right-click for more.
- Code apps declare permissions (group data, personal data, post, member names). The database enforces them.
- Review: sandbox test run, warnings to look at, changes since the last approval, history, a checklist, user reports, owners told.
- Frozen groups and time-outs are shown to the people affected, with the reason. The freeze reason is visible to members.
- Fixed: owners could lift a staff freeze; app commands could post in restricted channels; code apps never finished starting
  on a real database; YouTube players were blocked (music, watch together).

**Known limit:** code apps have no normal network access, but a deliberately dishonest one could still try to leak what it can
see using browser tricks such as peer connections in a nested frame. Submitted code that creates frames or peer connections is
refused, which a determined author could disguise. Read code before approving it.

## v102: code your own apps

Inspired by Root apps (which have their own interface and shared state), people can now write their own. **Run `supabase/update_v93.sql`** after v91 and v92 (safe to run again).

- A new part type, **Code app**: one file of HTML, CSS and JavaScript up to 200,000 characters. The old limits are lifted: up to 20 parts and 25 commands per app.
- It runs in an `<iframe sandbox="allow-scripts" srcdoc>` (`src/components/CodeFrame.jsx`). No `allow-same-origin`, so it has an opaque origin: no cookies, no Supabase session, no `localStorage`, no access to the parent page. A content-security-policy inside the document (`src/appSdk.js`) blocks all network requests, outside scripts and images (inline `data:` images only), forms, frames and plugins. The browser checks verify `fetch`, `parent.document` and `localStorage` are all blocked.
- The only way out is the `nook` toolkit, a message bridge the host checks (only messages from its own frame): `nook.ready`, `nook.user`, `nook.group`, `nook.isManager`, `nook.storage.get/set/delete/list`, `nook.on('storage')` and `nook.post(text)`. Storage is shared by the whole group (table `app_kv`, 500 keys and 20,000 characters a value per part). `nook.post` asks the person to confirm, then goes through `app_post`: only the channel the person has open, 500 characters, 10 a minute, `@` removed, posted by the app's account with the person's name in front.
- `index.html` sets `frame-src 'self'`, so a code app cannot redirect its own frame to another site to carry data out. If you add an embed from another site later, this line has to allow it. One gap remains: browsers give pages no reliable way to block WebRTC, so a hostile app could still try to leak data that way. Staff review is the guard.
- The editor has a code box, "Use an example" (a shared counter) and "Test it", which runs the code in the same sandbox with in-memory storage and shows what a post would say without sending it.
- Review: staff see the full source in the review tab (and the checklist) before approving. The library and sidebar never expose the code; only group members receive it when they open the part. Staff and group managers can suspend or remove an app, which also stops its frame.
- Docs: the Build an app tab and `/docs` describe the toolkit and the rules.
- Honest limits: code apps run only in the browser of whoever has them open. There is no always-on server code, no timers while nobody is looking, no outside services, no reading of chat messages. That is the price of keeping them safe to run; a hosted runtime would be a separate project. Staff approval is still the main safeguard against abuse such as spam posting or misleading text, so review the source.
- Tested: database checks (permissions, sharing, limits, posting, cleanup) and browser checks for the sandbox (attributes, bridge round trip, blocked network, parent and storage), the editor, Test it and the example. Not tested against a live Supabase or with a second person using the same app at once.

## v101: apps with pages, boards and suggestion boxes

Inspired by how Root apps get their own spaces, an app can now bring parts as well as commands. **Run `supabase/update_v92.sql`** after `update_v91.sql` (safe to run again).

- Three kinds of part, up to 3 per app: **board** (2 to 6 columns, members add cards and move them, anyone can delete their own, managers any), **suggestion box** (members post, everyone votes, people who can customise the group set open, planned, done or declined) and **page** (up to 4000 characters of text). An app needs at least one command or one part.
- New tables `app_items` and `app_votes` (no direct access). New functions `app_module_load`, `app_item_add`, `app_item_move`, `app_item_delete`, `app_item_vote`. `app_save`, `app_problems`, `app_library`, `group_apps` and `admin_app_queue` now include parts. Removing an app, or the group, removes its cards and votes. Rate limits apply to adding, moving and voting.
- Parts open from an "Apps" list at the bottom of the group's channel list, in a window (`src/components/AppModule.jsx`). Boards and suggestion boxes refresh every 15 seconds while open and on every action. The editor in the App Library has "Add board / suggestion box / page", and the review tab shows the page text and columns.
- Rerun note: `update_v91.sql` now drops and recreates the three functions whose return shape v92 changed, so running v91 then v92 in order is always correct.
- Tested: database checks (build, rules, install, add/move/vote/delete, permissions, cleanup) and browser checks for the board, suggestion box, page and editor. Not tested: against a live Supabase, and the sidebar list inside the real app (the test harness has no full shell). Cards cannot be dragged between columns yet; each card has a move menu.

## v100: the App Library

Apps replace bots. An app is a listing plus up to 12 slash commands that reply with text. Anyone can build one, staff approve it, and group managers add it to a group.

**Run `supabase/update_v91.sql`** (safe to run again). It adds the `apps` and `app_installs` tables (no direct access, only functions) and these functions:

- Building: `app_save`, `app_submit` (returns a list of problems, empty when accepted), `app_withdraw`, `app_delete`, `my_apps`. Only drafts and sent-back apps can be edited; an approved app has to be withdrawn first and stops working until it is approved again.
- Requirements are enforced in the database by `app_problems`: name 3 to 32 characters (no Nook/official/staff/admin/support), tagline 10 to 80, description 80 to 2000, 1 to 12 commands, command names 2 to 24 of `a-z 0-9 - _` and not one Nook already uses, descriptions 5 to 100, replies up to 1500, no @everyone or @here, https links only. `src/apps.js` mirrors these so the editor can show a live checklist.
- Library: `app_library` (approved apps only, search, category, sort), `app_my_groups`, `group_apps`, `app_install` (founder or "customise" permission, up to 15 apps a group, no clashing command names), `app_uninstall`.
- Running: `app_run` posts the reply as the app's own hidden account (like a webhook, so it never shows in member lists or counts). Placeholders: `{user}`, `{args}`, `{group}`, `{channel}`. Anyone in the group can use a command, 20 a minute each; `@` is stripped from what people type.
- Review: staff tab "App review" (`admin_app_queue`, `admin_app_review` approve, send back, suspend; a note is needed to send back or suspend). Everything is written to the activity log.
- Where it is in the app: user menu > App Library (browse, My apps, Build an app docs), group settings > Tools and insights > Apps, and typing `/` in a channel lists the commands of added apps. `/docs` shows the same guide on its own page.
- Cleanup: removed two superseded "cartoony" style blocks (about 4.7 KB). Checked by screenshots of 51 screens at desktop and phone size before and after; only scenes that differ between two identical runs (times, animated decorations) varied.
- Not done on purpose: apps cannot run code, call outside services or read messages. That keeps approval simple and safe; it can grow later.
- Tested: database checks in `supabase/tests/smoke.sh` (build, submit, rules, review, install, run, suspend, remove, delete) and browser checks for the library, editor, review queue and group panel. Not tested against a live Supabase, and typing a command in the real chat box was not clicked through in a browser.

## v99: speed and steadiness

- `vite.config.js` injects `<link rel="preconnect">` for the Supabase origin (from `VITE_SUPABASE_URL`) at build time.
- `public/sw.js` (cache `nook-shell-v2`) serves `/decorations/*` and `/mascot/*` from the cache and refreshes them quietly; `netlify.toml` gives those folders a 30 day cache header.
- Chat: a failed send while offline now explains itself and keeps the text in the box.
- Audit result: the message list is already memoised (typing does not rebuild it), off-screen messages use `content-visibility`, and LiveKit, emoji data and modals load on demand, so no further splitting was needed.
- No SQL changes. Not tested against a live Supabase, and the service worker change was only syntax-checked, not run in a browser.

## v98: redesign

A full visual overhaul, done as one final layer at the end of `src/styles.css` (`v98 redesign`) so every earlier component rule keeps working.

- New `:root` tokens: calmer graphite surfaces (`--bg-0` to `--bg-4`), softer hairlines, radii 6/10/14/18, layered floating shadows, one ease curve with no bounce.
- Removed the chunky look: no offset "lip" shadows on buttons, cards, tiles and the composer; borders are 1px everywhere; hover is a tint, never a hop.
- Rail tiles 44px with a slim accent indicator; sidebar 256px; headers 54px; composer is one field with a focus ring on the container.
- Menus, dialogs and the profile card use a hairline plus soft shadow. Scrollbars are thin and appear on hover.
- UI harness has a new `shell` scene (rail, sidebar, chat, members). `node tests/ui/shot.mjs` (env `SCENES=shell,richcard`) writes screenshots to `/tmp`.
- No SQL changes in this round. Not tested: the live app against Supabase; only isolated screens were checked in a browser.

## v97: bots retired, quieter look

Run `supabase/update_v90.sql` on top of v89 (it is safe to run twice).

- **Bots are removed completely.** Every bot account, its messages and group memberships are deleted. The bot API (tokens, slash commands, buttons, forms, events, storage), the bot admin tools, the developer portal, the Node and Python SDKs, the examples and the docs are gone. The Developer portal and `/developers` now show "Something new is in the works".
- **Webhooks are kept.** A webhook posts as its own hidden account, so the tables and two tiny helpers webhooks depend on stay (`bots` and `interactions` are empty and closed to everyone, `bot_hash` and `bot_hit` are internal). Nobody can create a bot any more.
- **Quieter chat:** the search icon in the chat header is now a search field; Settings > Appearance has message spacing (comfortable or compact) and text size.
- **Tests:** the database tests still run the old bot-era checks first, then apply v90 and check that no bot accounts or bot functions remain and that new webhooks still post. The browser checks cover the new notice.
- **Older sections below** that talk about bots, the SDKs, `build_sdk.py` or `check_docs.mjs` describe features that no longer exist.

## v96: bot banners, more staff tools, developer portal layout

Run `supabase/update_v89.sql` on top of v88.

- **Bot banners and pictures:** in the developer portal each bot has a header with a banner (cropped like your own, or just a colour) and a picture you can change. Animated pictures keep moving. Needs `update_bot_banner` from v89.
- **Developer portal layout:** list on the left in its own panel, a profile-style header per bot, tabs under it, facts in tidy boxes.
- **Staff tools:** activity charts for a person and for a group (14 days), set a specific username, close every open report about someone, transfer a bot to another person, and suspend all authors of a message search at once (staff accounts are skipped, up to 100).
- **Fixed:** staff renaming an account was blocked by the 14-day username rule meant for people. Staff changes now skip it.
- **Tests:** database tests for each v89 function; browser checks that the developer portal header and facts stay inside their boxes on desktop and phone.

## v95: group tags, profile menu, social links, staff and developer tools

Run `supabase/update_v88.sql` on top of v87.

- **iOS app removed completely:** `ios-app/`, `IOS_APP.md`, the `ios.yml` workflow and all mentions are gone. Nook on iPhone is the website, added to the Home Screen.
- **Group badges:** the first group badge a person wears shows as a small tag (picture and label, group named on hover) next to their name in chat and on their card. The card lists every group badge as a row with the group it is from.
- **Social links:** each link shows the site name and the handle taken from the address (GitHub, X, YouTube, Twitch, Steam, Spotify and more; other sites show their domain). The small card shows round icon buttons.
- **Activity card:** a header (Playing, Listening to...), a larger program icon, the title and a line under it. Spotify is split into song and artist, with an elapsed timer that counts every second while the card is open. Detection itself is unchanged and still runs only in the Windows app.
- **Profile menu:** grouped into Presence (status, custom status, activity, share toggle) and Account (edit profile, switch account, voice and video, More). More holds the developer portal, Nook home page and Copy my user ID.
- **Staff tools:** Overview lists the busiest groups and most active people of the week. Groups > Channels can rename a channel or clear its last 500 messages. Message search can suspend the author. All need a reason and are logged.
- **Developer portal:** a bot Overview tab (status, groups, commands, created date, copyable bot ID, the groups it is in) and a search box once you have more than four bots.
- **Tests:** database tests for each new function; browser checks that links and activity cards stay inside the profile card on desktop and phone.

## v94: fixes, admin controls

Run `supabase/update_v87.sql` on top of v86.

- **iOS app removed again, completely** (v95). Nook on iPhone is the website, added to the Home Screen.
- **Fixed:** the announcement bar failed with "NoticeBanner is not defined" because the Shell never imported it. `npm run test:unit` now also runs `scripts/check_jsx.mjs`, which fails if a component is used in JSX without being imported.
- **Fixed:** the Nook button in the rail was stretched and its ring cut off, because the new home screen reused the class name `home`. It is now `home-page`.
- **Admin controls:** see the Admin panel section below.

## v93: layout fixes

Run `supabase/update_v86.sql` (only queues the update note from Nook).

- **Rail:** the Nook (home) button and the group tiles no longer make the rail scroll sideways or up.
- **Home:** cannot scroll sideways; long names wrap inside their cards.
- **Channel settings:** the tab bar lines up with the rest of the form instead of touching the edges, and Add role opens a clear panel (search, colour, an Add button on each row) instead of a small floating menu.
- **Safety nets:** the announcement bar and the home screen sit behind their own error guard, so if one ever fails the rest of Nook keeps working. The "Something went wrong" page now shows what failed and has a Try again button.
- `npm run test:audit` opens every test screen at phone and desktop width and reports content that sits off screen or text that spills out of its box.

## v92: announcements, Discord-style channel permissions, new home

Run `supabase/update_v85.sql` on top of v84.

- **Announcements** are saved reliably (the old update could silently do nothing if the row was missing), can end by themselves (1 hour to 1 week), show to everyone without a refresh (checked every minute and when you return to the tab), and removing one clears it for everybody. Before the SQL is run, the old behaviour still works.
- **Staff switches:** pause new groups and pause new bots (staff are exempt), next to sign-ups and read-only. The activity log can be exported as a CSV file.
- **Channel permissions** are on their own tab: pick Everyone or only the roles you add, with an Add role menu, instead of listing every role.
- **Home** shows where you left off, friends online, your groups and the latest update.
- **Terms, Privacy, Guidelines, Copyright and Safety** are laid out like the rest of Nook, with a sidebar and a contents list.
- **Group badges** show as pictures on the card with the group named on hover.
- **Fixed:** forum post options (pin, lock, delete) were being overridden by the call and members buttons and never showed.
- Landing page copy updated for roles, bots, chat categories and the Windows app.

## v91: chat categories by drag, group badge pictures, roles on cards

Run `supabase/update_v84.sql` on top of v83.

- **Chats:** drag a chat onto a category to file it, or onto the plain list to take it out (right-click also offers Move to). Drag a category header onto another category to reorder them. Closing a chat with the X is instant and rolls back with an error if the server refuses.
- **Channel and Category buttons** stay pinned to the bottom edge of long channel lists.
- **Group badges** have their own section on the profile card, apart from account badges, and can use a picture the group uploads. You equip them on the card in profile settings.
- **No browser pop-ups:** confirmations, prompts and alerts were already Nook's own dialogs; the browser's "Please fill out this field" bubbles are now replaced by a Nook notice too (the form still refuses to submit and the field gets focus). The only browser prompt left is the system's own app-install sheet, which cannot be replaced.
- **Roles** a person has in a group are listed on their profile card.

## v90: DM categories, group badges, drag-to-arrange profile badges

Run `supabase/update_v83.sql` on top of v82 (or re-run `install_all.sql`). Safe to run again. It also queues two update notes that the Nook account sends to everyone as embeds the next time they open the app (add a `changelog_posts` insert like these to every future update file so Nook announces it automatically).
- **Announcement bar fix.** Publishing a site announcement made the bar sit beside the rail and squash the app; it now sits above the whole app.

- **DM categories.** Personal folders for your chats (`dm_categories`, `dm_category_items`; up to 20, names 1 to 24 characters). Right-click a chat for Move to, Remove from category or Move to new category. Right-click a category for Rename, Move up or down, Collapse and Delete. Deleting a category keeps its chats. Until the SQL is run the list simply shows no categories.
- **Group badges.** In group settings (Customize permission) a group can switch on one badge with a name and colour (`set_group_badge`). Members choose up to three to wear in Settings, Profile (`set_my_group_badges`). Anyone can read them through `group_badges_of`, and a badge disappears if the person leaves or the group turns it off.
- **Profile badges.** Drag badges to reorder them, hover one for a small hide or show button, or use the arrow keys and Delete.
- **Layout.** The profile banner always spans the card, the channel type picker uses compact equal cards, and the admin Settings page uses one spacing scale.
- **Right-click.** Groups (open, settings, copy name or ID), channels (copy ID, move to category) and categories (collapse or expand all, copy name).

Not tested against a live Supabase project or real browsers beyond the Chromium harness.

## v89: role order, closing chats, quieter Nook and bot chats

Run `supabase/update_v82.sql` after v81.

- **Role hierarchy.** `group_roles.position` (0 is highest; existing roles keep their creation order). New roles go to the bottom. A person's name colour, icon and member-list section come from their highest role. People who hold roles can only edit, delete, give or take roles below their own highest role, and can only change, remove, ban or time out people ranked below them (`role_rank`, `assert_role_below`, `assert_person_below`). The owner is above everything. People given powers one by one with no role are not limited by the order, which keeps bots with person-level powers working. The Roles tab has up and down buttons (`reorder_roles`), roles above you show "Above you", and the powers check for giving Administrator still comes first.
- **Close a chat.** `dm_hidden` + `close_dm`, `reopen_dm`. A small x on the row (and "Close chat" in its menu) hides it from your list only. A new message from either side, or opening it from a profile, brings it back.
- **The Nook account has no status**, anywhere: no dot, ring, platform line or status chip. Chats with Nook and with bots show no encryption notices or lock, and bot chats are never blocked waiting for encryption. Note that bot DMs are still plain text server-side, as the README and Developer docs say; only the in-chat wording was removed.
- **Categories.** They were already there for anyone with Manage channels; the Channel and Category buttons now stay pinned at the bottom of the list, and right-clicking empty space offers Create channel and Create category.

## v104: embed cards, simpler corner menu, staff panel layout

**Run `supabase/update_v95.sql`** (after v94), then deploy the site.

- Embed dropdowns are drawn on the page itself, so they no longer scroll the chat or appear off screen.
- Embed builder: up to 10 extra cards, 10 buttons, 25 dropdown options. A button or dropdown option can open a link, show a note, show a card to that person, or offer to post a card in the chat.
- A posted card appears under the name of the person who pressed, after they confirm. @mentions in it are switched off.
- A whole embed can be 8000 characters (ordinary messages stay at 2000). Without `update_v95.sql`, embeds over 2000 are refused.
- Code apps: forms, pointer lock, `alert()` (as a notice) and an in-memory `localStorage` work. Forms are never sent anywhere and links do not leave the app.
- Known limit: a dishonest code app cannot send requests out, but a blocked page move or form can still make the browser open a connection to a host name, which could carry a little data. This was already true of page moves before v104. Read an app's code and its warnings before approving it.
- Corner menu: picture, name and badges, with Status, Edit profile and Settings.

## v106: private storage for apps

**Run `supabase/update_v97.sql`** (after v96), then deploy the site.

- `nook.records`: private entries the database protects. A member gets only their own; people who manage the group get all, can reply, and can keep notes members never receive. Needs the new "Keep private records" permission.
- `nook.settings`: everyone reads, only managers write.
- `nook.storage` is unchanged and still shared by the whole group. `nook.isManager` only decides what an app shows.
- Submission is blocked in the editor for serious findings, including private information in shared storage. The database itself only refuses the plain cases (frames, password boxes, redirects, tracking, literal keys such as `ticket:`), so review still matters.
- The editor ticks the permissions your code needs, can test as a manager or a member, and has a tickets example. "My apps" docs can copy a toolkit guide for an AI assistant.
- Existing apps that keep tickets in `nook.storage` are not moved: change the code to `nook.records` and submit again. Old entries stay in shared storage until the app deletes them.
- Records are private from other members and other apps' users, not end-to-end encrypted: whoever runs the database can read them. An app's code runs with the access of the person using it, so staff should still read it.

Also in v106, **run `supabase/update_v98.sql`** after v97:

- App parts keep their own key. Before, removing or reordering parts could hand one part's data to another. Data already mixed up this way is not moved back.
- "Download my data" includes your app records and personal app data (not managers' notes).
- Five different members (accounts over three days old, in groups using the app) reporting an app suspends it until staff approve it again. A co-ordinated group could abuse this; restoring is one click. Change the number in `app_auto_pause` if needed.
- Test runs report errors, refused calls and private writes to shared storage (which block submission). Findings show how to fix and jump to the line, unsaved editor work is kept, and reviewers see which findings are new since the last approval.

## v105: longer messages, automatic app checks

**Run `supabase/update_v96.sql`** (after v94; it includes what v95 did), deploy the site, and redeploy the `webhook` function if you use webhooks.

- Messages: 4000 characters. Embeds: 32000. Long ones start folded.
- App review runs an automatic check (`src/appScan.js`). It parses the code, so names hidden as `'loc' + 'ation'` or with `atob` are seen; it flags ways of leaving the frame, hidden or minified code, posting without a button press, endless loops, code that will not run, scam wording, risky links and permissions that do not match what the code does. The queue puts the riskiest first. It never approves or rejects on its own, and it can be fooled, so still read the code.
- Refused at submit by the database: frames, peer connections, password boxes, redirects, preconnect, `document.write`, known tracking and mining services.
- New dependencies `acorn` and `acorn-walk` (only loaded with the App Library and staff panel). `npm install` picks them up.

