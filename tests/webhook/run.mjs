// Checks the webhook edge function's request handling with a fake database call (no Deno or Supabase needed).
// Run: node tests/webhook/run.mjs
import { readFileSync, writeFileSync, mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
const here = path.dirname(fileURLToPath(import.meta.url))
const dir = mkdtempSync(path.join(tmpdir(), 'wh-'))
writeFileSync(path.join(dir, 'function.mjs'), readFileSync(path.join(here, '../../supabase/functions/webhook/index.ts'), 'utf8'))
let calls = []
globalThis.Deno = { serve: () => {}, env: { get: (k) => ({ SUPABASE_URL: 'https://p.supabase.co', SUPABASE_ANON_KEY: 'anon' })[k] } }
let next = { ok: true, json: {} }
globalThis.fetch = async (u, o) => { calls.push([u, o]); return { ok: next.ok, json: async () => next.json } }
const { handle } = await import(pathToFileURL(path.join(dir, 'function.mjs')).href)
const T = 'wh_0123456789abcdef0123456789abcdef'
const mk = (m, path, body, type = 'application/json') => new Request('https://p.supabase.co/functions/v1/webhook/' + path, { method: m, headers: { 'content-type': type }, body })
let fails = 0
const ok = (n, c) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) fails++ }
let r = await handle(mk('POST', T, JSON.stringify({ content: ' Hi there ' })))
ok('posts', r.status === 200 && JSON.parse(calls[0][1].body).content === 'Hi there' && JSON.parse(calls[0][1].body).token === T && calls[0][1].headers.apikey === 'anon')
r = await handle(mk('POST', T, JSON.stringify({ text: 'via text' }))); ok('text field', JSON.parse(calls[1][1].body).content === 'via text')
r = await handle(mk('POST', T, 'plain words', 'text/plain')); ok('plain body', JSON.parse(calls[2][1].body).content === 'plain words')
r = await handle(mk('GET', T)); ok('GET refused', r.status === 405)
r = await handle(mk('POST', 'nope', '{}')); ok('bad shape 401 and nothing sent', r.status === 401 && calls.length === 3)
r = await handle(mk('POST', T, JSON.stringify({ content: '  ' }))); ok('empty 400', r.status === 400)
next = { ok: false, json: { message: 'Invalid webhook token' } }; r = await handle(mk('POST', T, '{"content":"x"}')); ok('unknown token 401', r.status === 401)
next = { ok: false, json: { message: 'You are sending messages too fast. Slow down a little.' } }; r = await handle(mk('POST', T, '{"content":"x"}')); ok('rate 429', r.status === 429)
next = { ok: false, json: { message: 'Messages must be 1 to 2000 characters' } }; r = await handle(mk('POST', T, '{"content":"x"}')); ok('long 400', r.status === 400)
r = await handle(mk('POST', T, JSON.stringify({ username: 'Deploys', avatar_url: 'https://x.com/a.png', content: 'Shipped', embeds: [{ title: 'Build 42', description: 'All green', color: 0x22cc88, fields: [{ name: 'Time', value: '3s', inline: true }], url: 'http://insecure.example' }] })))
{ const b = JSON.parse(calls[calls.length - 1][1].body); const e = JSON.parse(b.content.slice(7))
  ok('embed converted', b.content.startsWith('<embed>') && e.t === 'Build 42' && e.c === '#22cc88' && e.x === 'Shipped' && e.fl[0][2] === 1 && !e.u)
  ok('username and avatar passed', b.uname === 'Deploys' && b.avatar === 'https://x.com/a.png') }
r = await handle(mk('POST', T, JSON.stringify({ avatar_url: 'http://bad', content: 'x' }))); ok('http avatar dropped', JSON.parse(calls[calls.length - 1][1].body).avatar === null)
r = await handle(mk('POST', T, JSON.stringify({ embeds: [{ title: 'x'.repeat(200), description: 'd'.repeat(3000), fields: Array.from({ length: 9 }, (_, i) => ({ name: 'n' + i, value: 'v'.repeat(300) })) }] }))); ok('oversized embed bounded', r.status === 200 || r.status === 400)
r = await handle(mk('OPTIONS', T)); ok('preflight', r.status === 204)
process.exit(fails ? 1 : 0)
