import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { notify, confirmDialog } from '../dialog.jsx'
import Icon from './Icon.jsx'
import { isMissingDb } from '../dbErrors.js'

const missing = (e) => (isMissingDb(e.message) ? 'Run update_v52.sql in Supabase first.' : e.message)
const urlFor = (token) => `${import.meta.env.VITE_SUPABASE_URL || 'https://YOUR-PROJECT.supabase.co'}/functions/v1/webhook/${token}`

/* The Webhooks tab in group settings: a webhook posts into one channel when something calls its address. */
export default function Webhooks({ group, channels }) {
  const [list, setList] = useState(null)
  const [name, setName] = useState('')
  const [channel, setChannel] = useState(channels[0]?.id || '')
  const [busy, setBusy] = useState(false)
  const [fresh, setFresh] = useState(null) // { name, url } shown once

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('webhook_list', { gid: group.id })
    if (error) { notify(missing(error), 'error'); setList([]); return }
    setList(data || [])
  }, [group.id])
  useEffect(() => { load() }, [load])

  async function create(e) {
    e.preventDefault()
    if (!name.trim() || !channel) return
    setBusy(true)
    const { data, error } = await supabase.rpc('create_webhook', { gid: group.id, channel, wname: name.trim() })
    setBusy(false)
    if (error) return notify(missing(error), 'error')
    setFresh({ name: name.trim(), url: urlFor(data.token) })
    setName('')
    load()
  }
  async function renew(w) {
    if (!(await confirmDialog({ title: 'Make a new URL?', body: `The old URL for "${w.name}" stops working straight away.`, confirmLabel: 'New URL' }))) return
    const { data, error } = await supabase.rpc('regenerate_webhook_token', { wid: w.id })
    if (error) return notify(missing(error), 'error')
    setFresh({ name: w.name, url: urlFor(data) })
  }
  async function remove(w) {
    if (!(await confirmDialog({ title: `Delete "${w.name}"?`, body: 'It stops posting. Messages it already sent stay.', confirmLabel: 'Delete', danger: true }))) return
    const { error } = await supabase.rpc('delete_webhook', { wid: w.id })
    if (error) return notify(missing(error), 'error')
    setFresh(null)
    load()
  }
  const copy = (text, what) => navigator.clipboard?.writeText(text).then(() => notify(`${what} copied.`), () => notify('Could not copy. Select it and copy by hand.', 'error'))

  if (!list) return <div className="muted small">Loading…</div>
  return (
    <>
      <div className="section">Webhooks</div>
      <p className="hint">A webhook lets another tool (a build server, a script, a feed) post into one channel. Paste its URL into the other tool, or send it a POST with some text. You can also send content, username, avatar_url and embeds (Discord-style cards) as JSON for a custom name and picture.  Anyone with the URL can post there, so keep it private.  Webhooks never appear in the member list.</p>

      {fresh && (
        <div className="wh-fresh" role="status">
          <strong>{fresh.name}</strong>
          <span className="muted tiny">This is the webhook URL. Copy it now, it is only shown once.</span>
          <code className="wh-code">{fresh.url}</code>
          <div className="row tight">
            <button type="button" className="primary small" onClick={() => copy(fresh.url, 'Webhook URL')}><Icon name="copy" size={13} /> Copy URL</button>
            <button type="button" className="ghost small" onClick={() => setFresh(null)}>Done</button>
          </div>
        </div>
      )}

      {list.length === 0 && !fresh && <div className="muted small wh-empty">No webhooks yet.</div>}
      {list.map((w) => (
        <div className="row between item wh-row" key={w.id}>
          <span className="wh-name"><Icon name="bell" size={15} /> <strong>{w.name}</strong> <span className="muted small">posts in #{w.channel_name}</span></span>
          <span className="row tight">
            <button type="button" className="ghost small" onClick={() => renew(w)}>New URL</button>
            <button type="button" className="icon-btn" onClick={() => remove(w)} aria-label={`Delete ${w.name}`}><Icon name="trash" size={14} /></button>
          </span>
        </div>
      ))}

      {list.length < 10 && (
        <form className="wh-form" onSubmit={create}>
          <label className="field"><span>Name</span><input value={name} maxLength={32} onChange={(e) => setName(e.target.value)} placeholder="For example: Build server" /></label>
          <label className="field"><span>Channel</span>
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              {channels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
            </select>
          </label>
          <button className="primary small" disabled={busy || !name.trim() || !channel}>{busy ? 'Creating…' : 'Create webhook'}</button>
        </form>
      )}
    </>
  )
}
