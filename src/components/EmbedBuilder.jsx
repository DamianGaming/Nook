import { useMemo, useState } from 'react'
import { Modal } from './Modals.jsx'
import { EmbedView, encodeEmbed, parseEmbed, EMBED_MAX, EMBED_FIELDS, EMBED_LINKS, EMBED_PAGES, asLink } from '../embeds.jsx'
import { ACCENTS } from './ColorPicker.jsx'
import Icon from './Icon.jsx'
import { notify } from '../dialog.jsx'

const COLORS = ['#6475f5', ...ACCENTS.slice(0, 9)]
const isUrl = (u) => /^https:\/\/\S{3,300}$/.test(u)

function Section({ title, hint, children, open = false }) {
  return (
    <details className="eb-section" open={open}>
      <summary><span>{title}</span>{hint && <span className="muted tiny">{hint}</span>}</summary>
      <div className="eb-body">{children}</div>
    </details>
  )
}

const uid = () => 'p' + Math.random().toString(36).slice(2, 8)
const pageName = (p, i) => `Card ${i + 1}${p.t ? `: ${p.t.slice(0, 30)}` : ''}`
const hasText = (p) => !!(p.t || p.d || p.i)
const used = (a) => !!(a[0] && (a[2] ? a[3] : a[1]))

/* One button or dropdown option: its text, then what pressing it does. row = [label, link or note, '' | 'show' | 'post', card id] */
function Action({ row, what, pages, onChange, onRemove, onNewPage }) {
  const [label, value, kind = '', target = ''] = row
  const missing = kind && !pages.some((p) => p.id === target)
  const pickKind = (k) => {
    if (!k) return onChange([label, value, '', ''])
    const to = missing || !target ? (pages[0]?.id || onNewPage()) : target
    onChange([label, value, k, to || ''])
  }
  return (
    <div className="eb-action">
      <input value={label} maxLength={what === 'Button' ? 40 : 60} placeholder={`${what} text`} aria-label={`${what} text`} onChange={(x) => onChange([x.target.value, value, kind, target])} />
      <button type="button" className="icon-btn" aria-label={`Remove ${what.toLowerCase()}`} onClick={onRemove}><Icon name="x" size={16} /></button>
      <select value={kind} aria-label={`What the ${what.toLowerCase()} does`} onChange={(x) => pickKind(x.target.value)}>
        <option value="">Link or note</option>
        <option value="show">Show a card privately</option>
        <option value="post">Post a card in chat</option>
      </select>
      {kind ? (
        <select value={missing ? '' : target} aria-label="Which card" onChange={(x) => onChange([label, value, kind, x.target.value === 'new' ? onNewPage() || target : x.target.value])}>
          {missing && <option value="">Pick a card</option>}
          {pages.map((p, i) => <option key={p.id} value={p.id}>{pageName(p, i)}</option>)}
          {pages.length < EMBED_PAGES && <option value="new">New card</option>}
        </select>
      ) : <input value={value} maxLength={4000} placeholder="https://… or a note" aria-label={`${what} link or note`} onChange={(x) => onChange([label, x.target.value, kind, target])} />}
    </div>
  )
}

/* The buttons and the dropdown of one card (the main embed or an extra one). */
function Actions({ card, pages, onChange, onNewPage }) {
  const dl = card.dl[0]
  const setBl = (bl) => onChange((c) => ({ ...c, bl: typeof bl === 'function' ? bl(c.bl) : bl }))
  const setDl = (f) => onChange((c) => ({ ...c, dl: [f(c.dl[0])] }))
  return (
    <>
      <Section title="Buttons" hint={`up to ${EMBED_LINKS}`} open={card.bl.length > 0}>
        {card.bl.map((b, i) => <Action key={i} row={b} what="Button" pages={pages} onNewPage={onNewPage} onChange={(r) => setBl((l) => l.map((x, n) => (n === i ? r : x)))} onRemove={() => setBl((l) => l.filter((_, n) => n !== i))} />)}
        {card.bl.length < EMBED_LINKS && <button type="button" className="ghost small" onClick={() => setBl((l) => [...l, ['', '', '', '']])}><Icon name="plus" size={14} /> Add a button</button>}
      </Section>
      <Section title="Dropdown" hint="a menu of choices" open={dl.o.length > 0}>
        <input value={dl.ph} maxLength={60} placeholder="Placeholder, e.g. Pick a topic" aria-label="Dropdown placeholder" onChange={(x) => setDl((d) => ({ ...d, ph: x.target.value }))} />
        {dl.o.map((o, i) => <Action key={i} row={o} what="Option" pages={pages} onNewPage={onNewPage} onChange={(r) => setDl((d) => ({ ...d, o: d.o.map((x, n) => (n === i ? r : x)) }))} onRemove={() => setDl((d) => ({ ...d, o: d.o.filter((_, n) => n !== i) }))} />)}
        {dl.o.length < 25 && <button type="button" className="ghost small" onClick={() => setDl((d) => ({ ...d, o: [...d.o, ['', '', '', '']] }))}><Icon name="plus" size={14} /> Add an option</button>}
      </Section>
    </>
  )
}

