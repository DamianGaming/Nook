import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Icon from './components/Icon.jsx'

// In-app replacements for the browser's confirm(), prompt() and alert().
// confirmDialog() and promptDialog() return promises; notify() shows a small toast.
let dialog = null
let toasts = []
let seq = 0
const subs = new Set()
const emit = () => subs.forEach((f) => f())
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }

function open(spec) {
  return new Promise((resolve) => {
    if (dialog) dialog.resolve(spec.kind === 'prompt' ? null : false)
    dialog = { ...spec, resolve: (v) => { dialog = null; emit(); resolve(v) } }
    emit()
  })
}

// True while a question is on screen, so an app cannot cover or cancel someone else's.
export const dialogOpen = () => Boolean(dialog)
export const confirmDialog = (o) => open({ kind: 'confirm', confirmLabel: 'Confirm', ...(typeof o === 'string' ? { title: o } : o) })
export const REPORT_REASONS = [
  ['spam', 'Spam or scam'],
  ['harassment', 'Harassment or bullying'],
  ['hate', 'Hate or discrimination'],
  ['sexual', 'Sexual or adult content'],
  ['violence', 'Violence or threats'],
  ['selfharm', 'Self-harm'],
  ['childsafety', 'Child safety'],
  ['illegal', 'Illegal activity'],
  ['impersonation', 'Pretending to be someone'],
  ['copyright', 'Copyright'],
  ['other', 'Something else'],
]
export const reportDialog = (o) => open({ kind: 'report', confirmLabel: 'Send report', ...o })
export const promptDialog = (o) => open({ kind: 'prompt', confirmLabel: 'Save', value: '', ...o })

export function notify(message, kind = 'info', opts = {}) {
  const id = ++seq
  toasts = [...toasts.slice(-2), { id, message, kind, action: opts.action }]
  emit()
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); emit() }, opts.duration || (kind === 'error' ? 6000 : 3500))
}
const dismiss = (id) => { toasts = toasts.filter((t) => t.id !== id); emit() }

const snap = () => dialog
const snapToasts = () => toasts

function DialogView({ d }) {
  const [text, setText] = useState(d.value || '')
  const [cat, setCat] = useState('')
  const ref = useRef(null)
  // "careful" questions (raised by apps) never take the Enter key and wait a moment before they can be accepted,
  // so someone typing or mashing keys cannot agree by accident.
  const [wait, setWait] = useState(Boolean(d.careful))
  useEffect(() => { if (!d.careful) { ref.current?.focus(); return undefined } document.activeElement?.blur?.(); const t = setTimeout(() => setWait(false), 800); return () => clearTimeout(t) }, [d.careful])
  const cancel = () => d.resolve(d.kind === 'prompt' || d.kind === 'report' ? null : false)
  const ok = () => d.resolve(d.kind === 'prompt' ? text : d.kind === 'report' ? { category: cat, reason: text.trim() } : true)
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') cancel() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  return (
    <div className="overlay front" onMouseDown={(e) => { if (e.target === e.currentTarget) cancel() }}>
      <form className="modal confirm" role="dialog" aria-modal="true" aria-label={d.title} onSubmit={(e) => { e.preventDefault(); ok() }}>
        <div className="confirm-body">
          <h2>{d.title}</h2>
          {d.body && <p className="muted">{d.body}</p>}
          {d.kind === 'report' && (
            <>
              <div className="report-reasons" role="radiogroup" aria-label="Reason">
                {REPORT_REASONS.map(([id, label]) => (
                  <button type="button" key={id} role="radio" aria-checked={cat === id} className={`choice small ${cat === id ? 'on' : ''}`} onClick={() => setCat(id)}>{label}</button>
                ))}
              </div>
              <textarea className="report-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={3} placeholder="Add details (optional)" />
              <p className="muted tiny">Reports are private. If someone is in danger, contact your local emergency services.</p>
            </>
          )}
          {d.kind === 'prompt' && (
            d.multiline
              ? <textarea ref={ref} className="report-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={d.maxLength || 500} placeholder={d.placeholder || ''} />
              : <input ref={ref} value={text} onChange={(e) => setText(e.target.value)} maxLength={d.maxLength || 500} placeholder={d.placeholder || ''} />
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="ghost" onClick={cancel}>Cancel</button>
          <button
            type="submit"
            ref={d.kind === 'confirm' ? ref : null}
            className={d.danger ? 'danger-btn' : 'primary'}
            disabled={wait || (d.kind === 'prompt' && d.required && !text.trim()) || (d.kind === 'report' && !cat)}
          >{d.confirmLabel}</button>
        </div>
      </form>
    </div>
  )
}

export function DialogHost() {
  const d = useSyncExternalStore(subscribe, snap)
  const t = useSyncExternalStore(subscribe, snapToasts)
  return (
    <>
      {d && <DialogView key={d} d={d} />}
      <div className="toasts" aria-live="polite">
        {t.map((x) => (
          <div key={x.id} className={'toast-item ' + x.kind}>
            <Icon name={x.kind === 'error' ? 'alert' : 'check'} size={16} />
            <span>{x.message}</span>
            {x.action && <button className="toast-action" onClick={() => { x.action.onClick(); dismiss(x.id) }}>{x.action.label}</button>}
          </div>
        ))}
      </div>
    </>
  )
}

// The browser's own "Please fill out this field" bubbles are replaced by Nook's own notice.
// The form still refuses to submit; the first field with a problem gets focus.
let invalidTimer = null
export function installInAppValidation() {
  document.addEventListener('invalid', (e) => {
    e.preventDefault()
    const el = e.target
    clearTimeout(invalidTimer)
    invalidTimer = setTimeout(() => {
      const first = el.form?.querySelector(':invalid') || el
      try { first.focus() } catch { /* ignore */ }
      const label = first.getAttribute?.('aria-label') || first.closest?.('label')?.firstChild?.textContent?.trim() || first.placeholder || ''
      const why = first.validity?.valueMissing ? 'needs a value' : first.validity?.tooShort ? `needs at least ${first.minLength} characters` : first.validity?.typeMismatch ? 'does not look right' : 'is not valid'
      notify(label ? `${label} ${why}.` : `Please check this field: it ${why}.`, 'error')
    }, 0)
  }, true)
}
