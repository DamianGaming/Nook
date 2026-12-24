import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase.js'
import { Modal } from './Modals.jsx'
import { notify } from '../dialog.jsx'
import Icon from './Icon.jsx'

/* Choose a channel to send a copy of a message to. Only channels in groups you belong to are listed. */
export default function Forward({ preview, from, me, onSend, onClose }) {
  const [channels, setChannels] = useState(null)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    supabase.from('channels').select('id, name, group_id, groups(name)').order('name').limit(500).then(({ data, error }) => {
      if (error) { notify(error.message, 'error'); setChannels([]); return }
      setChannels(data || [])
    })
  }, [])
  const shown = useMemo(() => (channels || []).filter((c) => `${c.groups?.name || ''} ${c.name}`.toLowerCase().includes(q.trim().toLowerCase())), [channels, q])
  async function pick(c) {
    setBusy(true)
    const err = await onSend(c)
    setBusy(false)
    if (err) return notify(/forwarded_from|schema cache|column/i.test(err) ? 'Forwarding needs update_v48.sql in Supabase.' : err, 'error')
    notify(`Forwarded to #${c.name}.`)
    onClose()
  }
  return (
    <Modal title="Forward message" onClose={onClose}>
      <div className="form">
        <div className="fwd-preview"><span className="muted tiny">From {from}</span><span className="fwd-text">{preview || 'Attachment'}</span></div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a channel or group" aria-label="Find a channel or group" autoFocus />
        {channels === null && <div className="muted small">Loading…</div>}
        {channels && shown.length === 0 && <div className="muted small">No channels found.</div>}
        <ul className="fwd-list">
          {shown.slice(0, 60).map((c) => (
            <li key={c.id}><button type="button" className="fwd-row" disabled={busy} onClick={() => pick(c)}><Icon name="hash" size={15} /><span>{c.name}</span><span className="muted tiny">{c.groups?.name}</span></button></li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
