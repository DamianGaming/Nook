// Every power a role or a person can have, grouped for the editors. The server accepts exactly these keys (update_v57.sql).
export const PERM_GROUPS = [
  { id: 'group', title: 'Group', items: [
    ['channels', 'Manage channels', 'Create, edit, delete and rearrange channels and categories'],
    ['customize', 'Customise the group', 'Change its name, icon, banner, description and colour'],
    ['emoji', 'Manage emoji', 'Add and remove the group\'s custom emoji and stickers'],
    ['invites', 'Create invites', 'Make a new invite code'],
    ['events', 'Manage events', 'Create and cancel group events'],
    ['webhooks', 'Manage webhooks', 'Make and remove webhook addresses'],
    ['bots', 'Add bots', 'Bring bots into the group'],
  ] },
  { id: 'messages', title: 'Messages', items: [
    ['messages', 'Manage messages', 'Delete anyone\'s messages, post in read-only channels, skip slowmode'],
    ['pin', 'Pin messages', 'Pin and unpin messages'],
    ['purge', 'Bulk delete', 'Delete someone\'s recent messages in one go'],
    ['history', 'See edit history', 'View earlier versions of edited messages'],
    ['announce', 'Post announcements', 'Write in announcement channels'],
    ['forum', 'Manage forum posts', 'Pin, lock and delete posts in forum channels'],
    ['music', 'Manage music', 'Clear and edit the music queue'],
  ] },
  { id: 'people', title: 'People', items: [
    ['members', 'Remove members', 'Remove people from the group'],
    ['timeout', 'Time out members', 'Stop someone from posting for a while'],
    ['audit', 'See the audit log', 'Read the log of what moderators did'],
    ['insights', 'See group insights', 'Read activity numbers for the group'],
    ['automod', 'Manage auto-moderation', 'Set up blocked words, links and spam rules'],
  ] },
  { id: 'admin', title: 'Administration', items: [
    ['roles', 'Manage roles', 'Make and edit roles and give them to anyone. They can hand out any power except Administrator'],
    ['admin', 'Administrator', 'DANGEROUS: every power in the group, and the right to give Administrator to others. Only give this to people you fully trust'],
  ] },
]
export const DANGER_PERMS = new Set(['admin'])
export const PERMS = PERM_GROUPS.flatMap((g) => g.items)
export const PERM_KEYS = PERMS.map((p) => p[0])
export const OLD_PERM_KEYS = ['channels', 'messages', 'emoji', 'invites', 'members', 'customize']

// Icons a role can wear (all from Icon.jsx; the server checks the same list).
export const ROLE_ICONS = ['shield', 'crown', 'star', 'heart', 'sparkle', 'rocket', 'gamepad', 'music', 'headphones', 'mic', 'bot', 'code', 'megaphone', 'flag', 'bell', 'leaf', 'moon', 'key', 'lock', 'globe', 'calendar', 'pin', 'hand', 'like', 'users', 'smile', 'settings']
