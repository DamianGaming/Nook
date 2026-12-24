// Browser checks for UI pieces, rendered in isolation (no Supabase needed). Run: node tests/ui/run.mjs
// Needs: npm install (for esbuild) and Playwright with Chromium. Screenshots go to tests/ui/out/.
import { build } from 'esbuild'
import { createRequire } from 'module'
import { mkdirSync, writeFileSync, readFileSync } from 'fs'
import { createServer } from 'http'
import path from 'path'
import { fileURLToPath } from 'url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const out = path.join(here, 'out')
mkdirSync(out, { recursive: true })
const require = createRequire(import.meta.url)
let chromium
try { ({ chromium } = require('playwright')) } catch { ({ chromium } = createRequire('/usr/lib/node_modules/')('playwright')) }

const stub = `const q = { select: () => q, eq: () => q, in: () => q, is: () => q, order: () => q, limit: () => q, update: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) }
export const supabase = { from: (t) => (t === 'channels' ? { select: () => ({ eq: () => ({ is: () => ({ order: () => ({ then: (r) => r({ data: [{ name: 'general', kind: 'text' }, { name: 'rules', kind: 'text' }], error: null }) }) }) }), order: () => ({ limit: async () => ({ data: [{ id: 'c1', name: 'general', group_id: 'g', groups: { name: 'Block Party' } }, { id: 'c2', name: 'memes', group_id: 'g', groups: { name: 'Block Party' } }, { id: 'c3', name: 'homework-help', group_id: 'g2', groups: { name: 'Study Group' } }], error: null }) }) }) } : q), rpc: async (n) => (n === 'admin_whoami' ? { data: { staff: true, owner: true }, error: null } : n === 'admin_staff_list' ? { data: [{ id: 's1', username: 'damian', display_name: 'Damian', since: null, is_owner: true }, { id: 's2', username: 'mira', display_name: 'Mira', since: new Date().toISOString(), is_owner: false }], error: null } : n === 'admin_find_users' ? { data: [{ id: 'u9', username: 'odin', display_name: 'Odin', badges: [], is_bot: false, created_at: new Date().toISOString(), reports_against: 0 }], error: null } : n === 'forum_posts' ? { data: [{ id: 'p1', title: 'Best snacks for game night?', created_at: new Date(Date.now() - 7200000).toISOString(), created_by: 'u2', username: 'bee', display_name: 'Bee', avatar_url: null, pinned: true, locked: false, replies: 12, last_at: new Date(Date.now() - 600000).toISOString(), preview: 'I am hosting on Friday and need ideas that will not get crumbs on the controllers, anything works really' }, { id: 'p2', title: 'Map ideas', created_at: new Date(Date.now() - 86400000 * 3).toISOString(), created_by: 'u3', username: 'cat', display_name: 'Cat', avatar_url: null, pinned: false, locked: true, replies: 0, last_at: new Date(Date.now() - 86400000 * 3).toISOString(), preview: 'Share your favourite maps' }], error: null } : n === 'webhook_list' ? { data: [{ id: 'w1', name: 'Build server', channel_id: 'c1', channel_name: 'general' }], error: null } : n === 'create_webhook' ? { data: { id: 'w2', token: 'wh_0123456789abcdef0123456789abcdef' }, error: null } : n === 'message_history' ? { data: [{ content: 'second draft', edited_at: new Date(Date.now() - 600000).toISOString() }, { content: 'first draft with a long line that has to wrap nicely on a phone screen without overflowing', edited_at: new Date(Date.now() - 1200000).toISOString() }], error: null } : n === 'group_insights' ? { data: { members: 42, quiet: 11, days: Array.from({ length: 14 }, (_, i) => ({ day: new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10), messages: (i * 37) % 90 + 5, active: (i * 7) % 12 + 1, joined: i % 4 })), hours: Array.from({ length: 24 }, (_, h) => (h > 15 && h < 23 ? 40 + h : h % 5)), channels: [{ name: 'general', messages: 300 }, { name: 'memes', messages: 120 }, { name: 'a-very-long-channel-name-here', messages: 40 }], people: [{ name: 'Amy', messages: 210 }, { name: 'Bee With A Really Long Display Name', messages: 90 }] }, error: null } : n === 'admin_group_detail' ? { data: { name: 'Block Party', description: 'A very long description that should be cut so it never overflows the card on small screens at all', created_at: new Date().toISOString(), members: 42, channels: 3, messages: 1200, roles: 4, webhooks: 1, bots: 2, owner: { id: 'u1', username: 'amy', name: 'Amy' } }, error: null } : n === 'admin_bot_detail' ? { data: { description: 'Posts reminders', dashboard: null, created_at: new Date().toISOString(), messages: 1530, owner: { id: 'u1', username: 'amy' }, groups: [{ id: 'g1', name: 'Block Party' }], commands: ['remind', 'poll'] }, error: null } : n === 'admin_group_channels' ? { data: [{ id: 'c1', name: 'general', kind: 'text' }, { id: 'c2', name: 'news', kind: 'announcement' }], error: null } : n === 'admin_notes_list' ? { data: [{ id: 'n1', note: 'Asked to be left alone after a dispute', by_name: 'Damian', created_at: new Date().toISOString(), mine: true }], error: null } : n === 'admin_health' ? { data: { active_1h: 3, errors_24h: 2, open_reports: 0, db_bytes: 12345678, days: Array.from({ length: 7 }, (_, i) => ({ day: new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10), messages: i * 20 + 5, signups: i % 3, commands: i * 2 })), busy_now: [{ action: 'send', times: 55, people: 4 }], biggest_tables: [{ table: 'messages', bytes: 3456789 }] }, error: null } : n === 'group_events_list' ? { data: [{ id: 'e1', title: 'Movie night', details: 'Bring snacks and a very long line of text that has to wrap nicely on small screens.', starts_at: new Date(Date.now() + 600000).toISOString(), channel_id: 'c1', created_by: 'u1', going: 4, maybe: 2, mine: 'going' }, { id: 'e2', title: 'Study hour', details: '', starts_at: new Date(Date.now() + 172800000).toISOString(), channel_id: null, created_by: 'u2', going: 1, maybe: 0, mine: null }], error: null } : { data: [], error: null }), auth: { mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2' } }) }, getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}), setSession: async () => ({}) }, channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel() {} }
export default supabase`
writeFileSync(path.join(out, 'sb.js'), stub)
await build({
  entryPoints: [path.join(here, 'harness.jsx')], bundle: true, outfile: path.join(out, 'bundle.js'), format: 'esm', jsx: 'automatic',
  loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl' }, logLevel: 'error', define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'sb', setup(b) { b.onResolve({ filter: /supabase(\.js)?$/ }, (a) => (a.path.endsWith('supabase.js') ? { path: path.join(out, 'sb.js') } : null)) } }],
})
const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="bundle.css"></head><body><div id="r"></div><script type="module" src="bundle.js"></script></body></html>'
const server = createServer((req, res) => {
  const u = req.url.split('?')[0]
  if (u === '/' || u === '/index.html') { res.setHeader('content-type', 'text/html'); return res.end(html) }
  if ((u.startsWith('/decorations/') || u.startsWith('/mascot/'))) { try { res.setHeader('content-type', 'image/webp'); return res.end(readFileSync(path.join(root, 'public', u))) } catch { res.statusCode = 404; return res.end() } }
  try { const f = readFileSync(path.join(out, u)); res.setHeader('content-type', u.endsWith('.css') ? 'text/css' : 'text/javascript'); res.end(f) } catch { res.statusCode = 404; res.end() }
}).listen(0)
const port = server.address().port

