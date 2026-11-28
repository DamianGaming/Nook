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

const stub = `const q = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q, update: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) }
export const supabase = { from: (t) => (t === 'channels' ? { select: () => ({ order: () => ({ limit: async () => ({ data: [{ id: 'c1', name: 'general', group_id: 'g', groups: { name: 'Block Party' } }, { id: 'c2', name: 'memes', group_id: 'g', groups: { name: 'Block Party' } }, { id: 'c3', name: 'homework-help', group_id: 'g2', groups: { name: 'Study Group' } }], error: null }) }) }) } : q), rpc: async (n) => (n === 'admin_whoami' ? { data: { staff: true, owner: true }, error: null } : n === 'admin_staff_list' ? { data: [{ id: 's1', username: 'damian', display_name: 'Damian', since: null, is_owner: true }, { id: 's2', username: 'mira', display_name: 'Mira', since: new Date().toISOString(), is_owner: false }], error: null } : n === 'admin_find_users' ? { data: [{ id: 'u9', username: 'odin', display_name: 'Odin', badges: [], is_bot: false, created_at: new Date().toISOString(), reports_against: 0 }], error: null } : n === 'forum_posts' ? { data: [{ id: 'p1', title: 'Best snacks for game night?', created_at: new Date(Date.now() - 7200000).toISOString(), created_by: 'u2', username: 'bee', display_name: 'Bee', avatar_url: null, pinned: true, locked: false, replies: 12, last_at: new Date(Date.now() - 600000).toISOString(), preview: 'I am hosting on Friday and need ideas that will not get crumbs on the controllers, anything works really' }, { id: 'p2', title: 'Map ideas', created_at: new Date(Date.now() - 86400000 * 3).toISOString(), created_by: 'u3', username: 'cat', display_name: 'Cat', avatar_url: null, pinned: false, locked: true, replies: 0, last_at: new Date(Date.now() - 86400000 * 3).toISOString(), preview: 'Share your favourite maps' }], error: null } : n === 'webhook_list' ? { data: [{ id: 'w1', name: 'Build server', channel_id: 'c1', channel_name: 'general' }], error: null } : n === 'create_webhook' ? { data: { id: 'w2', token: 'wh_0123456789abcdef0123456789abcdef' }, error: null } : n === 'message_history' ? { data: [{ content: 'second draft', edited_at: new Date(Date.now() - 600000).toISOString() }, { content: 'first draft with a long line that has to wrap nicely on a phone screen without overflowing', edited_at: new Date(Date.now() - 1200000).toISOString() }], error: null } : n === 'group_insights' ? { data: { members: 42, quiet: 11, days: Array.from({ length: 14 }, (_, i) => ({ day: new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10), messages: (i * 37) % 90 + 5, active: (i * 7) % 12 + 1, joined: i % 4 })), hours: Array.from({ length: 24 }, (_, h) => (h > 15 && h < 23 ? 40 + h : h % 5)), channels: [{ name: 'general', messages: 300 }, { name: 'memes', messages: 120 }, { name: 'a-very-long-channel-name-here', messages: 40 }], people: [{ name: 'Amy', messages: 210 }, { name: 'Bee With A Really Long Display Name', messages: 90 }] }, error: null } : n === 'admin_group_detail' ? { data: { name: 'Block Party', description: 'A very long description that should be cut so it never overflows the card on small screens at all', created_at: new Date().toISOString(), members: 42, channels: 3, messages: 1200, roles: 4, webhooks: 1, bots: 2, owner: { id: 'u1', username: 'amy', name: 'Amy' } }, error: null } : n === 'admin_group_channels' ? { data: [{ id: 'c1', name: 'general', kind: 'text' }, { id: 'c2', name: 'news', kind: 'announcement' }], error: null } : n === 'admin_notes_list' ? { data: [{ id: 'n1', note: 'Asked to be left alone after a dispute', by_name: 'Damian', created_at: new Date().toISOString(), mine: true }], error: null } : n === 'admin_health' ? { data: { active_1h: 3, errors_24h: 2, open_reports: 0, db_bytes: 12345678, days: Array.from({ length: 7 }, (_, i) => ({ day: new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10), messages: i * 20 + 5, signups: i % 3, commands: i * 2 })), busy_now: [{ action: 'send', times: 55, people: 4 }], biggest_tables: [{ table: 'messages', bytes: 3456789 }] }, error: null } : n === 'group_events_list' ? { data: [{ id: 'e1', title: 'Movie night', details: 'Bring snacks and a very long line of text that has to wrap nicely on small screens.', starts_at: new Date(Date.now() + 600000).toISOString(), channel_id: 'c1', created_by: 'u1', going: 4, maybe: 2, mine: 'going' }, { id: 'e2', title: 'Study hour', details: '', starts_at: new Date(Date.now() + 172800000).toISOString(), channel_id: null, created_by: 'u2', going: 1, maybe: 0, mine: null }], error: null } : { data: [], error: null }), auth: { mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2' } }) }, getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}), setSession: async () => ({}) }, channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel() {} }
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
async function open(scene, w = 1000, h = 700) {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`http://localhost:${port}/?scene=${scene}`)
  await page.waitForTimeout(400)
  return { page, errors }
}
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

