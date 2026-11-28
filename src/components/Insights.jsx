import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { Bars, Ranked } from './Charts.jsx'
import { isMissingDb } from '../dbErrors.js'

const missing = (e) => (isMissingDb(e.message) ? 'Run update_v44.sql in Supabase first.' : e.message)
const hourLabel = (h) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`)

/* Hours come back in UTC; shift them to the viewer's own clock. */
export function localHours(utc, offsetHours = -new Date().getTimezoneOffset() / 60) {
  const off = Math.round(offsetHours)
  return Array.from({ length: 24 }, (_, h) => Number(utc[(((h - off) % 24) + 24) % 24] || 0))
}

/* The Insights tab in group settings: counts only, no message text. */
export default function Insights({ group }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    supabase.rpc('group_insights', { gid: group.id }).then(({ data, error }) => (error ? setErr(missing(error)) : setD(data)))
  }, [group.id])
  if (err) return <div className="error">{err}</div>
  if (!d) return <div className="muted small">Loading…</div>
  const days = d.days || []
  const hours = localHours(d.hours || [])
  const peak = hours.indexOf(Math.max(...hours))
  const msgs30 = hours.reduce((a, v) => a + v, 0)
  const wd = (day) => new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' })
  return (
    <>
      <div className="section">Insights</div>
      <p className="hint">Counts only. Nobody's messages are read to make these.</p>
      <div className="adm-stats">
        <div className="adm-stat"><strong>{Number(d.members).toLocaleString()}</strong><span>members</span></div>
        <div className="adm-stat"><strong>{msgs30.toLocaleString()}</strong><span>messages in 30 days</span></div>
        <div className="adm-stat"><strong>{msgs30 > 0 ? hourLabel(peak) : '–'}</strong><span>busiest hour</span></div>
        <div className="adm-stat"><strong>{Number(d.quiet).toLocaleString()}</strong><span>quiet for 30 days</span></div>
      </div>
      <div className="adm-sparks">
        <Bars title="Messages" values={days.map((x) => x.messages)} labels={days.map((x) => wd(x.day))} note="last 14 days" />
        <Bars title="People who posted" values={days.map((x) => x.active)} labels={days.map((x) => wd(x.day))} note="per day" />
        <Bars title="New members" values={days.map((x) => x.joined)} labels={days.map((x) => wd(x.day))} note="last 14 days" />
      </div>
      <Bars title="Busiest hours" values={hours} labels={hours.map((_, h) => (h % 6 === 0 ? hourLabel(h) : ''))} note="your local time, last 30 days" tall />
      <div className="adm-sparks">
        <Ranked title="Top channels" rows={d.channels || []} empty="No messages in the last 30 days." />
        <Ranked title="Most active people" rows={d.people || []} empty="No messages in the last 30 days." />
      </div>
    </>
  )
}
