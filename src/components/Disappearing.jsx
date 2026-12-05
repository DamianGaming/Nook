import { useState } from 'react'
import { supabase } from '../supabase.js'
import { Modal } from './Modals.jsx'
import { notify } from '../dialog.jsx'
import { isMissingDb } from '../dbErrors.js'

export const TTL_CHOICES = [[null, 'Off', 'Messages stay until someone deletes them.'], [3600, '1 hour', 'Messages vanish an hour after they are sent.'], [86400, '1 day', 'Messages vanish a day after they are sent.'], [604800, '1 week', 'Messages vanish a week after they are sent.']]
export const ttlLabel = (s) => (TTL_CHOICES.find(([v]) => v === (s ?? null)) || TTL_CHOICES[0])[1]

/* Choose how long new messages in this chat last. Only affects messages sent after the change. */
export default function Disappearing({ kind, id, current, onClose, onChanged }) {
  const [value, setValue] = useState(current ?? null)
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    const { error } = await supabase.rpc('set_disappearing', { kind, tid: id, seconds: value })
    setBusy(false)
    if (error) return notify(isMissingDb(error.message) ? 'Run update_v47.sql in Supabase first.' : error.message, 'error')
    onChanged(value)
    notify(value ? `New messages will disappear after ${ttlLabel(value)}.` : 'Disappearing messages are off.')
    onClose()
  }
  return (
    <Modal title="Disappearing messages" onClose={onClose}>
      <div className="form">
        <p className="hint">New messages in this chat are deleted after the time you choose. Messages already sent are not changed. People can still copy or screenshot a message before it goes, and pictures and files may stay in storage.</p>
        <div className="tpl-grid" role="radiogroup" aria-label="How long messages last">
          {TTL_CHOICES.map(([v, label, hint]) => (
            <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={`tpl${value === v ? ' on' : ''}`} onClick={() => setValue(v)}>
              <strong>{label}</strong><span className="muted tiny">{hint}</span>
            </button>
          ))}
        </div>
        <button className="primary" onClick={save} disabled={busy || value === (current ?? null)}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </Modal>
  )
}
