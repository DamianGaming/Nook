import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from './supabase.js'
import { inline } from './markdown.jsx'
import { GroupIcon } from './components/Avatar.jsx'
import { notify } from './dialog.jsx'
import { parsePoll } from './poll.js'
import { EMBED_MAX } from './limits.js'
import Icon from './components/Icon.jsx'

/* ───────── Embeds people compose themselves ─────────
   Stored inside the message text as  <embed>{json}  (so they work in DMs and stay encrypted there).
   t title · u title link · d description (formatting works) · c colour · i image · th small picture · f footer · fl fields [[name, value], ...] */
export const EMBED_PREFIX = '<embed>'
export { EMBED_MAX }
export const EMBED_FIELDS = 12
export const EMBED_LINKS = 10
const https = (u) => typeof u === 'string' && /^https:\/\/[^\s]{3,300}$/.test(u)
export const asLink = (v) => { const t = String(v || '').trim(); return /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(t) && /^(www\.|[^/]+\/)|\.(com|net|org|gg|io|co|uk|dev|app)$/i.test(t) ? `https://${t}` : t.replace(/^http:\/\//i, 'https://') }
const clip = (s, n) => (typeof s === 'string' ? s.slice(0, n) : '')

// People can add everything a bot can except buttons that need a bot to answer: link buttons only (bl = [[label, https link], ...]).
export const EMBED_PAGES = 10
const hasText = (p) => !!(p && (p.t || p.d || p.i))

// The parts an embed and each of its extra cards share.
function core(e, pageAt) {
  const o = {}
  if (e.t) o.t = clip(e.t, 250)
  if (https(e.u)) o.u = e.u
  if (e.d) o.d = clip(e.d, 16000)
  if (/^#[0-9a-f]{6}$/i.test(e.c || '')) o.c = e.c
  if (https(e.i)) o.i = e.i
  // bl = [[label, link or note]] or [label, '', 'show' | 'post', card id]; dl options follow the same shape.
  const bt = (e.bl || []).filter((x) => x && x[0] && (x[2] ? pageAt(x[3]) : x[1])).slice(0, EMBED_LINKS).map((x) => {
    if (x[2]) return ['', clip(x[0], 40), 'secondary', '', 0, '', pageAt(x[3]), x[2] === 'post' ? 1 : 0]
    const to = asLink(x[1])
    return https(to) ? ['', clip(x[0], 40), 'link', to] : ['', clip(x[0], 40), 'secondary', '', 0, clip(x[1], 4000)]
  })
  const dl = (e.dl || []).filter((z) => z && z.o && z.o.some((x) => x[0] && (x[2] ? pageAt(x[3]) : x[1]))).slice(0, 1)
    .map((z) => ({ id: 'info', ph: clip(z.ph, 60), o: z.o.filter((x) => x[0] && (x[2] ? pageAt(x[3]) : x[1])).slice(0, 25).map((x, i) => (x[2]
      ? [clip(x[0], 60), String(i), '', 0, '', pageAt(x[3]), x[2] === 'post' ? 1 : 0]
      : [clip(x[0], 60), String(i), '', 0, clip(asLink(x[1]), 4000)])) }))
  if (dl.length) o.sl = dl[0]
  if (bt.length) o.bt = bt
  return o
}

export function encodeEmbed(e) {
  // Extra cards are only kept when they have something on them; buttons point at them by their place in that list.
  const pages = (e.pg || []).filter(hasText).slice(0, EMBED_PAGES)
  const pageAt = (id) => pages.findIndex((p) => p.id === id) + 1
  const o = core(e, pageAt)
  if (e.x) o.x = clip(e.x, 4000)
  if (e.an) { o.a = { n: clip(e.an, 60) }; if (https(e.ai)) o.a.i = e.ai; if (https(e.au)) o.a.u = e.au }
  if (https(e.th)) o.th = e.th
  if (e.f) o.f = clip(e.f, 200)
  if (https(e.fi)) o.fi = e.fi
  if (e.ts) o.ts = new Date().toISOString()
  const fl = (e.fl || []).filter((x) => x && x[0] && x[1]).slice(0, EMBED_FIELDS).map((x) => (x[2] ? [clip(x[0], 100), clip(x[1], 2000), 1] : [clip(x[0], 100), clip(x[1], 2000)]))
  if (fl.length) o.fl = fl
  if (pages.length) o.pg = pages.map((p) => core(p, pageAt))
  return EMBED_PREFIX + JSON.stringify(o)
}

// An extra card posted into the chat by whoever pressed for it. It keeps the other cards so its buttons still work,
// and mentions are switched off so nobody can be made to ping people with someone else's words.
const quiet = (t) => (typeof t === 'string' ? t.replace(/(^|[^\w/.])@(?=\w)/g, '$1@\u200b') : t)
export function postedPage(raw, i) {
  const p = raw?.pg?.[i]
  if (!p) return null
  const hush = (c) => ({ ...c, ...(c.t ? { t: quiet(c.t) } : {}), ...(c.d ? { d: quiet(c.d) } : {}) })
  const out = EMBED_PREFIX + JSON.stringify({ ...hush(p), pg: raw.pg.map(hush) })
  if (out.length <= EMBED_MAX) return out
  const alone = EMBED_PREFIX + JSON.stringify(hush(p))
  return alone.length <= EMBED_MAX ? alone : null
}

// Bots may also send: x text above the card · a author {n name, i picture, u link} · fi footer picture · ts time ·
// fl fields [[name, value, inline?]] (up to 6) · bt buttons [[id, label, style, link?]] · sl dropdown {id, ph, o: [[label, value, hint?]]}
const STYLES = ['primary', 'secondary', 'success', 'danger', 'link']
const cid = (x) => typeof x === 'string' && /^[A-Za-z0-9_:.-]{1,64}$/.test(x)
const pageNo = (n) => (Number.isInteger(n) && n >= 1 && n <= EMBED_PAGES ? n : 0)
function read(o) {
    const a = o.a && typeof o.a === 'object' ? { n: clip(o.a.n, 60), i: https(o.a.i) ? o.a.i : '', u: https(o.a.u) ? o.a.u : '' } : null
    const bt = Array.isArray(o.bt) ? o.bt.filter((x) => Array.isArray(x) && x[1] && (cid(x[0]) || https(x[3]) || x[5] || x[6])).slice(0, 10).map((x) => ({ id: cid(x[0]) ? x[0] : '', label: clip(x[1], 40), style: STYLES.includes(x[2]) ? x[2] : 'secondary', url: https(x[3]) ? x[3] : '', off: x[4] === 1, note: typeof x[5] === 'string' ? clip(x[5], 4000) : '', page: pageNo(x[6]), post: x[7] === 1 })) : []
    const one = (z) => (z && cid(z.id) && Array.isArray(z.o)
      ? { id: z.id, ph: clip(z.ph, 60), min: Math.max(0, Math.min(25, Number(z.mn) || 0)), max: Math.max(1, Math.min(25, Number(z.mx) || 1)), off: z.off === 1, o: z.o.filter((x) => Array.isArray(x) && x[0] && x[1]).slice(0, 25).map((x) => [clip(x[0], 60), clip(x[1], 100), clip(x[2], 80), x[3] ? 1 : 0, typeof x[4] === 'string' ? clip(x[4], 4000) : '', pageNo(x[5]), x[6] ? 1 : 0]) }
      : null)
    const sls = [o.sl, ...(Array.isArray(o.ss) ? o.ss : [])].map(one).filter((z) => z && z.o.length).slice(0, 4)
    let ts = ''
    if (typeof o.ts === 'string' && !Number.isNaN(Date.parse(o.ts))) ts = new Date(o.ts).toISOString()
    return {
      x: clip(o.x, 4000), a, t: clip(o.t, 250), u: https(o.u) ? o.u : '', d: clip(o.d, 16000), c: /^#[0-9a-f]{6}$/i.test(o.c || '') ? o.c : '', i: https(o.i) ? o.i : '', th: https(o.th) ? o.th : '', f: clip(o.f, 200), fi: https(o.fi) ? o.fi : '', ts,
      fl: Array.isArray(o.fl) ? o.fl.slice(0, EMBED_FIELDS).filter((x) => Array.isArray(x)).map((x) => [clip(x[0], 100), clip(x[1], 2000), x[2] ? 1 : 0]) : [],
      bt, sl: sls[0] || null, sls,
    }
}
export function parseEmbed(text) {
  if (typeof text !== 'string' || !text.startsWith(EMBED_PREFIX)) return null
  try {
    const o = JSON.parse(text.slice(EMBED_PREFIX.length))
    if (!o || typeof o !== 'object') return null
    const pg = Array.isArray(o.pg) ? o.pg.slice(0, EMBED_PAGES).map((p) => read(p && typeof p === 'object' ? p : {})) : []
    return { ...read(o), pg, raw: o }
  } catch { return null }
}

// A short plain-text version for places that cannot show the card (reply previews, search, notifications).
export const embedSummary = (text) => { const e = parseEmbed(text); return e ? (e.x ? e.x.slice(0, 80) : `Embed${e.t ? `: ${e.t}` : ''}`) : text }

// Any stored message as a short readable line, for notifications, inboxes and admin lists.
export function previewText(content) {
  const t = typeof content === 'string' ? content : ''
  if (t.startsWith(EMBED_PREFIX)) return parsePreview(t)
  const poll = parsePoll(t)
  if (poll) return `Poll: ${poll.q}`
  return t.replace(/<s:[0-9a-f-]{36}:([a-z0-9_]{2,32})>/g, 'Sticker :$1:').replace(/<e:[0-9a-f-]{36}:([a-z0-9_]{2,32})>/g, ':$1:')
}
const parsePreview = (t) => (parseEmbed(t) ? embedSummary(t) : 'Embed')

const hasCard = (e) => !!(e.a?.n || e.t || e.d || e.i || e.th || e.f || e.fl.length)

/* A dropdown that looks the same everywhere and opens over the message list (a native <select> closes whenever the chat re-renders). */
function Menu({ z, onPress, busy }) {
  const multi = z.max > 1
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState(() => z.o.filter((x) => x[3]).map((x) => x[1]).slice(0, z.max))
  const [act, setAct] = useState(0)
  const [pos, setPos] = useState(null)
  const btn = useRef(null)
  const list = useRef(null)
  const id = useRef('m' + Math.random().toString(36).slice(2, 8)).current
  const disabled = z.off || !onPress || busy
  const close = useCallback(() => setOpen(false), [])
  const place = useCallback(() => {
    if (!btn.current) return
    const r = btn.current.getBoundingClientRect()
    const room = window.innerHeight - r.bottom
    const h = Math.min(280, z.o.length * 44 + 8)
    const up = room < h + 12 && r.top > room
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 240) - 8)), width: Math.max(r.width, 240), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), maxHeight: Math.max(120, Math.min(280, up ? r.top - 16 : room - 16)) })
  }, [z.o.length])
  useLayoutEffect(() => { if (open) place() }, [open, place])
  useEffect(() => {
    if (!open) return
    const away = (e) => { if (!btn.current?.contains(e.target) && !list.current?.contains(e.target)) close() }
    const esc = (e) => { if (e.key === 'Escape') { close(); btn.current?.focus() } }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    // Follow the button when the chat moves (a new message arriving must not shut the menu).
    const moved = (e) => {
      if (list.current?.contains(e.target)) return
      const r = btn.current?.getBoundingClientRect()
      if (!r || r.bottom < 0 || r.top > window.innerHeight) close(); else place()
    }
    window.addEventListener('resize', moved); window.addEventListener('scroll', moved, true)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); window.removeEventListener('resize', moved); window.removeEventListener('scroll', moved, true) }
  }, [open, close, place])
  // Scroll only the menu itself; scrollIntoView would also move the conversation behind it.
  useEffect(() => {
    const box = list.current, el = open && box?.querySelector('[data-act="1"]')
    if (!el) return
    if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight
  }, [act, open, pos])
  const send = (vals) => { close(); onPress(z.id, vals) }
  const choose = (v) => {
    if (!multi) { setPick([v]); send([v]); return }
    setPick((p) => (p.includes(v) ? p.filter((x) => x !== v) : p.length < z.max ? [...p, v] : p))
  }
  const key = (e) => {
    if (disabled) return
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setAct(Math.max(0, z.o.findIndex((x) => pick.includes(x[1])))); setOpen(true); return }
    if (!open) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setAct((i) => (i + 1) % z.o.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((i) => (i - 1 + z.o.length) % z.o.length) }
    else if (e.key === 'Home') { e.preventDefault(); setAct(0) }
    else if (e.key === 'End') { e.preventDefault(); setAct(z.o.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(z.o[act][1]) }
    else if (e.key === 'Tab') close()
  }
  const chosen = z.o.filter((x) => pick.includes(x[1])).map((x) => x[0])
  const ready = pick.length >= Math.max(1, z.min)
  return (
    <div className="bot-menu">
      <button ref={btn} type="button" className={'bot-select' + (open ? ' open' : '') + (chosen.length ? ' has' : '')} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
        aria-label={z.ph || 'Choose an option'} onClick={() => { setAct(Math.max(0, z.o.findIndex((x) => pick.includes(x[1])))); setOpen((o) => !o) }} onKeyDown={key}>
        <span className="bot-select-text">{chosen.length ? chosen.join(', ') : (z.ph || 'Choose…')}</span>
        {busy ? <span className="bot-spin" aria-hidden="true" /> : <Icon name="chevron" size={16} />}
      </button>
      {open && pos && createPortal(
        <div ref={list} id={id} className="bot-pop" role="listbox" aria-multiselectable={multi || undefined} style={pos}>
          {z.o.map(([l, v, h], i) => {
            const on = pick.includes(v)
            return (
              <div key={v} role="option" aria-selected={on} data-act={i === act ? '1' : undefined} className={'bot-opt' + (on ? ' on' : '') + (i === act ? ' act' : '')}
                onMouseEnter={() => setAct(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(v)}>
                <span className="bot-opt-main"><b>{l}</b>{h && <small>{h}</small>}</span>
                {on && <Icon name="check" size={16} />}
              </div>
            )
          })}
          {multi && (
            <div className="bot-pop-foot">
              <span className="muted tiny">{pick.length} picked{z.min > 0 ? ` · at least ${z.min}` : ''} · up to {z.max}</span>
              <button type="button" className="primary small" disabled={!ready} onClick={() => send(pick)}>Send</button>
            </div>
          )}
        </div>, document.body)}
    </div>
  )
}

