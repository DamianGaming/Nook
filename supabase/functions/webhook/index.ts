// Supabase Edge Function: webhook
// The address people paste into other tools:  https://<project>.supabase.co/functions/v1/webhook/<token>
// POST a JSON body like {"content": "Hello"} (or {"text": "Hello"}, or plain text) and it posts into the webhook's channel.
// Deploy with:  supabase functions deploy webhook --no-verify-jwt
// (SUPABASE_URL and SUPABASE_ANON_KEY are provided automatically. The token is the only secret; the database checks it.)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Discord-style embeds are accepted, so tools that already speak that format work as they are.
// Becomes the compact card Nook stores: t title, u link, d description, c colour, i image, th thumbnail, f footer, fl fields, a author, ts time.
const https = (u) => typeof u === 'string' && /^https:\/\/[^\s]{3,300}$/.test(u)
const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
export function toEmbed(e, text) {
  if (!e || typeof e !== 'object') return null
  const o = {}
  if (text) o.x = clip(text, 500)
  if (e.author?.name) { o.a = { n: clip(e.author.name, 60) }; if (https(e.author.icon_url)) o.a.i = e.author.icon_url; if (https(e.author.url)) o.a.u = e.author.url }
  if (e.title) o.t = clip(e.title, 120)
  if (https(e.url)) o.u = e.url
  if (e.description) o.d = clip(e.description, 1500)
  const col = typeof e.color === 'number' ? '#' + (e.color & 0xffffff).toString(16).padStart(6, '0') : e.color
  if (/^#[0-9a-f]{6}$/i.test(col || '')) o.c = col
  if (https(e.image?.url)) o.i = e.image.url
  if (https(e.thumbnail?.url)) o.th = e.thumbnail.url
  if (e.footer?.text) o.f = clip(e.footer.text, 80)
  if (e.timestamp && !Number.isNaN(Date.parse(e.timestamp))) o.ts = new Date(e.timestamp).toISOString()
  const fl = (Array.isArray(e.fields) ? e.fields : []).filter((f) => f && f.name && f.value).slice(0, 6).map((f) => (f.inline ? [clip(String(f.name), 40), clip(String(f.value), 200), 1] : [clip(String(f.name), 40), clip(String(f.value), 200)]))
  if (fl.length) o.fl = fl
  return Object.keys(o).filter((k) => k !== 'x').length ? '<embed>' + JSON.stringify(o) : null
}

export async function handle(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Send a POST request.' }, 405)

  const url = new URL(req.url)
  const token = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() || '')
  if (!/^wh_[a-z0-9]{16,80}$/.test(token)) return reply({ error: 'Invalid webhook address.' }, 401)

  let content = ''
  let uname = null
  let avatar = null
  const type = req.headers.get('content-type') || ''
  try {
    if (type.includes('application/json')) {
      const body = await req.json()
      content = typeof body === 'string' ? body : String(body?.content ?? body?.text ?? '')
      if (body && typeof body === 'object') {
        if (typeof body.username === 'string') uname = body.username.slice(0, 40)
        if (https(body.avatar_url)) avatar = body.avatar_url
        const card = Array.isArray(body.embeds) ? toEmbed(body.embeds[0], content.trim()) : null
        if (card) {
          if (card.length > 2000) return reply({ error: 'That embed is too large. Shorten the text or use fewer fields.' }, 400)
          content = card
        }
      }
    } else {
      content = await req.text()
    }
  } catch {
    return reply({ error: 'The body could not be read.' }, 400)
  }
  content = content.trim()
  if (!content) return reply({ error: 'Send some text in "content".' }, 400)

  const base = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_ANON_KEY')
  const res = await fetch(`${base}/rest/v1/rpc/webhook_post`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, content, uname, avatar }),
  })
  if (res.ok) return reply({ ok: true })
  const err = await res.json().catch(() => ({}))
  const msg = String(err?.message || '')
  if (/Invalid webhook token/i.test(msg)) return reply({ error: 'Invalid webhook address.' }, 401)
  if (/Slow down|Rate limit/i.test(msg)) return reply({ error: 'Too many messages. Try again in a moment.' }, 429)
  if (/1 to 2000/.test(msg)) return reply({ error: 'Messages must be 1 to 2000 characters.' }, 400)
  return reply({ error: 'Could not post.' }, 502)
}

Deno.serve(handle)
