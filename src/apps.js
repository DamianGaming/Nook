/* App Library rules. These mirror the checks in supabase/update_v91.sql (app_problems) so people see
   problems while they type. The database is the one that enforces them. */
export const CATEGORIES = [
  ['games', 'Games'], ['minecraft', 'Minecraft'], ['community', 'Community'], ['utility', 'Utility'],
  ['fun', 'Fun'], ['moderation', 'Moderation'], ['music', 'Music'], ['other', 'Other'],
]
export const categoryLabel = (id) => (CATEGORIES.find((c) => c[0] === id) || [0, 'Other'])[1]
export const MODULE_TYPES = [
  ['board', 'Board', 'layout', 'Cards that move across columns, like tasks or a to-do list'],
  ['suggestions', 'Suggestion box', 'like', 'People post ideas and vote; managers mark them planned, done or declined'],
  ['page', 'Page', 'quote', 'A page of text, like a handbook, rules or server guide'],
  ['code', 'Code app', 'code', 'Write your own with HTML and JavaScript. It runs in a safe frame and can share data with the group'],
]
export const moduleLabel = (t) => (MODULE_TYPES.find((m) => m[0] === t) || [0, 'Part'])[1]
export const LIMITS = { code: [20, 200000], modules: 20, columns: [2, 6], colName: [2, 24], modTitle: [3, 32], page: [20, 4000], name: [3, 32], tagline: [10, 80], description: [80, 2000], commands: 25, cmdName: [2, 24], cmdDesc: [5, 100], reply: 1500 }
export const RESERVED = ['shrug', 'tableflip', 'unflip', 'me', 'spoiler', 'embed', 'poll', 'activity', 'nick', 'giphy', 'tenor', 'msg', 'everyone', 'here', 'help', 'invite', 'kick', 'ban', 'mute', 'admin', 'nook']
export const STATUS = {
  draft: ['Draft', 'Only you can see it. Submit it when it is ready.'],
  pending: ['In review', 'Staff are looking at it. This usually takes a few days.'],
  approved: ['Approved', 'It is in the library and groups can add it.'],
  rejected: ['Needs changes', 'Fix what the note asks for and submit it again.'],
  suspended: ['Suspended', 'It was taken down. Read the note for why.'],
}

