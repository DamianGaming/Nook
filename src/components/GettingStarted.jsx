import { useState } from 'react'
import Icon from './Icon.jsx'

const KEY = 'nook.gettingStarted.dismissed'
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/* A short checklist for new accounts. It shows only while there is something left to do and can be dismissed for good. */
export default function GettingStarted({ steps }) {
  const [gone, setGone] = useState(read)
  const done = steps.filter((s) => s.done).length
  if (gone || done === steps.length) return null
  const dismiss = () => { try { localStorage.setItem(KEY, '1') } catch { /* ignore */ } setGone(true) }
  return (
    <section className="gs" aria-label="Getting started">
      <header><strong>Get set up</strong><span className="muted tiny">{done} of {steps.length}</span>
        <button type="button" className="icon-btn" onClick={dismiss} aria-label="Hide this checklist" title="Hide"><Icon name="x" size={15} /></button>
      </header>
      <div className="gs-bar" aria-hidden="true"><span style={{ transform: `scaleX(${done / steps.length})` }} /></div>
      <ul>
        {steps.map((s) => (
          <li key={s.id} className={s.done ? 'done' : ''}>
            <span className="gs-tick" aria-hidden="true">{s.done && <Icon name="check" size={12} />}</span>
            <span className="gs-text"><strong>{s.title}</strong><span className="muted tiny">{s.hint}</span></span>
            {!s.done && <button type="button" className="ghost small" onClick={s.onClick}>{s.cta}</button>}
          </li>
        ))}
      </ul>
    </section>
  )
}
