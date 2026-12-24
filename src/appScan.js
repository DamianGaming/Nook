/* Automatic checks for App Library submissions. It reads the code properly (parsed, not just searched) and the
   words people will see, and says what a reviewer should look at. It helps a person decide; it never approves. */
export const LEVELS = { critical: 'Serious', high: 'High', warn: 'Check', info: 'Note' }
const WEIGHT = { critical: 60, high: 25, warn: 8, info: 1 }
const ORDER = { critical: 0, high: 1, warn: 2, info: 3 }
const NOOK_API = new Set(['ready', 'storage', 'my', 'members', 'records', 'settings', 'post', 'toast', 'confirm', 'on', 'user', 'group', 'isManager', 'channel', 'permissions'])
const SHORTENERS = /^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy|rebrand\.ly|ow\.ly|shorturl\.at)$/
const LOGGERS = /(grabify|iplogger|2no\.co|yip\.su|iplis\.ru|blasze|webhook\.site|requestbin|ngrok|burpcollaborator|oastify|interact\.sh)/i
const BAIT = [
  [/\b(verify|confirm|secure|unlock|recover|restore)\s+(your\s+)?(nook\s+)?account\b/i, 'critical', 'Asks people to verify or recover an account'],
  [/\b(enter|type|paste|send|share)\s+(us\s+)?(your\s+)?(password|passcode|recovery (code|key)|2fa|two.?factor code|login code|token|seed phrase)\b/i, 'critical', 'Asks for a password, code or key'],
  [/\bfree\s+(nitro|robux|v-?bucks|gift ?cards?|money|crypto)\b|\bclaim your (free )?(prize|reward|gift)\b/i, 'high', 'Uses common scam bait'],
  [/\b(card number|cvv|sort code|bank details|national insurance|social security number)\b/i, 'high', 'Mentions bank or identity details'],
  [/\b(official nook|nook staff|nook support|nook team|from nook)\b/i, 'high', 'Claims to be Nook or its staff'],
]

// Words that mean "this belongs to one person" or "only managers should touch this".
const PRIVATE = new Set(['ticket', 'tickets', 'appeal', 'appeals', 'application', 'applications', 'applicant', 'applicants', 'complaint', 'complaints', 'private', 'secret', 'secrets', 'email', 'emails', 'phone', 'password', 'passwords', 'birthday', 'dob'])
const MANAGED = new Set(['settings', 'config', 'admin', 'admins', 'rules', 'announcement', 'announcements', 'staff', 'roles', 'permissions', 'mods', 'moderators'])
const words = (text) => String(text).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean)
// The fixed start of a key, so 'ticket:' + id is still recognised.
const keyStart = (n, val) => {
  const whole = val(n)
  if (typeof whole === 'string') return whole
  if (n?.type === 'BinaryExpression') return keyStart(n.left, val)
  if (n?.type === 'TemplateLiteral') return n.quasis[0]?.value.cooked || ''
  return ''
}

// Used by the test run too, which sees the real key and value however the code built them.
export function looksPrivate(key, value) {
  if (words(key).some((w) => PRIVATE.has(w))) return true
  const seen = (v, depth) => v && typeof v === 'object' && depth < 4 && Object.entries(v).some(([k, x]) => words(k).some((w) => PRIVATE.has(w) && !/^(ticket|application|appeal|complaint)/.test(w)) || seen(x, depth + 1))
  return Boolean(seen(value, 0))
}

// What to do about each kind of finding.
const TIPS = [
  [/private information where the whole group/i, 'Use nook.records.add(kind, data) and nook.records.list(kind) instead of nook.storage.'],
  [/check that can be skipped|hides other people/i, 'Use nook.settings for manager-only values and nook.records for anything personal.'],
  [/password box/i, 'Remove the box. Nook already knows who is using the app (nook.user).'],
  [/redirect|connections to other sites|links point|outside script/i, 'Delete the tag. It cannot work inside the frame.'],
  [/moves the frame|outside address|use the network|send data/i, 'Remove it. Apps cannot reach other sites.'],
  [/nested frame/i, 'Build the screen with ordinary elements such as div.'],
  [/runs text as code/i, 'Call functions directly, and use JSON.parse for data.'],
  [/without anyone pressing/i, 'Only call nook.post from a button click.'],
  [/never ends/i, 'Add a way out of the loop, or use setInterval.'],
  [/will not run/i, 'Fix the mistake on this line.'],
  [/obfuscated|huge lines|heavily escaped|name of what it uses|worked out while running/i, 'Submit plain, readable code.'],
  [/asks for a password|verify or recover/i, 'Remove that wording. Apps never ask for passwords or codes.'],
  [/without asking|never does/i, 'Change the ticked permissions to match the code.'],
]
export const tipFor = (title) => (TIPS.find(([re]) => re.test(title)) || [0, ''])[1]