export function problems(a) {
  const p = []
  const len = (s) => (s || '').trim().length
  const [n0, n1] = LIMITS.name
  if (len(a.name) < n0 || len(a.name) > n1) p.push(`The name must be ${n0} to ${n1} characters.`)
  if (/(nook|official|staff|admin|support)/i.test(a.name || '')) p.push('The name cannot include Nook, official, staff, admin or support.')
  if (len(a.tagline) < LIMITS.tagline[0] || len(a.tagline) > LIMITS.tagline[1]) p.push(`The tagline must be ${LIMITS.tagline[0]} to ${LIMITS.tagline[1]} characters.`)
  if (len(a.description) < LIMITS.description[0] || len(a.description) > LIMITS.description[1]) p.push(`The description must be ${LIMITS.description[0]} to ${LIMITS.description[1]} characters and explain what the app does.`)
  for (const k of ['website', 'support', 'icon_url', 'banner_url']) if (a[k] && !/^https:\/\/\S{3,255}$/.test(a[k])) p.push(`${{ website: 'The website', support: 'The support link', icon_url: 'The icon link', banner_url: 'The banner link' }[k]} must start with https://`)
  const cmds = a.commands || []
  const mods = a.modules || []
  if (!cmds.length && !mods.length) p.push('Add at least one command or one part.')
  if (cmds.length > LIMITS.commands) p.push(`An app can have up to ${LIMITS.commands} commands.`)
  const seen = new Set()
  cmds.forEach((c, i) => {
    const n = (c.name || '').trim().toLowerCase()
    if (!/^[a-z0-9_-]{2,24}$/.test(n)) p.push(`Command ${i + 1}: the name must be 2 to 24 lowercase letters, numbers, - or _.`)
    else if (RESERVED.includes(n)) p.push(`Command /${n} is used by Nook already.`)
    else if (seen.has(n)) p.push(`Command /${n} appears twice.`)
    seen.add(n)
    const d = (c.description || '').trim().length
    if (d < LIMITS.cmdDesc[0] || d > LIMITS.cmdDesc[1]) p.push(`Command /${n}: the description must be ${LIMITS.cmdDesc[0]} to ${LIMITS.cmdDesc[1]} characters.`)
    const r = (c.reply || '').trim()
    if (!r || r.length > LIMITS.reply) p.push(`Command /${n}: the reply must be 1 to ${LIMITS.reply} characters.`)
    if (/@(everyone|here)/i.test(r)) p.push(`Command /${n}: replies cannot ping everyone.`)
    if (/http:\/\//i.test(r)) p.push(`Command /${n}: links must use https.`)
  })
  if (mods.length > LIMITS.modules) p.push(`An app can have up to ${LIMITS.modules} parts.`)
  mods.forEach((m, i) => {
    const t = (m.title || '').trim()
    if (t.length < LIMITS.modTitle[0] || t.length > LIMITS.modTitle[1]) p.push(`Part ${i + 1}: the title must be ${LIMITS.modTitle[0]} to ${LIMITS.modTitle[1]} characters.`)
    if (m.type === 'board') {
      const cols = (m.columns || []).map((c) => c.trim()).filter(Boolean)
      if (cols.length < LIMITS.columns[0] || cols.length > LIMITS.columns[1]) p.push(`Board "${t}" needs ${LIMITS.columns[0]} to ${LIMITS.columns[1]} columns.`)
      else if (cols.some((c) => c.length < LIMITS.colName[0] || c.length > LIMITS.colName[1])) p.push(`Board "${t}": column names are ${LIMITS.colName[0]} to ${LIMITS.colName[1]} characters.`)
      if (new Set(cols.map((c) => c.toLowerCase())).size !== cols.length) p.push(`Board "${t}" has two columns with the same name.`)
    } else if (m.type === 'code') {
      const c = m.code || ''
      if (c.length < LIMITS.code[0] || c.length > LIMITS.code[1]) p.push(`Code "${t}": it must be ${LIMITS.code[0]} to ${LIMITS.code[1]} characters.`)
      if (/http:\/\//i.test(c)) p.push(`Code "${t}": links must use https.`)
    } else if (m.type === 'page') {
      const c = (m.content || '').trim()
      if (c.length < LIMITS.page[0] || c.length > LIMITS.page[1]) p.push(`Page "${t}": the text must be ${LIMITS.page[0]} to ${LIMITS.page[1]} characters.`)
      if (/http:\/\//i.test(c)) p.push(`Page "${t}": links must use https.`)
      if (/@(everyone|here)/i.test(c)) p.push(`Page "${t}": text cannot ping everyone.`)
    }
  })
  return p
}

/* What a reply looks like once the placeholders are filled in. Same rules as app_run in the database. */
export function renderReply(reply, { user = 'Alex', args = '', group = 'Your group', channel = 'general' } = {}) {
  const a = String(args).trim().slice(0, 300).replace(/@/g, '').replace(/\n/g, ' ')
  return String(reply || '').replaceAll('{user}', user).replaceAll('{args}', a).replaceAll('{group}', group).replaceAll('{channel}', `#${channel}`).slice(0, 2000)
}

/* What a code app may ask to do: [id, short label, what it means for the group]. The server enforces each one. */
export const PERMISSIONS = [
  ['storage', 'Save group data', 'Keep information that everyone in the group can read, such as scores, lists or settings.'],
  ['personal', 'Save personal data', 'Keep private information for each person, which only they can see.'],
  ['records', 'Keep private records', 'Each person sees only their own entries, such as tickets. People who manage the group see all of them.'],
  ['post', 'Post messages', 'Send a message in the open channel, after you confirm it. Your name is shown with it.'],
  ['members', 'See member names', 'Read the display names of people in the group.'],
]
export const permLabel = (id) => (PERMISSIONS.find((p) => p[0] === id) || [id, id])[1]

