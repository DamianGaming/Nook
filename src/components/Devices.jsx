import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { confirmDialog } from '../dialog.jsx'
import Icon from './Icon.jsx'
import { isMissingDb } from '../dbErrors.js'

// "Firefox on Windows" from a user-agent string. Good enough to recognise your own devices.
export function deviceName(ua = '') {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Electron\//.test(ua) ? 'Nook desktop' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} on ${os}` : browser
}
const isPhone = (ua = '') => /Android|iPhone|iPad/.test(ua)
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000)
  if (m < 2) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  return `${Math.round(m / 1440)} d ago`
}

/* Every device that is signed in to your account, with a button to sign one out. */
export default function Devices() {
  const [list, setList] = useState(null)
  const [err, setErr] = useState('')
  const load = async () => {
    const { data, error } = await supabase.rpc('my_sessions')
    if (error) { setErr(isMissingDb(error.message) ? 'Run update_v64.sql in Supabase to see your devices.' : error.message); setList([]) } else { setErr(''); setList(data || []) }
  }
  useEffect(() => { load() }, [])
  const end = async (s) => {
    if (!(await confirmDialog({ title: `Sign out ${deviceName(s.user_agent)}?`, body: 'That device will need to sign in again.', confirmLabel: 'Sign out', danger: true }))) return
    const { error } = await supabase.rpc('revoke_session', { sid: s.id })
    if (error) setErr(error.message); else load()
  }
  if (list === null) return <div className="muted small">Loading devices…</div>
  return (
    <>
      {list.length > 0 && (
        <ul className="device-list">
          {list.map((s) => (
            <li key={s.id}>
              <span className="device-ic"><Icon name={isPhone(s.user_agent) ? 'phone' : 'monitor'} size={18} /></span>
              <span className="device-text"><strong className="ellipsis">{deviceName(s.user_agent)}</strong><span className="muted tiny">{s.current ? 'This device' : `Active ${ago(s.last_seen || s.created_at)}`}</span></span>
              {!s.current && <button type="button" className="ghost small danger" onClick={() => end(s)}>Sign out</button>}
            </li>
          ))}
        </ul>
      )}
      {err && <div className="error">{err}</div>}
    </>
  )
}