// Tags that can never work in the frame, so removing them changes nothing the app can actually do.
const DEAD_TAGS = /[ \t]*(<link\b[^>]*rel\s*=\s*["']?(?:preconnect|dns-prefetch|prefetch|prerender)[^>]*>|<meta\b[^>]*http-equiv[^>]*>|<base\b[^>]*>|<script\b[^>]*\ssrc\s*=[^>]*>\s*<\/script\s*>)[ \t]*\n?/gi
export const removeDeadTags = (code) => String(code).replace(DEAD_TAGS, '')

const lineAt = (text, i) => text.slice(0, i).split('\n').length
const clipLine = (s) => { const t = String(s || '').trim().replace(/\s+/g, ' '); return t.length > 110 ? `${t.slice(0, 110)}…` : t }
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase() } catch { return '' } }

// The value of an expression if it can be worked out without running it, so names hidden as 'loc' + 'ation' are seen.
function known(node, consts, depth = 0) {
  if (!node || depth > 12) return undefined
  const k = (n) => known(n, consts, depth + 1)
  if (node.type === 'Literal') return node.value
  if (node.type === 'Identifier') return consts.get(node.name)
  if (node.type === 'TemplateLiteral') {
    let out = ''
    for (let i = 0; i < node.quasis.length; i++) {
      out += node.quasis[i].value.cooked ?? ''
      if (node.expressions[i]) { const v = k(node.expressions[i]); if (v === undefined) return undefined; out += v }
    }
    return out
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') { const a = k(node.left), b = k(node.right); return a === undefined || b === undefined ? undefined : a + b }
  if (node.type === 'ArrayExpression') { const a = node.elements.map(k); return a.includes(undefined) ? undefined : a }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'atob') {
    const v = k(node.arguments[0]); try { return typeof v === 'string' ? atob(v) : undefined } catch { return undefined }
  }
  if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
    const obj = node.callee.object, p = node.callee.property?.name
    if (p === 'fromCharCode') { const a = node.arguments.map(k); return a.every((n) => typeof n === 'number') ? String.fromCharCode(...a) : undefined }
    const v = k(obj)
    if (p === 'join' && Array.isArray(v)) return v.join(k(node.arguments[0]) ?? ',')
    if (p === 'reverse' && Array.isArray(v)) return [...v].reverse()
    if (p === 'split' && typeof v === 'string') { const s = k(node.arguments[0]); return typeof s === 'string' ? v.split(s) : undefined }
  }
  return undefined
}