export default function EmbedBuilder({ onSend, onClose }) {
  const [e, setE] = useState({ x: '', an: '', ai: '', au: '', t: '', u: '', d: '', c: '#6475f5', i: '', th: '', f: '', fi: '', ts: false, fl: [], bl: [], dl: [{ ph: '', o: [] }], pg: [] })
  const set = (k, v) => setE((x) => ({ ...x, [k]: v }))
  const encoded = useMemo(() => encodeEmbed(e), [e])
  const view = useMemo(() => parseEmbed(encoded), [encoded])
  const cards = [e, ...e.pg]
  const actions = cards.flatMap((c) => [...c.bl, ...c.dl[0].o])
  const empty = !e.x && !e.an && !e.t && !e.d && !e.i && !e.f && !e.fl.some((x) => x[0] && x[1]) && !actions.some(used)
  const tooLong = encoded.length > EMBED_MAX
  const badLink = ['u', 'i', 'th', 'ai', 'au', 'fi'].some((k) => e[k] && !isUrl(e[k])) || e.pg.some((p) => p.i && !isUrl(p.i)) || actions.some((a) => !a[2] && /^https?:/i.test(a[1]) && !isUrl(a[1]))
  const emptyCard = actions.some((a) => a[0] && a[2] && !e.pg.some((p) => p.id === a[3] && hasText(p)))
  const bad = badLink || emptyCard
  const newPage = () => {
    if (e.pg.length >= EMBED_PAGES) return ''
    const id = uid()
    setE((x) => ({ ...x, pg: [...x.pg, { id, t: '', d: '', i: '', c: x.c, bl: [], dl: [{ ph: '', o: [] }] }] }))
    return id
  }
  const setPage = (id, f) => setE((x) => ({ ...x, pg: x.pg.map((p) => (p.id === id ? f(p) : p)) }))
  const setList = (key, i, j, v) => setE((x) => ({ ...x, [key]: x[key].map((f, n) => (n === i ? f.map((c, m) => (m === j ? v : c)) : f)) }))
  const drop = (key, i) => setE((x) => ({ ...x, [key]: x[key].filter((_, n) => n !== i) }))
  const url = (k, label, ph) => <label>{label}<input value={e[k]} onBlur={() => e[k] && set(k, asLink(e[k]))} onChange={(x) => set(k, x.target.value)} placeholder={ph || 'https://…'} inputMode="url" /></label>

  return (
    <Modal title="Build an embed" onClose={onClose} wide>
      <div className="embed-builder">
        <div className="form embed-form">
          <label>Title<input value={e.t} maxLength={250} onChange={(x) => set('t', x.target.value)} placeholder="Big headline" autoFocus /></label>
          <label>Description<textarea rows={4} value={e.d} maxLength={16000} onChange={(x) => set('d', x.target.value)} placeholder="Supports **bold**, *italic*, ||spoilers||, [links](https://example.com) and more" /></label>
          <div className="eb-colors" role="radiogroup" aria-label="Side colour">
            {COLORS.map((c) => <button type="button" key={c} role="radio" aria-checked={e.c === c} className="swatch" style={{ background: c }} aria-label={c} onClick={() => set('c', c)} />)}
          </div>

          <Actions card={e} pages={e.pg} onChange={(f) => setE(f)} onNewPage={newPage} />

          <Section title="Extra cards" hint="for buttons to open" open={e.pg.length > 0}>
            {e.pg.map((p, i) => (
              <div className="eb-card" key={p.id}>
                <div className="eb-card-head"><strong>{pageName(p, i)}</strong><button type="button" className="icon-btn" aria-label={`Remove card ${i + 1}`} onClick={() => setE((x) => ({ ...x, pg: x.pg.filter((q) => q.id !== p.id) }))}><Icon name="trash" size={15} /></button></div>
                <input value={p.t} maxLength={250} placeholder="Title" aria-label={`Card ${i + 1} title`} onChange={(x) => setPage(p.id, (q) => ({ ...q, t: x.target.value }))} />
                <textarea rows={3} value={p.d} maxLength={16000} placeholder="Description" aria-label={`Card ${i + 1} description`} onChange={(x) => setPage(p.id, (q) => ({ ...q, d: x.target.value }))} />
                <input value={p.i} placeholder="Image address, https://… (optional)" inputMode="url" aria-label={`Card ${i + 1} image`} onBlur={() => p.i && setPage(p.id, (q) => ({ ...q, i: asLink(q.i) }))} onChange={(x) => setPage(p.id, (q) => ({ ...q, i: x.target.value }))} />
                <Actions card={p} pages={e.pg} onChange={(f) => setPage(p.id, f)} onNewPage={newPage} />
              </div>
            ))}
            {e.pg.length < EMBED_PAGES && <button type="button" className="ghost small" onClick={newPage}><Icon name="plus" size={14} /> Add a card</button>}
            <p className="muted tiny">A posted card goes into the chat under the name of whoever pressed, after they have seen it.</p>
          </Section>

          <Section title="Fields" hint={`up to ${EMBED_FIELDS}`} open={e.fl.length > 0}>
            {e.fl.map((f, i) => (
              <div className="eb-field" key={i}>
                <div className="row nowrap">
                  <input value={f[0]} maxLength={100} placeholder="Name" onChange={(x) => setList('fl', i, 0, x.target.value)} aria-label={`Field ${i + 1} name`} />
                  <input value={f[1]} maxLength={2000} placeholder="Value" onChange={(x) => setList('fl', i, 1, x.target.value)} aria-label={`Field ${i + 1} value`} />
                  <button type="button" className="icon-btn" aria-label="Remove field" onClick={() => drop('fl', i)}><Icon name="x" size={16} /></button>
                </div>
                <label className="eb-inline"><input type="checkbox" checked={!!f[2]} onChange={(x) => setList('fl', i, 2, x.target.checked)} /> Show next to the other fields</label>
              </div>
            ))}
            {e.fl.length < EMBED_FIELDS && <button type="button" className="ghost small" onClick={() => setE((x) => ({ ...x, fl: [...x.fl, ['', '', false]] }))}><Icon name="plus" size={14} /> Add a field</button>}
          </Section>

          <Section title="Author and text above" open={!!(e.an || e.x)}>
            <label>Text above the card<input value={e.x} maxLength={4000} onChange={(x) => set('x', x.target.value)} placeholder="A normal message shown above the embed" /></label>
            <label>Author name<input value={e.an} maxLength={60} onChange={(x) => set('an', x.target.value)} placeholder="Small name at the top" /></label>
            {url('ai', 'Author picture')}
            {url('au', 'Author link')}
          </Section>

          <Section title="Pictures and links" hint="https only" open={!!(e.i || e.th || e.u)}>
            {url('i', 'Large image')}
            {url('th', 'Small picture (top right)')}
            {url('u', 'Make the title a link')}
          </Section>

          <Section title="Footer" open={!!(e.f || e.ts)}>
            <label>Footer text<input value={e.f} maxLength={200} onChange={(x) => set('f', x.target.value)} placeholder="Small text at the bottom" /></label>
            {url('fi', 'Footer picture')}
            <label className="eb-inline"><input type="checkbox" checked={e.ts} onChange={(x) => set('ts', x.target.checked)} /> Show the time it was sent</label>
          </Section>
          {badLink && <div className="error" role="alert">Links must start with https://</div>}
          {emptyCard && <div className="error" role="alert">A button or option points at an empty card. Give that card a title or description.</div>}
          <p className="muted tiny">Pictures load from the address you give, so only use ones you trust.</p>
          <p className={`tiny ${tooLong ? 'danger-text' : 'muted'}`} aria-live="polite">{encoded.length.toLocaleString()} of {EMBED_MAX.toLocaleString()} characters used{tooLong ? '. Shorten it to send.' : ''}</p>
        </div>
        <div className="embed-side">
          <div className="section">Preview</div>
          <div className="embed-preview">{!empty && view ? <EmbedView e={view} ctx={null} onPost={async () => { notify('This is a preview, so nothing was posted.'); return false }} /> : <span className="muted small">Fill something in to see it here.</span>}</div>
        </div>
      </div>
      <div className="modal-foot">
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="primary" disabled={empty || tooLong || bad} onClick={() => { onSend(encoded); onClose() }}>Send embed</button>
      </div>
    </Modal>
  )
}
