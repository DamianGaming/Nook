import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase.js'
import { Modal } from './Modals.jsx'
import { confirmDialog, notify } from '../dialog.jsx'
import Icon from './Icon.jsx'
import { isMissingDb } from '../dbErrors.js'

const fmt = (d) => new Date(d).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const pad = (n) => String(n).padStart(2, '0')
const toInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const missing = (e) => (isMissingDb(e.message) ? 'Run update_v58.sql in Supabase first.' : e.message)

export function quickTimes() {
  const now = new Date()
  const at = (days, h) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d }
  const hour = new Date(now.getTime() + 3600000)
  const tonight = at(0, 20)
  const monday = at(((8 - now.getDay()) % 7) || 7, 9)
  return [['In 1 hour', hour], tonight > now ? ['This evening, 8:00', tonight] : null, ['Tomorrow, 9:00', at(1, 9)], ['Monday, 9:00', monday]].filter(Boolean)
}

/* Schedule the message in the box, and see or change everything you have scheduled. */
export default function Scheduled({ target, text, me, onScheduled, onClose }) {
  const [tab, setTab] = useState(text.trim() ? 'new' : 'queue')
  const [pick, setPick] = useState(null)
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const [list, setList] = useState(null)
  const [editing, setEditing] = useState(null)
  const times = useMemo(quickTimes, [])
  async function load() {
    const { data, error } = await supabase.from('scheduled_messages').select('id, content, send_at, error, channel_id, dm_id, channels(name)').eq('author_id', me.id).order('send_at')
    if (error) { notify(missing(error), 'error'); setList([]); return }
    setList(data || [])
  }
  useEffect(() => { load() }, [])
  const when = custom ? new Date(custom) : pick
  const valid = when instanceof Date && !Number.isNaN(+when) && +when > Date.now() + 30000 && +when < Date.now() + 89 * 86400000

  async function schedule() {
    if (!valid || busy) return
    setBusy(true)
    const { error } = await supabase.rpc('schedule_message', { channel: target.channel_id || null, dm: target.dm_id || null, body: text, at: when.toISOString() })
    setBusy(false)
    if (error) return notify(missing(error), 'error')
    notify(`Scheduled for ${fmt(when)}.`)
    onScheduled()
  }
  async function cancel(r) {
    if (!(await confirmDialog({ title: 'Cancel this message?', body: 'It will not be sent.', confirmLabel: 'Cancel message', danger: true }))) return
    const { error } = await supabase.rpc('cancel_scheduled', { sid: r.id })
    if (error) return notify(missing(error), 'error')
    load()
  }
  async function saveEdit() {
    const { error } = await supabase.rpc('update_scheduled', { sid: editing.id, body: editing.content, at: new Date(editing.when).toISOString() })
    if (error) return notify(missing(error), 'error')
    setEditing(null); load()
  }
  const pending = list?.length || 0

  return (
    <Modal title="Scheduled messages" onClose={onClose}>
      <div className="form">
        <div className="seg" role="tablist" aria-label="Scheduled messages">
          <button type="button" role="tab" aria-selected={tab === 'new'} className={tab === 'new' ? 'on' : ''} onClick={() => setTab('new')}>Schedule this</button>
          <button type="button" role="tab" aria-selected={tab === 'queue'} className={tab === 'queue' ? 'on' : ''} onClick={() => setTab('queue')}>Waiting{pending ? ` (${pending})` : ''}</button>
        </div>
        {tab === 'new' && (
          <>
            {text.trim()
              ? <div className="sch-preview"><span className="muted tiny">Message</span><p>{text}</p></div>
              : <p className="hint">Type a message in the box first, then open this again to choose when it sends.</p>}
            <div className="tpl-grid" role="radiogroup" aria-label="When to send">
              {times.map(([label, d]) => (
                <button key={label} type="button" role="radio" aria-checked={!custom && pick === d} className={`tpl${!custom && pick === d ? ' on' : ''}`} onClick={() => { setPick(d); setCustom('') }} disabled={!text.trim()}>
                  <strong>{label}</strong><span className="muted tiny">{fmt(d)}</span>
                </button>
              ))}
            </div>
            <label>Or pick a time
              <input type="datetime-local" value={custom} min={toInput(new Date())} onChange={(e) => setCustom(e.target.value)} disabled={!text.trim()} />
            </label>
            <div className="row tight">
              <button type="button" className="primary" disabled={!valid || busy || !text.trim()} onClick={schedule}><Icon name="clock" size={15} /> {busy ? 'Scheduling…' : valid ? `Send ${fmt(when)}` : 'Schedule'}</button>
              <button type="button" className="ghost" onClick={onClose}>Close</button>
            </div>
          </>
        )}
        {tab === 'queue' && (
          <>
            {list === null && <p className="muted small">Loading…</p>}
            {list?.length === 0 && <div className="sch-empty"><Icon name="clock" size={20} /><span className="muted small">Nothing is waiting. Messages you schedule show up here until they send.</span></div>}
            <ul className="sch-list">
              {(list || []).map((r) => (
                <li key={r.id} className={r.error ? 'bad' : ''}>
                  {editing?.id === r.id ? (
                    <div className="form">
                      <textarea rows={3} maxLength={4000} value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })} />
                      <input type="datetime-local" value={editing.when} min={toInput(new Date())} onChange={(e) => setEditing({ ...editing, when: e.target.value })} />
                      <div className="row tight"><button type="button" className="primary small" onClick={saveEdit}>Save</button><button type="button" className="ghost small" onClick={() => setEditing(null)}>Cancel</button></div>
                    </div>
                  ) : (
                    <>
                      <div className="sch-top"><strong>{r.channel_id ? `#${r.channels?.name || 'channel'}` : 'Direct message'}</strong><span className="muted tiny">{r.error ? 'Could not send' : fmt(r.send_at)}</span></div>
                      <p>{r.content}</p>
                      {r.error && <p className="sch-err">{r.error}</p>}
                      <div className="row tight">
                        <button type="button" className="ghost small" onClick={() => setEditing({ id: r.id, content: r.content, when: toInput(new Date(Math.max(+new Date(r.send_at), Date.now() + 120000))) })}>{r.error ? 'Fix and retry' : 'Edit'}</button>
                        <button type="button" className="ghost small danger" onClick={() => cancel(r)}>Cancel</button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  )
}