function scripts(code) {
  const out = []
  for (const m of code.matchAll(/<script\b[^>]*>([\s\S]*?)(<\/script\s*>|$)/gi)) out.push({ js: m[1], line: lineAt(code, m.index + m[0].indexOf('>') + 1) })
  const markup = code.replace(/<script\b[\s\S]*?(<\/script\s*>|$)/gi, (s) => s.replace(/[^\n]/g, ' '))
  for (const m of markup.matchAll(/<[a-z][^>]*?\son[a-z]+\s*=\s*("([^"]*)"|'([^']*)')/gi)) out.push({ js: m[2] ?? m[3] ?? '', line: lineAt(code, m.index), handler: true })
  return out
}

function scanCode(code, add, used, acorn, walk) {
  const facts = {}
  const flag = (level, title, detail, line) => add(level, title, detail, line, line ? clipLine(code.split('\n')[line - 1]) : '')
  const at = (re) => { const i = code.search(re); return i < 0 ? 0 : lineAt(code, i) }
  const has = (re, level, title, detail) => { const n = at(re); if (n) flag(level, title, detail, n) }

  // Markup
  has(/type\s*=\s*["']?password/i, 'critical', 'Has a password box', 'Apps must never ask for passwords.')
  has(/type\s*=\s*["']?(email|tel)\b/i, 'warn', 'Asks for an email address or phone number', 'Check why the app needs contact details.')
  has(/<\s*(iframe|frame|object|embed)\b/i, 'critical', 'Creates a nested frame', 'Nested frames get around the safety limits.')
  has(/<\s*meta\b[^>]*http-equiv/i, 'critical', 'Uses a page redirect or policy tag', 'This can move the frame to another site.')
  has(/<\s*link\b[^>]*rel\s*=\s*["']?(preconnect|dns-prefetch|prefetch|prerender)/i, 'critical', 'Opens connections to other sites', 'This can leak information without a visible request.')
  has(/<\s*script\b[^>]*\ssrc\s*=/i, 'warn', 'Loads an outside script', 'Outside scripts are blocked, so this part will not work.')
  has(/<\s*base\b/i, 'high', 'Changes where links point', 'A base tag has no use in an app.')

  // Hiding
  if ((code.match(/\\x[0-9a-f]{2}|\\u[0-9a-f]{4}/gi) || []).length > 40) flag('high', 'Text is heavily escaped', 'Readable code does not need this; it may be hiding what it does.', at(/\\x[0-9a-f]{2}|\\u[0-9a-f]{4}/i))
  has(/[A-Za-z0-9+/]{600,}/, 'warn', 'Has a very long encoded block', 'Check it is only a picture or sound.')
  has(/\b_0x[0-9a-f]{3,}/i, 'high', 'Code is obfuscated', 'Ask the owner for readable code.')
  if (code.split('\n').some((l) => l.length > 2500 && !/data:(image|audio|font)/.test(l))) flag('high', 'Code is squeezed into huge lines', 'It cannot be reviewed properly. Ask for readable code.', 0)
  has(/coinhive|cryptonight|coin-?hive|stratum\+tcp|hashrate|webminer/i, 'critical', 'Looks like crypto mining', 'Mining is not allowed.')

  for (const s of scripts(code)) {
    let tree
    try { tree = acorn.parse(s.js, { ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: !!s.handler }) } catch (e) {
      flag('high', 'The code has a mistake and will not run', e.message.replace(/\s*\(\d+:\d+\)$/, ''), s.line + (e.loc?.line || 1) - 1)
      continue
    }
    const line = (n) => s.line + n.loc.start.line - 1
    const consts = new Map()
    walk.full(tree, (n) => { if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init) { const v = known(n.init, consts); if (v !== undefined) consts.set(n.id.name, v) } })
    const val = (n) => known(n, consts)
    // Object values by name, and short names for parts of the toolkit (const db = nook.storage).
    const objects = new Map()
    const aliases = new Map()
    walk.full(tree, (n) => {
      if (n.type !== 'VariableDeclarator' || !n.init) return
      if (n.id.type === 'Identifier' && n.init.type === 'ObjectExpression') objects.set(n.id.name, n.init)
      let at = n.init; const parts = []
      while (at?.type === 'MemberExpression' && !at.computed) { parts.unshift(at.property.name); at = at.object }
      if (at?.type === 'Identifier') parts.unshift(at.name)
      if (parts[0] === 'window') parts.shift()
      if (parts[0] !== 'nook') return
      if (n.id.type === 'Identifier') aliases.set(n.id.name, parts)
      if (n.id.type === 'ObjectPattern') for (const p of n.id.properties) if (p.value?.type === 'Identifier') aliases.set(p.value.name, [...parts, p.key.name])
    })
    const fieldNames = (n) => {
      const o = n?.type === 'Identifier' ? objects.get(n.name) : n
      return o?.type === 'ObjectExpression' ? o.properties.map((p) => p.key?.name ?? p.key?.value ?? '') : []
    }
    const prop = (m) => (!m.computed ? m.property.name : val(m.property))
    // "window.nook.storage.get" -> ['nook','storage','get']
    const path = (n) => {
      const parts = []
      while (n?.type === 'MemberExpression') { parts.unshift(prop(n) ?? '?'); n = n.object }
      parts.unshift(n?.type === 'Identifier' ? n.name : n?.type === 'ThisExpression' ? 'this' : '?')
      while (['window', 'self', 'globalThis', 'this'].includes(parts[0]) && parts.length > 1) parts.shift()
      return aliases.has(parts[0]) ? [...aliases.get(parts[0]), ...parts.slice(1)] : parts
    }
    const outside = (n, v) => { if (typeof v === 'string' && /^(https?:|\/\/|wss?:)/i.test(v.trim())) flag('high', 'Points at an outside address', v.slice(0, 90), line(n)) }

    walk.fullAncestor(tree, (n, _state, ancestors) => {
      const up = ancestors.slice(0, -1)
      if (n.type === 'MemberExpression') {
        const p = path(n)
        if (n.computed && val(n.property) === undefined && ['window', 'document', 'self', 'globalThis', 'parent', 'top', 'navigator'].includes(n.object.name)) flag('high', 'Reaches browser features by a name worked out while running', 'This hides what is being used.', line(n))
        if (n.computed && n.property.type !== 'Literal' && typeof val(n.property) === 'string' && /^(location|eval|fetch|cookie|Function|parent|top|submit|href)$/.test(val(n.property))) flag('critical', 'Hides the name of what it uses', `Builds "${val(n.property)}" from pieces.`, line(n))
        if ((p[0] === 'parent' || p[0] === 'top') && p.length > 1) flag('high', 'Talks to Nook directly instead of using the toolkit', p.join('.'), line(n))
        if (p.join('.') === 'document.cookie') flag('warn', 'Reads or writes cookies', 'There are none in the frame.', line(n))
        if (p[0] === 'navigator' && ['clipboard', 'geolocation', 'mediaDevices', 'serviceWorker', 'credentials'].includes(p[1])) flag('warn', `Tries to use ${p[1]}`, 'Blocked in the frame. Ask why it is there.', line(n))
        if (p[0] === 'nook' && p[1] && !NOOK_API.has(p[1])) flag('info', `Calls nook.${p[1]}, which does not exist`, 'That part of the app will not work.', line(n))
        if (p[0] === 'nook') {
          if (p[1] === 'storage' || p[1] === 'settings') used.add('storage')
          if (p[1] === 'records') used.add('records')
          if (p[1] === 'isManager') facts.manager = line(n)
          if (p[1] === 'my') used.add('personal')
          if (p[1] === 'members') used.add('members')
          if (p[1] === 'post') used.add('post')
        }
      }
      if (n.type === 'CallExpression' || n.type === 'NewExpression') {
        const p = path(n.callee); const name = p[p.length - 1]; const first = n.arguments[0]
        if (p.length === 1 && (name === 'eval' || name === 'Function')) flag('high', 'Runs text as code', 'Blocked by Nook, and often used to hide things.', line(n))
        if (/^set(Timeout|Interval)$/.test(name) && first && typeof val(first) === 'string') flag('high', 'Runs text as code on a timer', 'Blocked by Nook.', line(n))
        if (['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts'].includes(name) && p.length === 1) { flag('high', 'Tries to use the network', `${name} is blocked, so ask what it was meant to send.`, line(n)); used.add('net') }
        if (name === 'sendBeacon') { flag('high', 'Tries to send data away', 'sendBeacon is blocked.', line(n)); used.add('net') }
        if (/^(RTCPeerConnection|webkitRTCPeerConnection|WebTransport)$/.test(name)) flag('critical', 'Uses peer connections', 'Apps have no reason to, and it can leak data.', line(n))
        if (p[0] === 'location' && (name === 'assign' || name === 'replace')) { flag('critical', 'Moves the frame to another page', 'This can carry data to another site.', line(n)); used.add('net') }
        if (p.join('.') === 'open' && p.length === 1 && first) flag('warn', 'Tries to open a window', 'Blocked in the frame.', line(n))
        if (/^document\.(write|writeln|open)$/.test(p.join('.'))) flag('critical', 'Rewrites the whole page', 'This removes the safety helpers Nook adds.', line(n))
        if (name === 'attachShadow') flag('warn', 'Uses a hidden part of the page', 'Forms inside it skip Nook\'s guard. Check what it contains.', line(n))
        if (name === 'submit' && p.length > 1 && !n.arguments.length) flag('high', 'Sends a form from code', 'Forms have nowhere to go, so this can only be used to open connections.', line(n))
        if (name === 'createElement') {
          const tag = String(val(first) ?? '').toLowerCase()
          if (first && val(first) === undefined) flag('info', 'Creates elements chosen while running', 'Check what can be created.', line(n))
          if (/^(iframe|frame|object|embed)$/.test(tag)) flag('critical', 'Creates a nested frame', 'Nested frames get around the safety limits.', line(n))
          if (/^(meta|link|base|script)$/.test(tag)) flag('high', `Creates a ${tag} tag from code`, 'Can be used to reach other sites.', line(n))
        }
        if (name === 'setAttribute') { const a = String(val(first) ?? '').toLowerCase(); if (/^(href|src|action|formaction)$/.test(a)) outside(n, val(n.arguments[1])) }
        if (p[0] === 'nook' && p[1] === 'storage' && (name === 'set' || name === 'delete')) {
          const key = words(keyStart(first, val) || '')
          const fields = fieldNames(n.arguments[1]).flatMap(words)
          facts.writes ||= line(n)
          if (name === 'set' && (key.some((w) => PRIVATE.has(w)) || fields.some((w) => PRIVATE.has(w) && !/^(ticket|application|appeal|complaint)/.test(w)))) flag('critical', 'Keeps private information where the whole group can read it', 'nook.storage is shared. Use nook.records, which the database keeps private.', line(n))
          if (key.some((w) => MANAGED.has(w))) facts.managed ||= line(n)
        }
        if (name === 'filter' && first && /Function/.test(first.type)) {
          const body = s.js.slice(first.start, first.end)
          if (/nook\s*\.\s*user\s*\.\s*id/.test(body)) facts.filters ||= line(n)
        }
        if (p[0] === 'nook' && name === 'post') {
          const auto = up.some((a) => a.type === 'CallExpression' && /^(setInterval|setTimeout|ready|on|requestAnimationFrame)$/.test(path(a.callee).at(-1))) || !up.some((a) => /Function/.test(a.type))
          if (auto) flag('high', 'Posts without anyone pressing a button', 'People still confirm each post, but this can nag them.', line(n))
        }
      }
      if (n.type === 'ImportExpression') flag('high', 'Loads code while running', 'Blocked by Nook.', line(n))
      if (n.type === 'AssignmentExpression') {
        const p = n.left.type === 'MemberExpression' ? path(n.left) : [n.left.name]
        const name = p[p.length - 1]
        if (p[0] === 'location' || (p[0] === 'document' && p[1] === 'location')) {
          flag('critical', val(n.right) === undefined ? 'Moves the frame to an address built while running' : 'Moves the frame to another page', 'This can carry data to another site.', line(n)); used.add('net')
        } else if (p.length > 1 && /^(href|src|action|formAction)$/.test(name)) outside(n, val(n.right))
        if (p.length > 1 && /^(innerHTML|outerHTML)$/.test(name) && val(n.right) === undefined) flag('info', 'Builds page content from changing data', 'Make sure text people type cannot inject code.', line(n))
      }
      const loop = (n.type === 'WhileStatement' && val(n.test)) || (n.type === 'DoWhileStatement' && val(n.test)) || (n.type === 'ForStatement' && !n.test)
      if (loop) {
        let exits = false
        walk.full(n.body, (x) => { if (/^(BreakStatement|ReturnStatement|ThrowStatement|AwaitExpression)$/.test(x.type)) exits = true })
        if (!exits) flag('high', 'Has a loop that never ends', 'It would freeze the app.', line(n))
      }
    })
  }
  // What only makes sense once the whole part has been read.
  const shared = used.has('storage') && /\.storage\s*\.\s*(list|get)\b/.test(code)
  if (facts.managed && facts.manager) flag('critical', 'Protects group settings with a check that can be skipped', 'nook.isManager only changes what is shown. Use nook.settings, which the database restricts to managers.', facts.managed)
  else if (facts.writes && facts.manager) flag('warn', 'Uses nook.isManager next to shared data', 'It only changes what is shown: anyone in the group can still write to nook.storage.', facts.manager)
  if (facts.filters && shared) flag('high', 'Hides other people\'s entries on screen only', 'Everyone can still read all shared data. Use nook.records for anything private.', facts.filters)
  if (facts.writes && /records\s*\.\s*list\b/.test(code)) flag('warn', 'Reads private records and also writes to shared storage', 'Check that nothing private is copied where others can read it.', facts.writes)
}

function scanWords(text, part, add) {
  for (const [re, level, title] of BAIT) {
    const m = re.exec(text)
    if (m && !/\b(never|not|don'?t|won'?t|nobody)\b[^.!?\n]{0,40}$/i.test(text.slice(Math.max(0, m.index - 60), m.index))) add(level, title, 'Read this in context.', lineAt(text, m.index), clipLine(m[0]), part)
  }
  for (const m of text.matchAll(/\b(?:https?|wss?):\/\/[^\s"'<>`)\\]+/gi)) {
    const host = hostOf(m[0]); const line = lineAt(text, m.index)
    if (!host || host === 'www.w3.org') continue
    if (LOGGERS.test(host)) add('critical', 'Links to a tracking or data collecting service', host, line, clipLine(m[0]), part)
    else if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) add('high', 'Links to a bare IP address', host, line, clipLine(m[0]), part)
    else if (SHORTENERS.test(host)) add('high', 'Uses a shortened link', `${host} hides where it goes.`, line, clipLine(m[0]), part)
    else if (/n[o0]{2}k/i.test(host) || host.startsWith('xn--') || host.includes('.xn--')) add('high', 'Link looks like it is pretending to be another site', host, line, clipLine(m[0]), part)
    else if (/(discord\.gg|t\.me|wa\.me)$/.test(host)) add('warn', 'Links to an invite elsewhere', host, line, clipLine(m[0]), part)
    else add('info', `Mentions ${host}`, 'An outside website.', line, clipLine(m[0]), part)
  }
}

/* app: the submitted listing. Returns { findings, score (0-100), level, summary }. */
export async function scanApp(app) {
  const [acorn, walk] = await Promise.all([import('acorn'), import('acorn-walk')])
  const found = new Map()
  const addTo = (part) => (level, title, detail = '', line = 0, snippet = '', where = part) => {
    const key = `${where}|${title}`
    const had = found.get(key)
    if (had) had.count++
    else found.set(key, { level, title, detail, part: where, line, snippet, count: 1 })
  }
  const used = new Set()
  const listing = [app.name, app.tagline, app.description].filter(Boolean).join('\n')
  scanWords(listing, 'Listing', addTo('Listing'))
  if (/(n[o0]{2}k|official|st[a4]ff|adm[i1]n|support|moderator)/i.test(app.name || '')) addTo('Listing')('high', 'The name sounds official', app.name)
  for (const c of app.commands || []) scanWords(`${c.description || ''}\n${c.reply || ''}`, `/${c.name}`, addTo(`/${c.name}`))
  let hasCode = false
  for (const m of app.modules || []) {
    const part = m.title || 'Untitled part'
    if (m.type === 'page') scanWords(m.content || '', part, addTo(part))
    if (m.type !== 'code') continue
    hasCode = true
    const code = String(m.code || '')
    try { scanCode(code, addTo(part), used, acorn, walk) } catch { addTo(part)('warn', 'This part could not be checked automatically', 'Read it by hand.') }
    scanWords(code, part, addTo(part))
  }
  if (hasCode) {
    const whole = addTo('Permissions')
    const asked = new Set(app.permissions || [])
    const names = { records: 'keep private records', storage: 'save group data', personal: 'save personal data', post: 'post messages', members: 'see member names' }
    for (const [id, what] of Object.entries(names)) {
      if (asked.has(id) && !used.has(id)) whole('warn', `Asks to ${what} but never does`, 'Apps should only ask for what they use.')
      if (!asked.has(id) && used.has(id)) whole('warn', `Tries to ${what} without asking`, 'That part will fail until the permission is added.')
    }
    if (used.has('members') && used.has('net')) whole('critical', 'Reads member names and also tries to reach outside', 'Treat this as an attempt to collect people\'s names.')
  }
  const findings = [...found.values()].sort((a, b) => ORDER[a.level] - ORDER[b.level])
  const score = Math.min(100, findings.reduce((n, f) => n + WEIGHT[f.level], 0))
  const level = findings.some((f) => f.level === 'critical') ? 'critical' : score >= 25 ? 'high' : score >= 8 ? 'warn' : 'clear'
  const summary = { critical: 'Serious problems found. Do not approve without a very good reason.', high: 'Needs a careful read before approving.', warn: 'A few things to check.', clear: 'Nothing worrying was found automatically. Still read it.' }[level]
  // Serious findings stop submission; the list of what the code uses lets the editor set permissions.
  return { findings, score, level, summary, used: [...used].filter((u) => u !== 'net'), blockers: findings.filter((f) => f.level === 'critical') }
}

// The findings written for the app's owner, to put in a "send back" note.
export const noteFrom = (result) => result.findings.filter((f) => f.level === 'critical' || f.level === 'high').slice(0, 4)
  .map((f) => `${f.part}${f.line ? ` line ${f.line}` : ''}: ${f.title.toLowerCase()}.`).join(' ').slice(0, 500)
