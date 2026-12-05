import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { confirmDialog, notify } from '../dialog.jsx'
import Icon from './Icon.jsx'

// People banned from a group, with a button to let them back in. Shown to people who manage members.
export default function Bans({ group }) {
  const [list, setList] = useState(null)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('group_ban_list', { gid: group.id })
    setList(error ? [] : data || [])
  }, [group.id])
  useEffect(() => { load() }, [load])
  async function unban(p) {
    if (!(await confirmDialog({ title: `Let ${p.display_name || p.username} back in?`, body: 'They can join again with an invite.', confirmLabel: 'Unban' }))) return
    const { error } = await supabase.rpc('unban_member', { gid: group.id, uid: p.user_id })
    if (error) return notify(error.message, 'error')
    notify('Unbanned.')
    load()
  }
  if (!list || !list.length) return null
  return (
    <>
      <div className="section">Banned ({list.length})</div>
      {list.map((p) => (
        <div key={p.user_id} className="row between item">
          <span className="ban-who"><b>{p.display_name || p.username}</b>{p.reason && <span className="muted tiny ellipsis">{p.reason}</span>}</span>
          <button type="button" className="ghost small" onClick={() => unban(p)}><Icon name="check" size={14} /> Unban</button>
        </div>
      ))}
    </>
  )
}
