import { previewText } from '../embeds.jsx'
import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { Modal } from './Modals.jsx'
import { Name } from '../cosmetics.jsx'
import Icon from './Icon.jsx'

const SEEN = 'nook-mentions-seen'
export const readSeen = () => { try { return Number(localStorage.getItem(SEEN)) || 0 } catch { return 0 } }
export const markMentionsSeen = () => { try { localStorage.setItem(SEEN, String(Date.now())) } catch { /* private mode */ } }

/* Recent messages that mention you. Returns [list, unreadCount, reload]. Refreshes every two minutes. */
export function useMentions(enabled = true) {
  const [list, setList] = useState([])
  const [seen, setSeen] = useState(readSeen)
  const load = async () => {
    if (!enabled) return
    const { data, error } = await supabase.rpc('my_mentions', { lim: 40 })
    setList(error ? [] : data || [])
  }
  useEffect(() => {
    load()
    const t = setInterval(load, 120000)
    return () => clearInterval(t)
  }, [enabled]) // eslint-disable-line react-hooks/exhaustive-deps
  const unread = list.filter((m) => new Date(m.created_at).getTime() > seen).length
  return [list, unread, load, () => { markMentionsSeen(); setSeen(Date.now()) }]
}

function ago(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`
  return `${Math.round(mins / 1440)} d ago`
}

/* The Mentions window: tap one to open the channel it was posted in. */
export default function MentionsInbox({ list, seenBefore, onOpen, onClose }) {
  const [onlyDirect, setOnlyDirect] = useState(false)
  const [authors, setAuthors] = useState({})
  useEffect(() => {
    const ids = [...new Set(list.map((m) => m.author_id))]
    if (ids.length === 0) return
    supabase.from('profiles').select('*').in('id', ids).then(({ data }) => setAuthors(Object.fromEntries((data || []).map((p) => [p.id, p]))))
  }, [list])
  const shown = onlyDirect ? list.filter((m) => m.direct) : list
  return (
    <Modal title="Mentions" onClose={onClose}>
      <div className="form">
        <label className="switch-row">
          <span>Only when you are named<span className="muted tiny">Hides @everyone and @here.</span></span>
          <input type="checkbox" className="switch" checked={onlyDirect} onChange={(e) => setOnlyDirect(e.target.checked)} />
        </label>
        {shown.length === 0 && (
          <div className="ev-empty"><Icon name="bell" size={22} /><strong>No mentions</strong><span className="muted small">When someone writes @you in one of your groups, it shows up here for 30 days.</span></div>
        )}
        <ul className="mi-list">
          {shown.map((m) => (
            <li key={m.id}>
              <button type="button" className={`mi${new Date(m.created_at).getTime() > seenBefore ? ' new' : ''}`} onClick={() => onOpen(m)}>
                <span className="mi-where">{m.group_name} · #{m.channel_name}<span className="muted tiny"> · {ago(m.created_at)}</span></span>
                <span className="mi-who"><Name profile={authors[m.author_id] || { username: 'someone' }} /></span>
                <span className="mi-text">{previewText(m.content)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
