import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { Modal } from './Modals.jsx'
import { decodeCustom } from '../emoji.js'
import { isMissingDb } from '../dbErrors.js'

const when = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/* Earlier versions of a group message, for the author and anyone who moderates the group. */
export default function EditHistory({ message, onClose }) {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    supabase.rpc('message_history', { mid: message.id }).then(({ data, error }) => (error ? setErr(isMissingDb(error.message) ? 'Run update_v49.sql in Supabase first.' : error.message) : setRows(data || [])))
  }, [message.id])
  return (
    <Modal title="Edit history" onClose={onClose}>
      <div className="form">
        {err && <div className="error">{err}</div>}
        {!err && rows === null && <div className="muted small">Loading…</div>}
        {rows && rows.length === 0 && <div className="muted small">Nothing earlier was saved. Only edits made after this was turned on are kept, up to the last 10.</div>}
        <ul className="eh-list">
          <li className="eh now"><span className="muted tiny">Now{message.edited_at ? ` · ${when(message.edited_at)}` : ''}</span><span className="eh-text">{decodeCustom(message.content || '')}</span></li>
          {(rows || []).map((r, i) => (
            <li key={i} className="eh"><span className="muted tiny">Before the edit at {when(r.edited_at)}</span><span className="eh-text">{decodeCustom(r.content)}</span></li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
