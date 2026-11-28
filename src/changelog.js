// Newest first. The popup shows once per version; add an entry here whenever you ship something people should notice.
export const CHANGELOG = [
  { version: 72, date: 'Nov 2026', title: 'Your badges, your order', items: [
    'Put your badges in the order you like and hide any you would rather not show. Find it in Settings under Profile.',
    'Badges and the call ping indicator no longer sit inside a pill, so they look lighter.',
  ] },
  { version: 71, date: 'Nov 2026', title: 'Edit pictures on your card', items: [
    'Change your picture and banner right on your profile card. Hover it, or tap on a phone.',
    'Crop and zoom windows for your picture, banner, and now your group picture and banner too.',
    'Animated GIF and WebP pictures and banners are supported and keep moving.',
  ] },
  { version: 70, date: 'Nov 2026', title: 'Nook on your iPhone', items: [
    'Add Nook to your Home Screen from Safari for a full-screen app. It now stays clear of the notch and home bar.',
    'Tidier spacing on phones: toasts, sheets and buttons respect the screen edges.',
  ] },
  { version: 69, date: 'Nov 2026', title: 'More staff controls', items: [
    'Groups in the admin panel now open a Manage view: stats, rename, clear picture and texts, reset invite link, transfer ownership and delete channels.',
    'Private staff notes on people and groups, visible only to staff.',
    'People tab shows the newest accounts before you search, and staff can reset a username that breaks the rules.',
  ] },
  { version: 68, date: 'Nov 2026', title: 'Staff tools', items: [
    'Longer than 8 seconds? When you add a soundboard sound you can now pick which 8 seconds to keep and listen first.',
    'Only the owner can make or remove staff. A new Staff tab in the admin panel lists everyone.',
    'The owner can suspend or time out staff. Other staff cannot touch staff or the owner.',
    'New staff tools on a person: sign them out everywhere, delete their recent messages, reset their profile, and see which groups they are in.',
  ] },
  { version: 67, date: 'Nov 2026', title: 'Owner roles, Manage roles and Administrator', items: [
    'The owner can now hold roles, so they get a colour, an icon and a place in the member list like everyone else.',
    'New Manage roles power: make and give out roles. Anyone with it can hand out any power except Administrator.',
    'New Administrator power: every power in the group. It is marked dangerous, and only the owner or another Administrator can give it.',
    'Staff can now be added and removed from the admin panel.',
    'Fixed: MP3 and other audio files can now be added to the soundboard.',
  ] },
  { version: 66, date: 'Nov 2026', title: 'Webhooks, bots and devices', items: [
    'Webhooks never show in the member list, and can post under their own name and picture with embedded cards.',
    'Bots can create webhooks and link a dashboard that shows as a button on their profile.',
    'Upload your own picture as a role icon.',
    'Settings now lists your signed-in devices so you can sign one out.',
    'Search understands in:channel. The call connection badge now shows signal bars.',
    'Announcement channels now explain what they are when you create one.',
  ] },
  { version: 66, date: 'Nov 2026', title: 'Webhooks, bots and a tidy-up', items: [
    'Webhooks are never shown in the member list or counted as members.',
    'Webhooks can post with their own name and picture, and send Discord-style embed cards.',
    'Bots with the webhooks power can create webhooks, and a bot can link a dashboard that shows as a button on its profile.',
    'Roles can use your own uploaded picture as their icon.',
    'Your signed-in devices are listed in Settings so you can sign one out.',
    'Search understands in:channel when you search the whole group.',
    'Nicer ping bars in calls, colourful Activities menu and clearer explanations of channel types.',
  ] },
  { version: 65, date: 'Nov 2026', title: 'Your own soundboard sounds', items: [
    'People with the emoji power can add short sounds to a group in Group settings, under Customise.',
    'Open the smiley in any call, private ones too, and you will find the sounds from every group you are in.',
  ] },
  { version: 64, date: 'Nov 2026', title: 'Group tools', items: [
    'Admins can switch on Tasks and Notes for a group in Group settings, under Tools. Nothing shows until they do.',
    'Once a tool is on, everyone in the group gets a Tools button in the group header.',
    'Status dots now sit on the corner of every avatar, decorated or not, so they look the same everywhere.',
  ] },
  { version: 63, date: 'Nov 2026', title: 'Reactions and a soundboard', items: [
    'In a call, the smiley button sends a floating reaction everyone sees.',
    'The same menu has a soundboard of ten sounds. You can turn other people\'s sounds off in Voice settings.',
  ] },
  { version: 62, date: 'Nov 2026', title: 'A tidier member list', items: [
    'The member list now works like Discord: people who are on are grouped under their displayed roles, then Online, and everyone else sits dimmed under Offline.',
    'On decorated avatars the status dot now sits just outside the artwork instead of covering it, in the member list, your panel and everywhere else.',
    'Your own panel at the bottom of the sidebar is roomier, and the Developer portal moved into your menu.',
  ] },
  { version: 61, date: 'Nov 2026', title: 'Quicker link previews', items: [
    'Link cards load faster and are shared between everyone in a group, so popular links are only looked up once.',
    'Mentions in your inbox now take you straight to the message.',
  ] },
  { version: 60, date: 'Nov 2026', title: 'Catch up and call controls', items: [
    'A red New marker shows where your unread messages start when you open a chat.',
    'In calls, hover someone to set their volume just for you. Nook remembers it.',
    'Account settings can sign you out of all your other devices.',
  ] },
  { version: 59, date: 'Nov 2026', title: 'Calmer chat, update alerts', items: [
    'The chat header is calmer: saved messages, activities and disappearing messages live under a More button, and show up on their own when they are in use.',
    'The clock for scheduling only appears once you have typed something. Scheduled messages are under More.',
    'New accounts get a short Get set up checklist that hides itself when done.',
    'The website tells you when a new version is ready, with a Refresh button.',
    'Desktop app: choose whether closing the window keeps Nook in the tray, start in the tray at login, and turn hardware acceleration off if your graphics driver misbehaves.',
  ] },
  { version: 58, date: 'Nov 2026', title: 'More powers, scheduled messages and forums', items: [
    'Roles can have an icon and now come with 19 powers in three groups, like pinning, timeouts, events, webhooks and announcements. Role icons show next to people in the member list.',
    'Schedule a message to send later: tap the clock beside the send button. See, edit or cancel what is waiting.',
    'Polls are fixed: voting, results and ending a poll work reliably, and error messages now show what actually went wrong.',
    'Channels can now be announcement channels (only people with the announcements power can post) or forums, where anyone starts a post and each post is its own conversation.',
  ] },
  { version: 57, date: 'Nov 2026', title: 'Meet the new Nooky', items: [
    'Nook has a new mascot, with lots of moods and a few animated ones on sign-in, empty chats and calls.',
    'The app icon, browser tab icon and desktop icon match.',
  ] },
  { version: 56, date: 'Nov 2026', title: 'Roles, name styles and a faster desktop app', items: [
    'Giving roles is easier: start from a ready-made role, pick people from a member right-click menu, and choose whether a role gets its own heading in the member list.',
    'Avatar frames are gone. Decorations are now always fully visible on profiles, with the status dot tucked clear of them.',
    'Your name has 15 fonts and 6 effects, each previewed in your own name before you choose.',
    'Desktop app 0.2.0: lighter when idle or in the background, quicker to open, and update checks that show their progress and tell you when something new is ready.',
  ] },
  { version: 54, date: 'Nov 2026', title: 'Time zones, cropping and tidier settings', items: [
    'Add your time zone in My profile to show your local time on your profile and in member lists, with how far apart you are. It is off by default.',
    'Profile pictures and banners now open a cropper. Pictures are square (at least 128 x 128) and banners are 680 x 240 (at least 600 x 240), the same as Discord. GIFs are not cropped, so they keep moving.',
    'Settings have fewer tabs: profile and style share one, account and privacy share one, and group settings are grouped into six.',
    'Badges are small rounded squares. Status dots are bigger and always sit on top of decorations.',
  ] },
  { version: 53, date: 'Nov 2026', title: 'Cleaner tokens and webhook URLs', items: [
    'Bot keys and webhook tokens are now much shorter and tidier.',
    'A webhook is now just one URL to paste into another tool, nothing else to set up.',
  ] },
  { version: 52, date: 'Nov 2026', title: 'Webhooks and shortcuts', items: [
    'Group settings has a new Webhooks tab: make an address that other tools can post to, in the channel you pick.',
    'Press ? anywhere (outside a text box) to see the keyboard shortcuts.',
  ] },
  { version: 51, date: 'Nov 2026', title: 'New avatar decorations', items: [
    '32 illustrated decorations to choose from, sorted by collection. The old drawn ones were retired (the crown became Gilded Crown).',
    'Eight of them can move: pick one with the animated option and flip between Still and Animated.',
    'Smoother settings and menus, with even spacing and gentle entrances.',
    'Badges are now one small pill next to your name, in chat and on profiles.',
    'Buttons, tabs and cards got a friendlier, more tactile look.',
  ] },
  { version: 50, date: 'Nov 2026', title: 'Image galleries', items: [
    'Pick or drop up to four images at once to post them as one gallery. Tap any image to open it full size.',
  ] },
  { version: 49, date: 'Nov 2026', title: 'Edit history', items: [
    'Group moderators and message authors can see earlier versions of an edited message from its menu.',
  ] },
  { version: 48, date: 'Nov 2026', title: 'Forward messages', items: [
    'Right-click or long-press a message and choose Forward to send a copy to another channel.',
  ] },
  { version: 47, date: 'Nov 2026', title: 'Disappearing messages', items: [
    'Turn on disappearing messages from the clock in a chat header: 1 hour, 1 day or 1 week.',
  ] },
  { version: 46, date: 'Nov 2026', title: 'Drafts and reminders', items: [
    'What you were typing in a group channel is kept when you switch away and come back.',
    'Right-click or long-press a message and choose Remind me to get a nudge later.',
  ] },
  { version: 45, date: 'Nov 2026', title: 'Mentions inbox', items: [
    'A bell in the sidebar gathers every recent message that mentions you in one place, with an unread count.',
  ] },
  { version: 44, date: 'Nov 2026', title: 'Group insights', items: [
    'Group settings has an Insights tab for founders: activity over time, busiest hours, top channels and people.',
    'Nothing is read to make them. They are counts only.',
  ] },
  { version: 43, date: 'Nov 2026', title: 'Events', items: [
    'Plan events in a group and see who is going. Open them from the calendar icon in the group header.',
    'A reminder bar appears when an event you are going to is about to start.',
  ] },
  { version: 42, date: 'Nov 2026', title: 'Group templates and interests', items: [
    'Start a new group from a template: Friends, Study group, Gaming or Community.',
    'Founders can mark roles as pickable; new members choose their interests in the welcome window.',
  ] },
  { version: 41, date: 'Nov 2026', title: 'Automod', items: [
    'Group settings has an Automod tab: block links, repeated messages, too many mentions and chosen words.',
    'Raid protection pauses joining for ten minutes after a sudden burst of new members.',
  ] },
  { version: 40, date: 'Nov 2026', title: 'Roles', items: [
    'Group founders can make roles with a colour and a set of powers, and give them to members.',
    'A coloured dot shows who has a role in the member list.',
  ] },
  { version: 39, date: 'Nov 2026', title: 'Staff health view', items: [
    'Staff panel has a Health tab: a week of messages, sign-ups and bot commands, what is busiest now, and database size.',
    'Search results line up better on small screens.',
  ] },
  { version: 38, date: 'Nov 2026', title: 'Your data, bot DMs and message apps', items: [
    'Download a copy of your data from Settings > Account.',
    'Bots can message people they share a group with, and show a typing indicator.',
    'Bots can add actions to the Apps menu on any message.',
    'Switch between several accounts from your profile menu.',
    'New avatar decorations, shown on profiles, chat and calls.',
  ] },
]

export const LATEST = CHANGELOG[0].version
