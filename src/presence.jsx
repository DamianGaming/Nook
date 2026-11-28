import { memo, useEffect, useState, useSyncExternalStore } from 'react'
import { supabase } from './supabase.js'

// Presence lives in a small external store, so when one person changes status only their own avatars re-render
// (a React context would re-render every avatar on screen).
// Each entry is "status|platforms", for example "online|desktop,web": the colour of the dot, and where they are on.
let map = {}
const subs = new Set()
let ver = 0
const verSubs = new Set()
const bump = () => { ver += 1; verSubs.forEach((f) => f()) }
const setMap = (next) => {
  const prev = map
  map = next
  bump()
  const ids = new Set([...Object.keys(prev), ...Object.keys(next)])
  ids.forEach((id) => { if (prev[id] !== next[id]) subs.forEach((f) => f(id)) })
}
export const seedPresence = (next) => setMap(next) // for tests and previews
const subscribeTo = (id) => (cb) => { const f = (changed) => { if (changed === id) cb() }; subs.add(f); return () => subs.delete(f) }
// Bots cannot join the live presence channel, so the server says which bots are running (they call it every second or so).
let botsUp = new Set()
const setBots = (ids) => {
  const next = new Set(ids)
  const prev = botsUp
  botsUp = next
  bump()
  new Set([...prev, ...next]).forEach((id) => { if (prev.has(id) !== next.has(id)) subs.forEach((f) => f(id)) })
}
export const isBotUp = (id) => botsUp.has(id)
export const statusOf = (id) => (id && map[id] ? map[id].split('|')[0] : id && botsUp.has(id) ? 'online' : 'offline')
// Changes whenever anyone's presence changes. Only for lists that group people by online or offline.
export const usePresenceVersion = () => useSyncExternalStore((cb) => { verSubs.add(cb); return () => verSubs.delete(cb) }, () => ver)
export function usePresenceOf(id) {
  return useSyncExternalStore(subscribeTo(id), () => (id && map[id] ? map[id].split('|')[0] : id && botsUp.has(id) ? 'online' : 'offline'))
}
/* Where someone is on right now, like "desktop,web" (empty when offline). Desktop app, phone/tablet, or website. */
export function usePlatformsOf(id) {
  return useSyncExternalStore(subscribeTo(id), () => (id && map[id] ? map[id].split('|')[1] || '' : ''))
}

export const PLATFORM = {
  desktop: { icon: 'monitor', label: 'Desktop app' },
  mobile: { icon: 'smartphone', label: 'Phone' },
  web: { icon: 'globe', label: 'Website' },
}
const ORDER = ['desktop', 'mobile', 'web']
/* The one to draw: the desktop app first, then phone, then website. */
export const mainPlatform = (list) => ORDER.find((p) => list.includes(p)) || ''

function thisPlatform() {
  if (typeof window === 'undefined') return 'web'
  if (window.nookDesktop) return 'desktop'
  const ua = navigator.userAgent || ''
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (window.matchMedia?.('(pointer: coarse)').matches && window.innerWidth < 900) ? 'mobile' : 'web'
}

const IDLE_MS = 5 * 60 * 1000

// Tracks who is online using Supabase Realtime presence.
// "invisible" users simply don't announce themselves. Online users go idle after 5 quiet minutes.
export function PresenceProvider({ userId, status, children }) {
  const [chan, setChan] = useState(null)
  const [idle, setIdle] = useState(false)

  useEffect(() => {
    let t
    const reset = () => {
      setIdle(false)
      clearTimeout(t)
      t = setTimeout(() => setIdle(true), IDLE_MS)
    }
    reset()
    const evs = ['pointerdown', 'keydown', 'touchstart', 'focus']
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    return () => {
      clearTimeout(t)
      evs.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [])

  const effective = status === 'online' && idle ? 'idle' : status

  useEffect(() => {
    const ch = supabase.channel('presence:global', { config: { presence: { key: userId } } })
    const sync = () => {
      const next = {}
      for (const [k, arr] of Object.entries(ch.presenceState())) {
        const s = arr[arr.length - 1]?.status
        if (!s || s === 'invisible') continue
        const where = [...new Set(arr.map((x) => x.platform).filter((p) => PLATFORM[p]))]
        next[k] = `${s}|${where.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join(',')}`
      }
      setMap(next)
    }
    ch.on('presence', { event: 'sync' }, sync).subscribe((s) => {
      if (s === 'SUBSCRIBED') setChan(ch)
    })
    return () => {
      setChan(null)
      setMap({})
      supabase.removeChannel(ch)
    }
  }, [userId])

  useEffect(() => {
    let on = true
    const poll = async () => {
      const { data, error } = await supabase.rpc('online_bots')
      if (on && !error) setBots(data || [])
    }
    poll()
    const t = setInterval(() => { if (!document.hidden) poll() }, 30000)
    return () => { on = false; clearInterval(t); setBots([]) }
  }, [userId])

  useEffect(() => {
    if (!chan) return
    if (effective === 'invisible') chan.untrack()
    else chan.track({ status: effective, platform: thisPlatform() })
  }, [chan, effective])

  return children
}