let fails = 0
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'ok   ' : 'FAIL '} ${name}${cond ? '' : ' ' + extra}`); if (!cond) fails++ }
const browser = await chromium.launch()
// Layout audit: every scene at phone width. Reports content that sits outside the screen, or text that spills out of its box.
const names = [...readFileSync(path.join(here, 'harness.jsx'), 'utf8').matchAll(/^  ([a-z0-9]+): </gm)].map((m) => m[1])
let bad = 0
for (const scene of names) {
  for (const [w, h] of [[360, 740], [1000, 700]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } })
    await page.goto(`http://localhost:${port}/?scene=${scene}`)
    await page.waitForTimeout(250)
    const found = await page.evaluate(() => {
      const out = []
      const vw = window.innerWidth
      if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${vw})`)
      for (const el of document.querySelectorAll('#r *')) {
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[hidden], svg')) continue
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height) continue
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        const name = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : '')
        if (own && (r.right > vw + 1 || r.left < -1) && cs.position !== 'fixed') out.push(`text off screen: ${name} "${el.textContent.trim().slice(0, 30)}"`)
        let spill = false
        if (own && cs.overflow === 'visible') for (const n of el.childNodes) { if (n.nodeType !== 3 || !n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); const tr = rg.getBoundingClientRect(); if (tr.right > r.right + 1 || tr.left < r.left - 1) spill = true }
        if (spill) out.push(`text spills out of its box: ${name} "${el.textContent.trim().slice(0, 30)}"`)
      }
      return [...new Set(out)].slice(0, 6)
    })
    if (found.length) { bad++; console.log(`${scene} @${w}:`); found.forEach((f) => console.log('   ' + f)) }
    await page.close()
  }
}
console.log(bad ? `${bad} scene sizes have layout problems` : 'Layout audit clean')
await browser.close(); server.close()
