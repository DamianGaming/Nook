// Group structure files. Nook's own export looks like { nook: 1, cats: [{ n, c: [names] }], roles: [{ n, c }], w }.
// A Discord server template (the JSON you get from discord.com/api/v9/guilds/templates/CODE) is understood too:
// text, announcement and forum channels (with topics, slowmode and read-only), categories, and roles (colour, grouping and
// permissions matched to Nook's powers) come across. Voice channels, private channels, bots and messages do not.

const hex = (n) => (Number.isInteger(n) && n > 0 && n <= 0xffffff ? `#${n.toString(16).padStart(6, '0')}` : '#99aab5')

// Discord permission bits and the Nook powers they match. Administrator becomes Nook's Administrator.
const BITS = [
  [0, ['invites']], [1, ['members']], [2, ['members']], [4, ['channels']], [5, ['customize', 'bots', 'automod']], [7, ['audit']],
  [13, ['messages', 'pin', 'purge', 'history']], [17, ['announce']], [19, ['insights']], [28, ['roles']], [29, ['webhooks']],
  [30, ['emoji']], [33, ['events']], [34, ['forum']], [40, ['timeout']], [51, ['pin']],
]
export function powersFrom(bits) {
  let n
  try { n = BigInt(String(bits ?? 0)) } catch { return [] }
  if (n & (1n << 3n)) return ['admin']
  const out = new Set()
  for (const [bit, keys] of BITS) if (n & (1n << BigInt(bit))) keys.forEach((k) => out.add(k))
  return [...out]
}

const SEND = 1n << 11n
const VIEW = 1n << 10n
const deny = (c, guildId, bit) => (c.permission_overwrites || []).some((o) => String(o.id) === String(guildId) && o.type === 0 && (() => { try { return (BigInt(String(o.deny ?? 0)) & bit) !== 0n } catch { return false } })())

export function parseSpec(text) {
  let j
  try { j = JSON.parse(text) } catch { throw new Error('That is not valid JSON. Paste the whole file.') }
  if (Array.isArray(j?.cats)) return { cats: j.cats, roles: Array.isArray(j.roles) ? j.roles : [], w: typeof j.w === 'string' ? j.w : '', notes: [] }
  const g = j?.serialized_source_guild || (Array.isArray(j?.channels) ? j : null)
  if (!g) throw new Error('That does not look like a Nook export or a Discord server template.')
  const guildId = g.id ?? 0
  const all = g.channels || []
  const byPos = (a, b) => (a.position ?? 0) - (b.position ?? 0)
  const cats = all.filter((c) => c.type === 4).sort(byPos)
  const KIND = { 0: 'text', 5: 'announcement', 15: 'forum' }
  const chans = all.filter((c) => c.type in KIND).sort(byPos)
  const toCh = (c) => {
    const o = { n: c.name }
    if (c.topic) o.t = String(c.topic).slice(0, 120)
    if (KIND[c.type] !== 'text') o.k = KIND[c.type]
    if (c.rate_limit_per_user > 0) o.s = c.rate_limit_per_user
    if (c.type === 0 && deny(c, guildId, SEND)) o.r = true
    return o
  }
  const out = cats.map((c) => ({ n: c.name, c: chans.filter((t) => String(t.parent_id) === String(c.id)).map(toCh) })).filter((c) => c.c.length)
  const loose = chans.filter((t) => !cats.some((c) => String(c.id) === String(t.parent_id))).map(toCh)
  if (loose.length) out.unshift({ n: 'Channels', c: loose })
  if (!out.length) throw new Error('That template has no text channels to bring over.')
  const roles = (g.roles || []).filter((r) => r.name && r.name !== '@everyone' && Number(r.id) !== 0).sort((a, b) => (b.position ?? 0) - (a.position ?? 0)).map((r) => ({ n: r.name, c: hex(r.color), p: powersFrom(r.permissions), h: !!r.hoist }))
  const notes = []
  const voice = all.filter((c) => c.type === 2 || c.type === 13).length
  if (voice) notes.push(`${voice} voice ${voice === 1 ? 'channel was' : 'channels were'} left out. In Nook, calls start from any chat.`)
  const hidden = chans.filter((c) => deny(c, guildId, VIEW)).length
  if (hidden) notes.push(`${hidden} private ${hidden === 1 ? 'channel comes' : 'channels come'} in as ${hidden === 1 ? 'a normal channel' : 'normal channels'}. Nook shows every channel to every member.`)
  const more = Math.max(0, out.reduce((a, c) => a + c.c.length, 0) - 60) + Math.max(0, roles.length - 250)
  if (more) notes.push('Nook takes up to 60 channels and 250 roles, so the rest are left out.')
  return { cats: out, roles, w: typeof g.description === 'string' ? g.description.slice(0, 600) : '', notes }
}

export function exportSpec({ categories, channels, roles, welcome }) {
  const one = (ch) => {
    const o = { n: ch.name }
    if (ch.topic) o.t = ch.topic
    if (ch.kind && ch.kind !== 'text') o.k = ch.kind
    if (ch.slowmode > 0) o.s = ch.slowmode
    if (ch.read_only) o.r = true
    return o
  }
  const cats = [...categories].sort((a, b) => a.position - b.position).map((c) => ({ n: c.name, c: channels.filter((ch) => ch.category_id === c.id && !ch.parent_id).sort((a, b) => a.position - b.position).map(one) })).filter((c) => c.c.length)
  return { nook: 1, cats, roles: (roles || []).map((r) => ({ n: r.name, c: r.color, p: r.pickable ? [] : (r.perms || []), h: !!r.hoist })), w: welcome || '' }
}

export function specSummary(s) {
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`
  return `${n(s.cats.length, 'category', 'categories')}, ${n(s.cats.reduce((a, c) => a + c.c.length, 0), 'channel', 'channels')}, ${n(s.roles.length, 'role', 'roles')}`
}

// discord.new/CODE, discord.com/template/CODE, discord.gg/template/CODE, or just the code.
export function templateCode(input) {
  const t = String(input || '').trim()
  const m = t.match(/(?:discord\.new|discord(?:app)?\.com\/(?:api\/(?:v\d+\/)?guilds\/)?templates?|discord\.gg\/template)\/([A-Za-z0-9_-]{6,40})/i) || t.match(/^([A-Za-z0-9_-]{6,40})$/)
  return m ? m[1] : null
}
