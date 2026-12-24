import { useEffect, useState } from 'react'

/* Time zones for profiles. The value is an IANA name such as "Europe/London"; empty means hidden. */
export const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || '' } catch { return '' } }
export function zoneList() {
  try { if (Intl.supportedValuesOf) return Intl.supportedValuesOf('timeZone') } catch { /* older browser */ }
  return ['UTC', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Tokyo', 'Australia/Sydney']
}
export const validZone = (z) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true } catch { return false } }

export function localTime(zone, now = new Date()) {
  if (!zone || !validZone(zone)) return ''
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(now)
}
// Minutes the zone is ahead of UTC at this moment.
function offsetMin(zone, now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map((x) => [x.type, x.value]))
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(now.getTime() / 60000) * 60000) / 60000
}
// "Same time as you", "3 hours ahead", "5 hours 30 min behind".
export function zoneDiff(zone, now = new Date(), mine = deviceZone()) {
  if (!zone || !mine || !validZone(zone) || !validZone(mine)) return ''
  const d = offsetMin(zone, now) - offsetMin(mine, now)
  if (d === 0) return 'Same time as you'
  const a = Math.abs(d)
  const h = Math.floor(a / 60), m = a % 60
  const words = [h ? `${h} hour${h === 1 ? '' : 's'}` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')
  return `${words} ${d > 0 ? 'ahead' : 'behind'}`
}
// Re-render once a minute so clocks stay right.
export function useMinute() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(t)
  }, [])
  return now
}
