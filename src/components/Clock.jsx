import Icon from './Icon.jsx'
import { localTime, zoneDiff, useMinute } from '../timezone.js'

// "8:42 PM · 3 hours ahead" under the name, only when the person chose to share a time zone.
export function LocalTime({ zone }) {
  const now = useMinute()
  const t = localTime(zone, now)
  if (!t) return null
  const diff = zoneDiff(zone, now)
  return <span className="pf-time small"><Icon name="clock" size={13} /><span>{t}</span>{diff && <span className="muted"> · {diff}</span>}</span>
}

// Just the clock, for tight places like the member list.
export function ClockTag({ zone }) {
  const now = useMinute()
  const t = localTime(zone, now)
  return t ? <span className="member-time muted tiny" title={`${t} there. ${zoneDiff(zone, now)}`}>{t}</span> : null
}
