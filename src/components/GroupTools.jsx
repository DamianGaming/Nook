import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { Modal } from './Modals.jsx'
import { confirmDialog, notify } from '../dialog.jsx'
import Icon from './Icon.jsx'
import { isMissingDb } from '../dbErrors.js'

export const TOOLS = [
  ['tasks', 'Tasks', 'check', 'A shared to-do list everyone in the group can tick off.'],
  ['notes', 'Notes', 'pin', 'A short board for things people should remember, like rules or links.'],
]
const fail = (e) => (isMissingDb(e.message) ? 'Run update_v62.sql in Supabase first.' : e.message)

/* The admin's switches, shown in group settings. Nothing appears for members until a tool is on. */
export function ToolSwitches({ group, onChanged }) {
  const [on, setOn] = useState(group.tools || [])
  const [busy, setBusy] = useState(false)
  const flip = async (id) => {
    const next = on.includes(id) ? on.filter((x) => x !== id) : [...on, id]
    setBusy(true)
    const { error } = await supabase.rpc('set_group_tools', { gid: group.id, t: next })
    setBusy(false)
    if (error) { notify({ kind: 'error', text: fail(error) }); return }
    setOn(next)
    onChanged?.()
  }
  return (
    <div className="tool-list">
      <p className="muted small">Tools are extras you add when your group needs them. Members get a Tools button once one is on.</p>
      {TOOLS.map(([id, label, icon, hint]) => (
        <label key={id} className="tool-row">
          <span className="tool-ic"><Icon name={icon} size={18} /></span>
          <span className="tool-text"><strong>{label}</strong><span className="muted tiny">{hint}</span></span>
          <input type="checkbox" role="switch" checked={on.includes(id)} disabled={busy} onChange={() => flip(id)} aria-label={label} />
        </label>
      ))}
    </div>
  )
}

/* What members see: one small window with a tab for each tool that is on. */
export default function GroupTools({ group, me, canManage, onClose }) {
  const tools = TOOLS.filter((t) => (group.tools || []).includes(t[0]))
  const [tab, setTab] = useState(tools[0]?.[0])
  const [items, setItems] = useState([])
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [loaded, setLoaded] = useState(false)
  const kind = tab === 'tasks' ? 'task' : 'note'

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('group_items').select('*').eq('group_id', group.id).order('created_at', { ascending: true }).limit(400)
    if (error) setErr(fail(error))
    else setItems(data || [])
    setLoaded(true)
  }, [group.id])
  useEffect(() => { load() }, [load])

  const add = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setErr('')
    const { error } = await supabase.rpc('item_add', { gid: group.id, k: kind, text_body: text })
    if (error) { setErr(fail(error)); return }
    setText('')
    load()
  }
  const tick = async (it) => {
    setItems((l) => l.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))
    const { error } = await supabase.rpc('item_set_done', { iid: it.id, d: !it.done })
    if (error) { setErr(fail(error)); load() }
  }
  const remove = async (it) => {
    if (!(await confirmDialog({ title: 'Remove this?', body: it.body.slice(0, 120), confirmLabel: 'Remove', danger: true }))) return
    const { error } = await supabase.rpc('item_delete', { iid: it.id })
    if (error) setErr(fail(error))
    else setItems((l) => l.filter((x) => x.id !== it.id))
  }

  const mine = items.filter((i) => i.kind === kind)
  return (
    <Modal title="Tools" onClose={onClose}>
      {tools.length === 0 ? <p className="muted">No tools are switched on for this group yet.</p> : (
        <div className="form">
          {tools.length > 1 && (
            <div className="seg" role="tablist" aria-label="Tools">
              {tools.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}
            </div>
          )}
          <ul className="item-list">
            {mine.map((it) => (
              <li key={it.id} className={it.done ? 'done' : ''}>
                {kind === 'task' && (
                  <button type="button" className="item-tick" role="checkbox" aria-checked={it.done} aria-label={it.done ? 'Mark not done' : 'Mark done'} onClick={() => tick(it)}>{it.done && <Icon name="check" size={12} />}</button>
                )}
                <span className="item-body">{it.body}</span>
                {(it.created_by === me?.id || canManage) && <button type="button" className="icon-btn" onClick={() => remove(it)} aria-label="Remove" title="Remove"><Icon name="trash" size={14} /></button>}
              </li>
            ))}
            {loaded && mine.length === 0 && <li className="item-empty muted small">{kind === 'task' ? 'Nothing to do yet.' : 'No notes yet.'}</li>}
          </ul>
          <form className="item-add" onSubmit={add}>
            <input value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={kind === 'task' ? 'Add a task' : 'Add a note'} aria-label={kind === 'task' ? 'New task' : 'New note'} />
            <button className="primary" disabled={!text.trim()}>Add</button>
          </form>
          {err && <p className="error">{err}</p>}
        </div>
      )}
    </Modal>
  )
}
