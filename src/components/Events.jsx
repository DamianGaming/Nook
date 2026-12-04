import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { Modal } from './Modals.jsx'
import { confirmDialog, notify } from '../dialog.jsx'
import Icon from './Icon.jsx'
import { isMissingDb } from '../dbErrors.js'

const missing = (e) => (isMissingDb(e.message) ? 'Run update_v43.sql in Supabase first.' : e.message)

export function whenText(iso) {
  const d = new Date(iso)
  const mins = Math.round((d - Date.now()) / 60000)
  const day = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  let rel = ''
  if (mins <= 0 && mins > -180) rel = 'happening now'
  else if (mins > 0 && mins < 60) rel = `in ${mins} min`
  else if (mins >= 60 && mins < 1440) rel = `in ${Math.round(mins / 60)} h`
  return { text: `${day}, ${time}`, rel }
}

/* Loads a group's events and refreshes each minute. Returns [events, reload, failed]. */
export function useEvents(groupId, enabled = true) {
  const [events, setEvents] = useState([])
  const [failed, setFailed] = useState(false)
  const load = async () => {
    if (!groupId || !enabled) return
    const { data, error } = await supabase.rpc('group_events_list', { gid: groupId })
    setFailed(Boolean(error))
    setEvents(error ? [] : data || [])
  }
  useEffect(() => {
    setEvents([])
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [groupId, enabled]) // eslint-disable-line react-hooks/exhaustive-deps
  return [events, load, failed]
}

function localInput(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function NewEvent({ group, channels, onDone, onCancel }) {
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [when, setWhen] = useState(() => { const d = new Date(Date.now() + 86400000); d.setMinutes(0, 0, 0); return localInput(d) })
  const [channel, setChannel] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.rpc('create_event', { gid: group.id, etitle: title, edetails: details, estart: new Date(when).toISOString(), echannel: channel || null })
    setBusy(false)
    if (error) return notify(missing(error), 'error')
    onDone()
  }
  return (
    <form className="ev-form" onSubmit={save}>
      <label>Title<input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} required autoFocus placeholder="For example: Movie night" /></label>
      <label>Starts<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required /></label>
      <label>Where<select value={channel} onChange={(e) => setChannel(e.target.value)}>
        <option value="">No channel</option>
        {channels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
      </select></label>
      <label>Details<textarea rows={3} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Optional" /></label>
      <div className="row tight">
        <button className="primary" disabled={busy || !title.trim() || !when}>{busy ? 'Saving…' : 'Create event'}</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

/* The Events window for a group. */
export default function Events({ group, channels, canManage, me, onClose, onChanged }) {
  const [events, reload, failed] = useEvents(group.id)
  const [adding, setAdding] = useState(false)
  async function rsvp(ev, st) {
    const { error } = await supabase.rpc('rsvp_event', { eid: ev.id, st: ev.mine === st ? null : st })
    if (error) return notify(missing(error), 'error')
    await reload(); onChanged?.()
  }
  async function cancel(ev) {
    if (!(await confirmDialog({ title: `Cancel ${ev.title}?`, body: 'It is removed for everyone.', confirmLabel: 'Cancel event', danger: true }))) return
    const { error } = await supabase.rpc('cancel_event', { eid: ev.id })
    if (error) return notify(missing(error), 'error')
    await reload(); onChanged?.()
  }
  const chan = (id) => channels.find((c) => c.id === id)
  return (
    <Modal title={`Events in ${group.name}`} onClose={onClose}>
      <div className="form">
        {failed && <div className="error">Events need update_v43.sql to be run in Supabase.</div>}
        {adding
          ? <NewEvent group={group} channels={channels} onCancel={() => setAdding(false)} onDone={() => { setAdding(false); reload(); onChanged?.() }} />
          : canManage && <div className="row"><button type="button" className="primary" onClick={() => setAdding(true)}><Icon name="plus" size={15} /> New event</button></div>}
        {!failed && events.length === 0 && !adding && (
          <div className="ev-empty"><Icon name="clock" size={22} /><strong>No events coming up</strong><span className="muted small">{canManage ? 'Plan a movie night, a game session or a study hour.' : 'When someone plans something, it shows up here.'}</span></div>
        )}
        <ul className="ev-list">
          {events.map((ev) => {
            const w = whenText(ev.starts_at)
            const ch = chan(ev.channel_id)
            return (
              <li key={ev.id} className="ev">
                <div className="ev-head">
                  <strong>{ev.title}</strong>
                  {w.rel && <span className={`ev-rel${w.rel === 'happening now' ? ' live' : ''}`}>{w.rel}</span>}
                </div>
                <div className="muted small">{w.text}{ch ? ` · #${ch.name}` : ''}</div>
                {ev.details && <p className="ev-details">{ev.details}</p>}
                <div className="ev-foot">
                  <span className="muted tiny">{Number(ev.going)} going{Number(ev.maybe) ? ` · ${Number(ev.maybe)} maybe` : ''}</span>
                  <span className="row tight">
                    <button type="button" className={`chip${ev.mine === 'going' ? ' on' : ''}`} aria-pressed={ev.mine === 'going'} onClick={() => rsvp(ev, 'going')}>Going</button>
                    <button type="button" className={`chip${ev.mine === 'maybe' ? ' on' : ''}`} aria-pressed={ev.mine === 'maybe'} onClick={() => rsvp(ev, 'maybe')}>Maybe</button>
                    {(canManage || ev.created_by === me?.id) && <button type="button" className="icon-btn danger" aria-label={`Cancel ${ev.title}`} onClick={() => cancel(ev)}><Icon name="x" size={14} /></button>}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </Modal>
  )
}