/* Buttons and dropdowns under a message. onPress(customId, pickedValues) is only given where pressing a bot button makes sense.
   go(card, post) opens one of the embed's extra cards. */
function Components({ e, onPress, go }) {
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null) // an answer only this person sees
  if (!e.bt.length && !e.sls?.length) return null
  const local = (z) => z.o.some((x) => x[4] || x[5])
  const show = (page, post) => { setNote(null); go(page - 1, post) }
  const pickLocal = (z) => (id, vals) => {
    const opt = z.o.find((x) => x[1] === vals[0])
    if (!opt) return
    if (opt[5]) return show(opt[5], !!opt[6])
    if (/^https:\/\//.test(opt[4])) window.open(opt[4], '_blank', 'noopener,noreferrer'); else setNote({ title: opt[0], text: opt[4] })
  }
  const press = async (id, picked) => {
    if (!onPress || busy) return
    setBusy(id)
    try { await onPress(id, picked) } finally { setTimeout(() => setBusy(null), 900) }
  }
  return (
    <div className="bot-ui">
      {e.sls?.map((z) => (local(z) ? <Menu key={z.id} z={z} onPress={pickLocal(z)} /> : <Menu key={z.id} z={z} busy={busy === z.id} onPress={onPress && press} />))}
      {e.bt.length > 0 && (
        <div className="bot-buttons">
          {e.bt.map((b, i) => (b.url
            ? <a key={i} className="bot-btn link" href={b.url} target="_blank" rel="noopener noreferrer nofollow">{b.label}<Icon name="external" size={13} /></a>
            : b.page ? <button key={i} type="button" className={`bot-btn ${b.style}`} onClick={() => show(b.page, b.post)}>{b.label}</button>
            : b.note ? <button key={i} type="button" className={`bot-btn ${b.style}`} onClick={() => setNote({ title: b.label, text: b.note })}>{b.label}</button>
            : <button key={i} type="button" className={`bot-btn ${b.style}`} disabled={b.off || !onPress || !!busy} aria-busy={busy === b.id} onClick={() => press(b.id)}>{busy === b.id && <span className="bot-spin" aria-hidden="true" />}{b.label}</button>))}
        </div>
      )}
      {note && (
        <div className="bot-note" role="status"><div><strong>{note.title}</strong><p>{note.text}</p></div><button type="button" className="icon-btn" aria-label="Close" onClick={() => setNote(null)}><Icon name="x" size={14} /></button></div>
      )}
    </div>
  )
}

