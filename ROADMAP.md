# Nook roadmap

Status: [x] done, [ ] planned. Each release is a bundle that can ship on its own. Order is chosen so later work gets easier.

## Release 1: Foundation (in progress)
- [x] One-file install for new projects (`supabase/install_all.sql`, made by `python3 scripts/bundle_sql.py`)
- [x] Download my data (Settings > Account)
- [x] "What's new" popup after updates (`src/changelog.js`)
- [~] Split `Chat.jsx`: search bar and encryption notices are out (1430 to 1380 lines). Next: message row, composer, menus (needs a live-app check)
- [ ] Split `styles.css` by area, checked with screenshots at 360px and 1440px
- [x] Browser tests (Playwright) for UI pieces rendered on their own: `npm run test:ui` (search, encryption notices, what's new, account switcher, at 1000px and 360px). Still to add: full-app flows against a real Supabase project
- [x] Admin health tab: 7-day charts, busiest actions, app errors, database size (`update_v39.sql`). Still to add: bot error log

## Release 2: Groups that scale
- [x] Roles with colour and permission bundles, given to members (`update_v40.sql`). Still to add: role icons, role mentions, role name colour in chat messages
- [x] Automod: block links, repeated messages, too many mentions, blocked words, and raid protection (`update_v41.sql`). Slow mode already existed. Still to add: allowed-link list, a log of blocked messages, timeouts for repeat offenders
- [x] Group templates (Friends, Study, Gaming, Community) and pick-your-interests roles in the welcome window (`update_v42.sql`). Still to add: more templates, a multi-step onboarding with questions
- [x] Events with Going/Maybe RSVPs and an in-app reminder bar (`update_v43.sql`). Still to add: push reminders when the app is closed, recurring events, a voice channel that opens at start time
- [x] Owner insights tab: members, 14-day messages, people who posted, new members, busiest hours (your local time), top channels and people, quiet members (`update_v44.sql`). Counts only
- [ ] Public group directory (needs reports and abuse controls first)

## Release 3: Messaging
- [x] Mentions inbox (`update_v45.sql`): bell icon in the sidebar, 30 days of messages that name you or use @everyone/@here, with an unread count. (`@here` and `@everyone` already existed.) Still to add: thread list with unread counts, jump straight to the message
- [~] Search filters: from:, has:, before:, after: already exist. Still to add: in:channel and a filter picker
- [x] Drafts per group channel (saved on this device) and "Remind me" on any message (`update_v46.sql`). Still to add: scheduled messages, a reminders list, reminders when the app is closed
- [x] Forward a message to any channel you can post in (`update_v48.sql`; group channels only for now, private chats are not a destination). Still to add: link previews (needs a server-side fetch)
- [x] Disappearing messages (1 hour, 1 day, 1 week) per group channel or private chat (`update_v47.sql`)
- [x] Multi-image posts: up to four images in one message (`update_v50.sql`; not available in end-to-end encrypted DMs, which carry one file)
- [x] Edit history for group messages, visible to the author and anyone who moderates the group (`update_v49.sql`)
- [ ] Forum and announcement channels

## Release 4: Calls and activities
- [ ] Push-to-talk, per-user volume, picture-in-picture, soundboard, call reactions
- [ ] More activities (trivia, drawing guess, listening party) and per-group leaderboards
- [ ] Watch Together queue and sync correction

## Release 5: Bots and developers
- [x] Webhooks: post to one channel by URL (`update_v52.sql`, Webhooks tab in group settings). Now one URL via the `webhook` edge function (v53). Still to add: embeds and a username override in the payload
- [ ] Scopes shown at invite time; bot analytics; versioned API and changelog
- [ ] Local test mode

## Release 6: Look, access, reach
- [ ] Shared page header and tabs for Settings, Admin, Developer Portal, Friends
- [ ] Skeleton loading, friendlier empty states, density setting, light theme and accent presets
- [ ] Mobile bottom navigation and swipe gestures
- [~] Keyboard shortcuts panel is done (press ?). Still to do: screen reader pass, text size, high contrast, translations file, RTL
- [ ] Installable PWA with working push; Windows tray and auto-update
- [ ] Device and session list, login alerts, app lock

## Rules for every release
Each feature ships with: SQL plus smoke tests, docs (README and bot docs gate), a screenshot check at 360px and 1440px, and an entry in `src/changelog.js`.

- [x] Illustrated avatar decorations with Still/Animated switch (`update_v51.sql`)

- [x] v55 frames removed, name fonts and effects
- [x] v56 role presets, role hoisting, member-list sections, desktop 0.2.0 performance and updates



- [x] Scheduled messages (v58)
- [x] Announcement and forum channels (v59)
- [x] More role powers and role icons (v57)