for (const [w, h, tag] of [[1000, 700, 'desktop'], [360, 700, 'phone']]) {
  {
    const g = await open('gallery', w, h)
    ok(`gallery renders without errors (${tag})`, g.errors.length === 0, g.errors.join('; '))
    ok(`gallery shows 2+3+4 tiles (${tag})`, (await g.page.locator('.gallery-item').count()) === 9)
    ok(`gallery has no sideways scroll (${tag})`, await noOverflow(g.page))
    await g.page.screenshot({ path: path.join(out, `gallery-${tag}.png`) })
  }
  {
    const d = await open('decos', w, h)
    ok(`decoration picker renders without errors (${tag})`, d.errors.length === 0, d.errors.join('; '))
    ok(`decoration picker lists all 32 plus None (${tag})`, (await d.page.locator('.deco-grid .opt').count()) === 33)
    ok(`no switch until an animated one is picked (${tag})`, (await d.page.locator('.deco-switch').count()) === 0)
    await d.page.locator('.deco-grid .opt', { hasText: 'Catnap' }).click()
    ok(`animated ones get a Still/Animated switch (${tag})`, (await d.page.locator('.deco-switch').count()) === 1)
    await d.page.locator('.deco-switch button', { hasText: 'Animated' }).click()
    await d.page.waitForTimeout(300)
    ok(`choosing Animated shows the animated file (${tag})`, (await d.page.locator('.hero-demo img.deco').getAttribute('src')) === '/decorations/catnap-a.webp')
    await d.page.locator('.deco-grid .opt', { hasText: 'Wildfire' }).click()
    ok(`a still-only one has no switch (${tag})`, (await d.page.locator('.deco-switch').count()) === 0)
    await d.page.locator('.chip-row .chip', { hasText: 'Gaming' }).click()
    ok(`collection chips filter the grid (${tag})`, (await d.page.locator('.deco-grid .opt').count()) === 5)
    ok(`decoration picker has no sideways scroll (${tag})`, await noOverflow(d.page))
    await d.page.waitForTimeout(300)
    await d.page.screenshot({ path: path.join(out, `decos-${tag}.png`) })
  }
  {
    const b = await open('badges', w, h)
    ok(`badges render without errors (${tag})`, b.errors.length === 0, b.errors.join('; '))
    ok(`chat shows one small pill with 3 badges and a +N (${tag})`, (await b.page.locator('.msg-meta .bpill .bchip').count()) === 4)
    const box = await b.page.locator('.msg-meta .bpill').boundingBox()
    ok(`chat pill is slim (${tag})`, box.height <= 24, String(box.height))
    ok(`profile badges sit next to the name (same line, or wrapped just under on narrow cards) (${tag})`, await b.page.evaluate(() => { const n = document.querySelector('.pf-title .pf-display').getBoundingClientRect(); const p = document.querySelector('.pf-title .bpill').getBoundingClientRect(); const c = document.querySelector('.pfull').getBoundingClientRect(); return p.right <= c.right && p.top - n.bottom < 14 && Math.abs((n.top + n.height / 2) - (p.top + p.height / 2)) < 40 }))
    ok(`profile shows local time and how far apart (${tag})`, /ahead|behind|Same time/.test(await b.page.locator('.pf-time').innerText()))
    ok(`badges are rounded squares (${tag})`, (await b.page.locator('.msg-meta .bchip').first().evaluate((e) => parseFloat(getComputedStyle(e).borderRadius))) < (await b.page.locator('.msg-meta .bchip').first().evaluate((e) => e.offsetWidth / 2)))
    ok(`badges have no sideways scroll (${tag})`, await noOverflow(b.page))
    await b.page.screenshot({ path: path.join(out, `badges-${tag}.png`) })
  }
  {
    const k = await open('webhooks', w, h)
    ok(`webhooks render without errors (${tag})`, k.errors.length === 0, k.errors.join('; '))
    ok(`webhooks list shows the existing one (${tag})`, /Build server/.test(await k.page.locator('.wh-row').innerText()))
    await k.page.locator('.wh-form input').fill('Feed')
    await k.page.locator('.wh-form .primary').click()
    await k.page.waitForSelector('.wh-fresh')
    ok(`a new webhook shows just its URL once (${tag})`, /\/functions\/v1\/webhook\/wh_0123/.test(await k.page.locator('.wh-fresh .wh-code').innerText()) && (await k.page.locator('.wh-curl').count()) === 0)
    ok(`webhooks have no sideways scroll (${tag})`, await noOverflow(k.page))
    await k.page.waitForTimeout(300)
    await k.page.screenshot({ path: path.join(out, `webhooks-${tag}.png`) })
  }
  {
    const k = await open('shortcuts', w, h)
    ok(`shortcuts render without errors (${tag})`, k.errors.length === 0, k.errors.join('; '))
    ok(`shortcuts lists keys (${tag})`, (await k.page.locator('.kb-list kbd').count()) >= 10)
    ok(`shortcuts have no sideways scroll (${tag})`, await noOverflow(k.page))
    await k.page.waitForTimeout(300)
    await k.page.screenshot({ path: path.join(out, `shortcuts-${tag}.png`) })
  }
  {
    const f = await open('decofit', w, h)
    ok(`all decorations render without errors (${tag})`, f.errors.length === 0, f.errors.join('; '))
    await f.page.waitForTimeout(800)
    const broken = await f.page.evaluate(() => [...document.querySelectorAll('img.deco')].filter((i) => !i.complete || i.naturalWidth === 0).length)
    ok(`all 32 decoration images load (${tag})`, broken === 0 && (await f.page.locator('img.deco').count()) === 32, String(broken))
    await f.page.screenshot({ path: path.join(out, `decofit-${tag}.png`), fullPage: true })
  }
  for (const [kind, size] of [['avatar', '512x512'], ['banner', '1360x480']]) {
    const c = await open(`crop${kind}`, w, h)
    await c.page.waitForSelector('.crop-frame img')
    ok(`${kind} cropper renders without errors (${tag})`, c.errors.length === 0, c.errors.join('; '))
    const fb = await c.page.locator('.crop-frame').boundingBox()
    ok(`${kind} crop frame has the right shape (${tag})`, Math.abs(fb.width / fb.height - (kind === 'avatar' ? 1 : 17 / 6)) < 0.05, String(fb.width / fb.height))
    const before = await c.page.locator('.crop-frame img').evaluate((i) => i.style.transform)
    await c.page.locator('.crop-zoom input').fill('2')
    await c.page.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2)
    await c.page.mouse.down(); await c.page.mouse.move(fb.x + fb.width / 2 + 40, fb.y + fb.height / 2 + 20, { steps: 4 }); await c.page.mouse.up()
    ok(`${kind} cropper zooms and drags (${tag})`, (await c.page.locator('.crop-frame img').evaluate((i) => i.style.transform)) !== before)
    await c.page.screenshot({ path: path.join(out, `crop${kind}-${tag}.png`) })
    await c.page.locator('.crop .primary').click()
    await c.page.waitForFunction(() => document.querySelector('#cropped')?.textContent)
    ok(`${kind} comes out ${size} (${tag})`, (await c.page.locator('#cropped').innerText()) === size)
    ok(`${kind} cropper has no sideways scroll (${tag})`, await noOverflow(c.page))
  }
  {
    const n = await open('namestyle', w, h)
    ok(`name style renders without errors (${tag})`, n.errors.length === 0, n.errors.join('; '))
    ok(`name style shows 15 fonts and 6 effects, each with your name (${tag})`, (await n.page.locator('.ns-grid').first().locator('.ns-opt').count()) === 15 && (await n.page.locator('.ns-grid').nth(1).locator('.ns-opt').count()) === 6 && /Amy/.test(await n.page.locator('.ns-opt').first().innerText()))
    await n.page.locator('.ns-opt', { hasText: 'Script' }).click()
    await n.page.locator('.ns-opt', { hasText: 'Glow' }).click()
    ok(`choosing a font and effect updates the live preview (${tag})`, (await n.page.locator('#picked').innerText()) === 'script/glow' && (await n.page.locator('.ns-preview .nm').first().getAttribute('data-nf')) === 'script' && (await n.page.locator('.ns-preview .nm').first().getAttribute('data-ne')) === 'glow')
    ok(`name style has no sideways scroll (${tag})`, await noOverflow(n.page))
    await n.page.waitForTimeout(300)
    await n.page.screenshot({ path: path.join(out, `namestyle-${tag}.png`), fullPage: true })
  }
  {
    const m = await open('mascot', w, h)
    await m.page.waitForTimeout(500)
    const bad = await m.page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).length)
    ok(`mascot renders ${await m.page.locator('img').count()} images, none broken (${tag})`, bad === 0 && m.errors.length === 0, m.errors.join('; '))
    ok(`mascot has no sideways scroll (${tag})`, await noOverflow(m.page))
    await m.page.screenshot({ path: path.join(out, `mascot-${tag}.png`), fullPage: true })
  }
  {
    const r = await open('roles', w, h)
    await r.page.getByRole('button', { name: 'New role' }).click()
    await r.page.getByRole('radio', { name: 'shield' }).click()
    await r.page.locator('.role-form input').first().fill('Keeper')
    ok(`role preview shows the icon and name (${tag})`, /Keeper/.test(await r.page.locator('.role-pill').innerText()) && (await r.page.locator('.role-pill svg').count()) === 1)
    await r.page.locator('.perm-group').first().getByRole('button', { name: 'Select all' }).click()
    ok(`select all ticks a whole group (${tag})`, (await r.page.locator('.perm-group').first().locator('input:checked').count()) === 7 && /7 of 7/.test(await r.page.locator('.perm-group').first().innerText()))
    ok(`role editor has no sideways scroll (${tag})`, await noOverflow(r.page))
    await r.page.screenshot({ path: path.join(out, `roleeditor-${tag}.png`), fullPage: true })
  }
  {
    const f = await open('forum', w, h)
    await f.page.waitForSelector('.forum-card')
    ok(`forum lists two posts, pinned first with its reply count (${tag})`, (await f.page.locator('.forum-card').count()) === 2 && /Pinned/.test(await f.page.locator('.forum-card').first().innerText()) && /12/.test(await f.page.locator('.forum-card').first().innerText()) && /Locked/.test(await f.page.locator('.forum-card').nth(1).innerText()))
    await f.page.getByRole('button', { name: /New post/ }).first().click()
    ok(`new post needs a title and a message (${tag})`, await f.page.getByRole('button', { name: 'Post', exact: true }).isDisabled())
    await f.page.screenshot({ path: path.join(out, `forum-${tag}.png`), fullPage: true })
    ok(`forum has no sideways scroll (${tag})`, await noOverflow(f.page))
    const sc = await open('scheduled', w, h)
    ok(`schedule dialog offers quick times (${tag})`, (await sc.page.locator('.tpl').count()) >= 3 && sc.errors.length === 0, sc.errors.join('; '))
    await sc.page.locator('.tpl').first().click()
    ok(`picking a time enables scheduling (${tag})`, await sc.page.getByRole('button', { name: /^Send / }).isEnabled())
    await sc.page.getByRole('tab', { name: /Waiting/ }).click()
    ok(`waiting tab shows an empty state (${tag})`, /Nothing is waiting/.test(await sc.page.locator('.modal').innerText()))
    ok(`schedule dialog has no sideways scroll (${tag})`, await noOverflow(sc.page))
    await sc.page.screenshot({ path: path.join(out, `scheduled-${tag}.png`), fullPage: true })
  }
  {
    const t = await open('tools', w, h)
    await t.page.waitForSelector('.item-add')
    ok(`tools window has a tab per tool and an empty state (${tag})`, (await t.page.getByRole('tab').count()) === 2 && /Nothing to do yet/.test(await t.page.locator('.modal').innerText()) && t.errors.length === 0, t.errors.join('; '))
    ok(`adding needs some text (${tag})`, await t.page.getByRole('button', { name: 'Add', exact: true }).isDisabled())
    await t.page.getByRole('tab', { name: 'Notes' }).click()
    ok(`notes tab switches the placeholder (${tag})`, (await t.page.getByPlaceholder('Add a note').count()) === 1)
    ok(`tools window has no sideways scroll (${tag})`, await noOverflow(t.page))
    await t.page.screenshot({ path: path.join(out, `tools-${tag}.png`), fullPage: true })
    const ts = await open('toolswitch', w, h)
    ok(`tool switches show Tasks on and Notes off (${tag})`, (await ts.page.getByRole('switch', { name: 'Tasks' }).isChecked()) && !(await ts.page.getByRole('switch', { name: 'Notes' }).isChecked()))
  }
  {
    const g = await open('started', w, h)
    ok(`checklist shows progress and only the open steps have buttons (${tag})`, /1 of 3/.test(await g.page.locator('.gs').innerText()) && (await g.page.locator('.gs li button').count()) === 2)
    await g.page.getByRole('button', { name: 'Hide this checklist' }).click()
    ok(`checklist can be hidden (${tag})`, (await g.page.locator('.gs').count()) === 0)
    ok(`checklist has no sideways scroll (${tag})`, await noOverflow(g.page))
  }
  {
    const d = await open('decodot', w, h)
    await d.page.waitForTimeout(400)
    ok(`decorated avatars show a status dot at small sizes (${tag})`, (await d.page.locator('.status-dot').count()) >= 40 && d.errors.length === 0, d.errors.join('; '))
    await d.page.screenshot({ path: path.join(out, `decodot-${tag}.png`), fullPage: true })
  }
  {
    const mn = await open('menus', w, h)
    await mn.page.screenshot({ path: path.join(out, `menus-${tag}.png`), fullPage: true })
    const st = await open('staffpanel', w, h)
    await st.page.waitForSelector('.adm-card')
    ok(`staff tab lists staff and lets the owner add (${tag})`, (await st.page.locator('.adm-card').count()) === 2 && (await st.page.getByRole('button', { name: 'Remove staff' }).count()) === 1 && (await st.page.getByLabel('Find someone to make staff').count()) === 1 && st.errors.length === 0, st.errors.join('; '))
    await st.page.screenshot({ path: path.join(out, `staffpanel-${tag}.png`) })
    const gm = await open('groupmanage', w, h)
    await gm.page.waitForSelector('.adm-actions')
    await gm.page.getByRole('button', { name: 'Notes', exact: true }).click()
    await gm.page.waitForSelector('.adm-note')
    ok(`group manage shows stats, channels tab and notes (${tag})`, (await gm.page.locator('.adm-detail > div').count() >= 6) && (await gm.page.locator('.adm-note').count()) === 1 && gm.errors.length === 0 && !(await gm.page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), gm.errors.join())
    await gm.page.screenshot({ path: path.join(out, `groupmanage-${tag}.png`) })
    const ps = await open('profilesettings', w, h)
    await ps.page.waitForSelector('.pf-banner.editable')
    await ps.page.locator('.pf-banner.editable').hover()
    await ps.page.waitForTimeout(250)
    ok(`profile card edits picture and banner in place (${tag})`, (await ps.page.locator('.pc-hero').count()) === 0 && (await ps.page.getByRole('button', { name: 'Change profile picture' }).count()) === 1 && (await ps.page.getByRole('button', { name: 'Remove banner' }).count()) === 1 && ps.errors.length === 0 && !(await ps.page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), ps.errors.join())
    const rows = ps.page.locator('.bp-list li')
    const n0 = await rows.count()
    const first = (await rows.first().locator('strong').innerText())
    await rows.first().getByRole('button', { name: /^Move .* later$/ }).click()
    await rows.nth(0).getByRole('button', { name: /^Hide / }).click()
    const second = await rows.first().locator('strong').innerText()
    ok(`badges can be reordered and hidden (${tag})`, n0 >= 4 && first !== second && (await ps.page.locator('.bp-list li.off').count()) === 1 && (await ps.page.locator('.bpill').count() === 0 || (await ps.page.locator('.bpill').first().evaluate((el) => getComputedStyle(el).borderTopWidth)) === '0px'), `${n0} ${first} ${second}`)
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    await ps.page.locator('input[type=file]').first().setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png })
    await ps.page.waitForSelector('.crop-frame', { timeout: 5000 })
    ok(`choosing a banner opens the crop window (${tag})`, (await ps.page.getByText('Crop your banner').count()) === 1)
    await ps.page.screenshot({ path: path.join(out, `profilesettings-${tag}.png`), fullPage: true })
    const gb = await open('groupbrand', w, h)
    await gb.page.waitForSelector('.gbrand')
    await gb.page.locator('.gbrand-banner').hover()
    await gb.page.waitForTimeout(250)
    ok(`group banner and picture edit in place (${tag})`, (await gb.page.getByRole('button', { name: 'Change banner' }).count()) === 1 && (await gb.page.getByRole('button', { name: 'Change group picture' }).count()) === 1 && gb.errors.length === 0 && !(await gb.page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), gb.errors.join())
    await gb.page.screenshot({ path: path.join(out, `groupbrand-${tag}.png`) })
    const tr = await open('trim', w, h)
    await tr.page.waitForSelector('.trim-wave', { timeout: 8000 })
    ok(`trim picker shows a waveform and slider (${tag})`, (await tr.page.locator('input[type=range]').count()) === 1 && await tr.page.getByRole('button', { name: 'Use this part' }).isEnabled() && tr.errors.length === 0, tr.errors.join('; '))
    await tr.page.screenshot({ path: path.join(out, `trim-${tag}.png`) })
    const pg = await open('ping', w, h)
    ok(`ping badges show three qualities (${tag})`, (await pg.page.locator('.ping.q3').count()) === 1 && (await pg.page.locator('.ping.q2').count()) === 1 && (await pg.page.locator('.ping.q1').count()) === 1 && pg.errors.length === 0, pg.errors.join('; '))
    await pg.page.screenshot({ path: path.join(out, `ping-${tag}.png`) })
    const mb = await open('mebar', w, h)
    await mb.page.screenshot({ path: path.join(out, `mebar-${tag}.png`), fullPage: true })
    const ml = await open('memberlist', w, h)
    await ml.page.waitForTimeout(300)
    ok(`member list renders sections with dimmed offline rows (${tag})`, (await ml.page.locator('.member-sec').count()) === 3 && (await ml.page.locator('.member-sec.off .row-btn').count()) === 2 && ml.errors.length === 0, ml.errors.join('; '))
    ok(`member list has no sideways scroll (${tag})`, await noOverflow(ml.page))
    await ml.page.screenshot({ path: path.join(out, `memberlist-${tag}.png`), fullPage: true })
  }
  let s = await open('search', w, h)
  ok(`search renders without errors (${tag})`, s.errors.length === 0, s.errors.join('; '))
  ok(`search shows the filter chips (${tag})`, (await s.page.locator('.search-hints .chip').count()) === 6)
  ok(`search result shows channel and text (${tag})`, /general/.test(await s.page.locator('.result').innerText()))
  ok(`search has no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `search-${tag}.png`) })
  await s.page.close()

  s = await open('notices', w, h)
  ok(`encryption notices render all three states (${tag})`, (await s.page.locator('.enc-notice').count()) === 3 && s.errors.length === 0, s.errors.join('; '))
  ok(`notices have no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `notices-${tag}.png`) })
  await s.page.close()

  s = await open('whatsnew', w, h)
  ok(`what's new shows the list (${tag})`, (await s.page.locator('.wn-list li').count()) >= 3 && s.errors.length === 0, s.errors.join('; '))
  await s.page.screenshot({ path: path.join(out, `whatsnew-${tag}.png`) })
  await s.page.close()

  s = await open('roles', w, h)
  ok(`roles tab lists roles with counts (${tag})`, (await s.page.locator('.role-row').count()) === 2 && /2 people/.test(await s.page.locator('.role-row').first().innerText()) && s.errors.length === 0, s.errors.join('; '))
  await s.page.getByRole('button', { name: 'New role' }).click()
  ok(`new role form opens with colours and powers (${tag})`, (await s.page.locator('.role-swatch').count()) === 12 && (await s.page.locator('.perm-group').count()) === 4 && (await s.page.locator('.perm-group .switch-row').count()) === 21 && (await s.page.locator('.role-icon-btn').count()) === 29)
  ok(`create stays disabled until named (${tag})`, await s.page.getByRole('button', { name: 'Create role' }).isDisabled())
  ok(`member role chips show who holds what (${tag})`, (await s.page.locator('.role-chip.on').count()) === 2)
  ok(`roles have no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `roles-${tag}.png`), fullPage: true })
  await s.page.close()

  s = await open('automod', w, h)
  ok(`automod form renders its rules (${tag})`, (await s.page.locator('.switch-row').count()) === 4 && s.errors.length === 0, s.errors.join('; '))
  ok(`automod save starts disabled (${tag})`, await s.page.getByRole('button', { name: 'Save automod' }).isDisabled())
  await s.page.locator('.automod-words').fill('one\ntwo\n three ')
  await s.page.locator('.switch').first().check()
  ok(`automod save enables after a change and counts words (${tag})`, (await s.page.getByRole('button', { name: 'Save automod' }).isEnabled()) && /3 blocked words/.test(await s.page.locator('body').innerText()))
  ok(`automod has no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `automod-${tag}.png`), fullPage: true })
  await s.page.close()

  s = await open('welcome', w, h)
  ok(`welcome shows pickable roles, with picks pre-selected (${tag})`, (await s.page.locator('.role-chip').count()) === 3 && (await s.page.locator('.role-chip.on').count()) === 1 && s.errors.length === 0, s.errors.join('; '))
  await s.page.locator('.role-chip').first().click()
  ok(`picking a role toggles it (${tag})`, (await s.page.locator('.role-chip.on').count()) === 2)
  await s.page.screenshot({ path: path.join(out, `welcome-${tag}.png`) })
  await s.page.close()

  s = await open('newgroup', w, h)
  ok(`new group offers five templates (${tag})`, (await s.page.locator('.tpl').count()) === 5 && s.errors.length === 0, s.errors.join('; '))
  await s.page.locator('.tpl').nth(3).click()
  ok(`choosing a template selects it (${tag})`, (await s.page.locator('.tpl.on').count()) === 1 && /Gaming/.test(await s.page.locator('.tpl.on').innerText()))
  ok(`new group has no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `newgroup-${tag}.png`) })
  await s.page.close()

  s = await open('events', w, h)
  ok(`events lists upcoming events with counts (${tag})`, (await s.page.locator('.ev').count()) === 2 && /4 going · 2 maybe/.test(await s.page.locator('.ev').first().innerText()) && s.errors.length === 0, s.errors.join('; '))
  ok(`soon event shows a relative time (${tag})`, /in \d+ min|happening now/.test(await s.page.locator('.ev-rel').first().innerText()))
  ok(`my RSVP is highlighted (${tag})`, (await s.page.locator('.ev').first().locator('.chip.on').innerText()) === 'Going')
  await s.page.getByRole('button', { name: 'New event' }).click()
  ok(`new event form opens (${tag})`, (await s.page.locator('.ev-form input[type=datetime-local]').count()) === 1 && await s.page.getByRole('button', { name: 'Create event' }).isDisabled())
  ok(`events have no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `events-${tag}.png`) })
  await s.page.close()

  s = await open('insights', w, h)
  ok(`insights show stats and charts (${tag})`, (await s.page.locator('.adm-stat').count()) === 4 && (await s.page.locator('.chart-bars').count()) === 4 && s.errors.length === 0, s.errors.join('; '))
  ok(`insights name top channels and people (${tag})`, (await s.page.locator('.chart-rank').count()) === 5)
  ok(`insights have no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `insights-${tag}.png`), fullPage: true })
  await s.page.close()

  s = await open('health', w, h)
  ok(`staff health shows three charts (${tag})`, (await s.page.locator('.chart-bars').count()) === 3 && s.errors.length === 0, s.errors.join('; '))
  ok(`staff health has no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.close()

  s = await open('mentions', w, h)
  ok(`mentions inbox lists both, marks the new one (${tag})`, (await s.page.locator('.mi').count()) === 2 && (await s.page.locator('.mi.new').count()) === 1 && s.errors.length === 0, s.errors.join('; '))
  await s.page.locator('.switch').check()
  ok(`"only when named" hides @everyone (${tag})`, (await s.page.locator('.mi').count()) === 1)
  ok(`mentions have no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `mentions-${tag}.png`) })
  await s.page.close()

  s = await open('disappearing', w, h)
  ok(`disappearing offers four choices, Off selected (${tag})`, (await s.page.locator('.tpl').count()) === 4 && /Off/.test(await s.page.locator('.tpl.on').innerText()) && s.errors.length === 0, s.errors.join('; '))
  ok(`save is disabled until something changes (${tag})`, await s.page.getByRole('button', { name: 'Save' }).isDisabled())
  await s.page.locator('.tpl').nth(2).click()
  ok(`choosing a time enables save (${tag})`, await s.page.getByRole('button', { name: 'Save' }).isEnabled())
  ok(`disappearing has no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.close()

  s = await open('forward', w, h)
  await s.page.waitForTimeout(300)
  ok(`forward lists channels with their group (${tag})`, (await s.page.locator('.fwd-row').count()) === 3 && s.errors.length === 0, s.errors.join('; '))
  await s.page.getByLabel('Find a channel or group').fill('study')
  ok(`forward search narrows the list by group name (${tag})`, (await s.page.locator('.fwd-row').count()) === 1)
  ok(`forward has no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.screenshot({ path: path.join(out, `forward-${tag}.png`) })
  await s.page.close()

  s = await open('history', w, h)
  await s.page.waitForTimeout(300)
  ok(`edit history shows now plus two earlier versions (${tag})`, (await s.page.locator('.eh').count()) === 3 && (await s.page.locator('.eh.now').count()) === 1 && s.errors.length === 0, s.errors.join('; '))
  ok(`edit history has no sideways scroll (${tag})`, await noOverflow(s.page))
  await s.page.close()

  s = await open('switcher', w, h)
  await s.page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => /switch account/i.test(b.textContent))?.click() })
  await s.page.waitForTimeout(300)
  ok(`account switcher lists saved accounts (${tag})`, (await s.page.locator('.acct-row, [class*="acct-"]').count()) > 0 && s.errors.length === 0, s.errors.join('; '))
  await s.page.screenshot({ path: path.join(out, `switcher-${tag}.png`) })
  await s.page.close()
}
await browser.close(); server.close()
console.log(fails ? `${fails} browser check(s) failed` : 'All browser checks passed.')
process.exit(fails ? 1 : 0)