/* onPost(content) sends an extra card as your own message. Leave it out where you cannot post. */
export function EmbedView({ e, ctx, onPress, onPost }) {
  const [open, setOpen] = useState(null) // { i, post }: the extra card being looked at
  const [posting, setPosting] = useState(false)
  const go = (i, post) => { if (e.pg?.[i]) setOpen({ i, post }) }
  const page = open && e.pg?.[open.i]
  const post = async () => {
    const out = postedPage(e.raw, open.i)
    if (!out) return notify('That card is too long to post.', 'error')
    setPosting(true)
    try { if (await onPost(out)) setOpen(null) } finally { setPosting(false) }
  }
  return (
    <>
      <Card e={e} ctx={ctx} />
      <Components e={e} onPress={onPress} go={go} />
      {page && (
        <div className="embed-reveal" role="region" aria-label={page.t || 'Embed'}>
          <div className="embed-reveal-head">
            <span className="muted tiny">{open.post ? 'Check it, then post it in this chat' : 'Only you can see this'}</span>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(null)}><Icon name="x" size={14} /></button>
          </div>
          <Card key={`c${open.i}`} e={page} ctx={ctx} />
          <Components key={open.i} e={page} go={go} />
          {open.post && (
            <div className="embed-reveal-foot">
              <button type="button" className="primary small" disabled={!onPost || posting} onClick={post}>{posting ? 'Posting…' : 'Post in chat'}</button>
              {!onPost && <span className="muted tiny">You cannot post here.</span>}
            </div>
          )}
        </div>
      )}
    </>
  )
}

