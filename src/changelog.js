// Newest first. The popup shows once per version; add an entry here whenever you ship something people should notice.
export const CHANGELOG = [
  { version: 101, date: 'Dec 2026', title: 'Private storage for apps', items: [
    'Code apps can keep private records, such as tickets: you see your own, and group managers see all.',
    'Apps can have settings that only group managers can change.',
    'An app that keeps private things where everyone can read them can no longer be submitted.',
    'The app editor watches test runs, shows how to fix what it finds and keeps unsaved work.',
    'An app that several people report is paused until staff have looked.',
  ] },
  { version: 100, date: 'Dec 2026', title: 'Longer messages and smarter app checks', items: [
    'Messages can be up to 4,000 characters and embeds up to 32,000. Very long ones start folded.',
    'Apps are checked automatically before staff review them, and the app editor shows you what was found.',
  ] },
  { version: 99, date: 'Dec 2026', title: 'Better embeds, tidier menus', items: [
    'Dropdowns in embeds work properly now, without jumping up the chat.',
    'Embed buttons and dropdowns can open extra cards, or post one in the chat after you have seen it.',
    'Embeds can now be up to 8,000 characters, with more cards, buttons and options.',
    'Code apps can use forms, and fewer things make them stop working.',
    'The corner menu shows just you and your badges. Everything else is under Settings.',
    'The staff panel is cleaner, especially on phones.',
  ] },
  { version: 98, date: 'Dec 2026', title: 'Apps on the main screen', items: [
    'Apps now open where your chat is, with much more room. You can drag them into any category, or use right-click and Move to.',
    'Apps say what they are allowed to do before you add them, and you can report one that misbehaves.',
    'Code apps can do more: private data for each person, member names, notices and questions, if they are given permission.',
    'If a group is frozen or you are in a time-out, you now see that it has happened and why.',
    'Long names and code wrap instead of scrolling sideways. Music and watch together work again, and embeds read properly in notifications.',
  ] },
  { version: 97, date: 'Dec 2026', title: 'Build your own apps', items: [
    'You can now write apps in HTML and JavaScript. They run in a safe frame inside Nook and can share data with everyone in a group.',
    'The editor has a Test it button, so you can try your app before you submit it. There is a starting example too.',
    'No more limit of 3 parts: an app can have up to 20 parts and 25 commands.',
    'Code apps can post to the channel you have open. The message shows your name so it is always clear who triggered it.',
  ] },
  { version: 96, date: 'Dec 2026', title: 'Apps can do more', items: [
    'Apps are no longer just commands. They can bring boards for tasks, suggestion boxes where people vote, and pages like a handbook.',
    'Parts an app adds show up under Apps in the group sidebar. Open one to use it.',
    'Building an app: add any mix of commands and parts, and the checklist tells you what is missing before you submit.',
    'Staff see every part of an app, including the page text and board columns, when they review it.',
  ] },
  { version: 95, date: 'Dec 2026', title: 'The App Library', items: [
    'Apps are here. They add commands to a group, from server info and rules to quick answers. Open the App Library from your profile menu.',
    'Anyone can build an app. Staff review each one before it can be used, and you can follow its status in My apps.',
    'Group founders and people who can customise a group add apps in group settings. Type / in a channel to see their commands.',
    'Cleaner styles behind the scenes, so Nook loads a little lighter.',
  ] },
  { version: 94, date: 'Dec 2026', title: 'Faster and steadier', items: [
    'Nook starts connecting to the database before the app has finished loading.',
    'Profile decorations and mascot pictures are saved on your device, so they appear instantly after the first visit.',
    'If a message fails because you are offline, you now get a clear explanation and your text stays in the box.',
  ] },
  { version: 93, date: 'Dec 2026', title: 'A cleaner, calmer Nook', items: [
    'The whole look has been redone: softer graphite surfaces, thin hairline borders and one consistent set of rounded corners.',
    'Buttons, inputs, menus and dialogs are flatter and sharper, with a soft ring when you focus a field.',
    'The server list, channel list and message composer are cleaner and roomier.',
    'Motion is quicker and smoother, with no bouncing. Scrollbars stay out of sight until you point at them.',
  ] },
  { version: 92, date: 'Dec 2026', title: 'Bots retired, quieter look', items: [
    'Bots and the developer portal are gone for now. Something new is in the works.',
    'Webhooks still work, from a group\'s settings under Tools and insights.',
    'The search box in the chat header is now a field, like on Discord and Root.',
    'New in Settings > Appearance: message spacing (comfortable or compact) and text size.',
  ] },
  { version: 91, date: 'Dec 2026', title: 'Bot banners and more staff tools', items: [
    'Bots can have a banner as well as a picture, cropped like your own.',
    'The developer portal has a cleaner layout with a header for each bot.',
    'Staff get activity charts, can set usernames, close reports in one go and suspend several people at once during a raid.',
  ] },
  { version: 90, date: 'Dec 2026', title: 'Group tags and a tidier profile', items: [
    'Group badges show as small tags next to names, like server tags, and as neat rows on the profile card.',
    'Links on profiles show the site and your handle.',
    'The activity card shows the song and artist while you listen, with a live timer.',
    'The profile menu is grouped into Presence and Account, with the rest under More.',
  ] },
  { version: 89, date: 'Dec 2026', title: 'Safer, with better staff tools', items: [
    'The notice banner shows up correctly again.',
    'The Nook button in the side bar is the right size again.',
    'Staff can search group messages, review recent posts and see who is restricted.',
  ] },
  { version: 88, date: 'Dec 2026', title: 'Layout fixes', items: [
    'The Nook button no longer makes the side bar scroll sideways.',
    'Channel settings tabs line up properly, and adding a role is clearer.',
    'If something fails to load, the rest of Nook keeps working.',
  ] },
  { version: 87, date: 'Dec 2026', title: 'A better home, clearer permissions', items: [
    'The home screen shows where you left off, friends who are online and what is new.',
    'Channel permissions work like Discord: Everyone, or only the roles you add.',
    'Terms, Privacy and the other pages sit inside Nook, with a sidebar and a contents list.',
    'Group badges show as neat pictures on your card, with the group named on hover.',
    'Forum post options (pin, lock, delete) are back, and staff announcements can end by themselves.',
  ] },
  { version: 86, date: 'Dec 2026', title: 'Drag chats, group badge pictures', items: [
    'Drag a chat onto a category to file it, or onto the plain list to take it out. Drag a category header to reorder categories.',
    'Group badges have their own section on your card, can use a picture, and are equipped right on the card in profile settings.',
    'Profile cards in a group now list the roles that person has.',
    'The Channel and Category buttons stay pinned in long channel lists.',
  ] },
  { version: 85, date: 'Dec 2026', title: 'DM categories, group badges', items: [
    'Sort your chats into your own categories. Right-click a chat to move it, right-click a category to rename, reorder or delete it.',
    'Groups can offer a badge. Turn it on in group settings, then wear up to three on your profile. Hover one to see which group it is from.',
    'Reorder your profile badges by dragging them, and hover one to hide it. No clicking needed.',
    'The profile banner now spans the whole card everywhere, and the channel type picker and admin Settings page are tidier.',
    'More right-click actions on groups, channels and categories.',
  ] },
  { version: 84, date: 'Dec 2026', title: 'Role order, closing chats', items: [
    'Roles now have an order, highest first, like Discord. Move them up and down in group settings. A person takes their colour and member-list section from their highest role, and people can only change, give or remove roles below their own.',
    'Moderation follows the order too: you cannot remove, ban or time out someone ranked as high as you or higher.',
    'Close a chat you are done with from the small x on its row. It comes back when either of you writes again.',
    'The official Nook account never shows a status, and chats with Nook and bots no longer show encryption notices.',
    'The Channel and Category buttons stay in view at the bottom of the channel list, and right-clicking empty space there offers both.',
  ] },
  { version: 83, date: 'Nov 2026', title: 'Cleaner profiles, safer GIFs', items: [
    'Decorated avatars show your status as a ring around the picture, so the decoration stays clear.',
    'Update notes from Nook arrive as tidy cards, automatically.',
    'GIF search is limited to PG ratings and unsuitable GIFs cannot be posted. Links to adult sites are blocked in group chats.',
    'Roles use pictures you upload instead of built-in icons, and the soundboard only plays clips your group adds.',
    'Right-click a group in the sidebar to mark it as read.',
  ] },
  { version: 82, date: 'Nov 2026', title: 'Private channels and live suggestions', items: [
    'Channel settings can limit who sees a channel and who can post in it, by role. Hidden channels disappear from the list and from search for everyone else.',
    'Bots can suggest answers while you type a command option, and can change who sees or posts in a channel.',
  ] },
  { version: 81, date: 'Nov 2026', title: 'Bots in forums, bigger choice lists', items: [
    'Bots can start, pin and lock forum posts.',
    'Command options can offer up to 100 choices. Long lists turn into a search box.',
  ] },
  { version: 80, date: 'Nov 2026', title: 'Bans and more bot powers', items: [
    'Groups can now ban people. Banned people cannot rejoin by any route until unbanned. Remove and Ban are in the member menu, and banned people are listed in group settings.',
    'Bots can ban, unban, list bans, set slowmode and read-only on channels, and see who reacted to a message.',
  ] },
  { version: 79, date: 'Nov 2026', title: 'Message bots, smarter commands', items: [
    'Bots can now take direct messages, so things like modmail and support chats work. The bot\'s profile gets a Message button and says clearly that those chats are not end-to-end encrypted.',
    'Slash commands let you pick a person, channel or role from a list instead of typing it.',
    'Bots can list roles and give or take them in groups that allow it.',
    'The official Nook account now uses the Nook icon.',
    'Bots can make and delete roles, set nicknames and look up details about a member.',
    'Official Nook messages are clearly labelled: sent by Nook itself, so protected in transit and storage but not end-to-end encrypted.',
  ] },
  { version: 78, date: 'Nov 2026', title: 'Lots of roles', items: [
    'Groups can have up to 250 roles instead of 20, with a search box to find them.',
    'Badge options on your profile card stay on screen.',
  ] },
  { version: 77, date: 'Nov 2026', title: 'Better Discord imports', items: [
    'Importing a Discord template now brings over topics, slowmode, channel types, read-only channels and role permissions matched to Nook powers.',
    'Group banners keep the name and buttons comfortably away from the bottom edge.',
  ] },
  { version: 76, date: 'Nov 2026', title: 'Edit things where they live', items: [
    'Your status dot on your picture is now the status picker, and your status message is typed straight into the speech bubble.',
    'Badges can be reordered or hidden right where they show on your card.',
    'Avatar decorations open from a sparkle button on your picture.',
    'Name style, quick looks and card colours open from buttons on the card itself. The Style tab is gone.',
    'Update notes now arrive as a message from Nook instead of a pop-up.',
  ] },
  { version: 75, date: 'Nov 2026', title: 'A cleaner profile editor', items: [
    'Profile settings is now just your card. Everything you can change, badges included, sits on it, with no chat preview underneath.',
    'Cropping a banner now happens inside the banner itself, with simpler tools and no preview.',
    'Importing a Discord server layout only needs the template link.',
    'New official Nook account: it sends you a welcome note, tells you about suspensions and report outcomes, and staff can send a message as Nook.',
    'Announcements look cleaner, come in Info, News and Warning styles, and can also be sent to everyone as a message from Nook.',
    'Fixed a crash when loading group members.',
  ] },
  { version: 74, date: 'Nov 2026', title: 'Nicknames and importing', items: [
    'Pick a nickname that only shows in one group. Right-click yourself in the member list.',
    'Start a new group from a saved layout, or from a Discord server template, with Create group then Import.',
  ] },
  { version: 73, date: 'Nov 2026', title: 'Edit your whole profile on the card', items: [
    'Change your name, username, pronouns, status, about me, links and colour right on your profile card.',
    'A better crop window: scroll or pinch to zoom, rotate, and see how it will look at real sizes.',
  ] },
  { version: 72, date: 'Nov 2026', title: 'Your badges, your order', items: [
    'Put your badges in the order you like and hide any you would rather not show. Find it in Settings under Profile.',
    'Badges and the call ping indicator no longer sit inside a pill, so they look lighter.',
  ] },
  { version: 71, date: 'Nov 2026', title: 'Edit pictures on your card', items: [
    'Change your picture and banner right on your profile card. Hover it, or tap on a phone.',
    'Crop and zoom windows for your picture, banner, and now your group picture and banner too.',
    'Animated GIF and WebP pictures and banners are supported and keep moving.',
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