function Card({ e, ctx }) {
  // Long descriptions start folded so one embed does not take over the chat.
  const long = e.d.length > 900 || e.d.split('\n').length > 14
  const [all, setAll] = useState(false)
  const when = e.ts ? new Date(e.ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''
  return (
    <>
      {e.x && <div className="msg-text">{inline(e.x, ctx, 'ex')}</div>}
      {hasCard(e) && (
        <div className="embed" style={{ '--embed': e.c || 'var(--accent)' }}>
          <div className="embed-main">
            {e.a?.n && (
              <div className="embed-author">
                {e.a.i && <img src={e.a.i} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
                {e.a.u ? <a href={e.a.u} target="_blank" rel="noopener noreferrer nofollow">{e.a.n}</a> : <span>{e.a.n}</span>}
              </div>
            )}
            {e.t && <div className="embed-title">{e.u ? <a href={e.u} target="_blank" rel="noopener noreferrer nofollow">{e.t}</a> : e.t}</div>}
            {e.d && <div className={'embed-desc' + (long && !all ? ' clamp' : '')}>{inline(e.d, ctx, 'ed')}</div>}
            {long && <button type="button" className="inline-link embed-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show less' : 'Show more'}</button>}
            {e.fl.length > 0 && (
              <div className="embed-fields">
                {e.fl.map(([n, v, inl], i) => <div key={i} className={inl ? 'inline' : ''}><strong>{inline(n, ctx, `fn${i}`)}</strong><span>{inline(v, ctx, `fv${i}`)}</span></div>)}
              </div>
            )}
            {e.i && <img className="embed-img" src={e.i} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
            {(e.f || when) && (
              <div className="embed-foot">
                {e.fi && <img src={e.fi} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
                <span>{[e.f, when].filter(Boolean).join(' · ')}</span>
              </div>
            )}
          </div>
          {e.th && <img className="embed-thumb" src={e.th} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
        </div>
      )}
    </>
  )
}

/* ───────── Group invite links ───────── */
const SITE = (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, '')
export const inviteUrl = (code) => `${SITE || location.origin}/?join=${code}`
const INVITE_RE = /https?:\/\/[^\s<>]+?[?&]join=([A-Za-z0-9]{6,40})(?![A-Za-z0-9])[^\s<>]*/g
export function inviteCodes(text) {
  if (!text || !text.includes('join=')) return []
  return [...new Set([...text.matchAll(INVITE_RE)].map((m) => m[1]))].slice(0, 2)
}
// Is the whole message just invite link(s)? Then the card replaces the link text.
export const onlyInvites = (text) => !!text && text.replace(INVITE_RE, '').trim() === ''

const cache = new Map()
export function InviteCard({ code, onJoined, compact }) {
  const [g, setG] = useState(cache.get(code) ?? undefined) // undefined loading, null invalid
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (cache.has(code)) return undefined
    let live = true
    supabase.rpc('invite_preview', { code }).then(({ data, error }) => {
      if (!live) return
      const row = error ? null : data?.[0] || null
      if (!error) cache.set(code, row)
      setG(row)
    })
    return () => { live = false }
  }, [code])

  async function join() {
    setBusy(true)
    const { data, error } = await supabase.rpc('join_group', { code })
    setBusy(false)
    if (error || !data) return notify(error?.message || 'That invite is no longer valid.', 'error')
    cache.delete(code)
    setG((x) => (x ? { ...x, is_member: true, members: Number(x.members) + 1 } : x))
    onJoined?.(data)
  }

  if (g === undefined) return <div className={`invite-card skel ${compact ? 'compact' : ''}`} aria-busy="true"><span className="skel-line" /></div>
  if (g === null) return <div className={`invite-card bad ${compact ? 'compact' : ''}`}><strong>Invite not valid</strong><span className="muted tiny">It may have expired or been replaced with a new code.</span></div>
  return (
    <div className={`invite-card ${compact ? 'compact' : ''}`} style={g.accent ? { '--invite': g.accent } : undefined}>
      {g.banner_url && <div className="invite-banner" style={{ backgroundImage: `url("${g.banner_url}")` }} />}
      <div className="invite-body">
        <span className="invite-label">You have been invited to join a group</span>
        <div className="invite-row">
          <GroupIcon group={{ name: g.name, icon_emoji: g.icon_emoji, icon_url: g.icon_url }} size={48} />
          <div className="invite-text">
            <strong className="ellipsis">{g.name}</strong>
            <span className="muted tiny">{Number(g.members).toLocaleString()} member{Number(g.members) === 1 ? '' : 's'}</span>
          </div>
          {g.is_member
            ? <button className="ghost" onClick={() => onJoined?.(g.group_id)}>Open</button>
            : <button className="primary" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join'}</button>}
        </div>
        {g.description && <p className="invite-desc">{g.description}</p>}
      </div>
    </div>
  )
}
