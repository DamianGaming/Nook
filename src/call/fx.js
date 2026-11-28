// Call reactions and the soundboard. Both travel as tiny messages over the call's data channel (nothing is recorded or streamed);
// every sound is synthesised on each person's own device, like the call sounds in sounds.js.
import { getPrefs } from '../prefs.js'

export const REACTIONS = [
  ['heart', 'Love'], ['like', 'Thumbs up'], ['smile', 'Smile'], ['sparkle', 'Sparkle'], ['hand', 'Wave'], ['star', 'Star'],
]
const REACTION_IDS = new Set(REACTIONS.map((r) => r[0]))

// [frequency, start, length, wave type, gain, end frequency (a slide)]
export const SOUNDS = {
  airhorn: ['Air horn', [[466, 0, 0.55, 'sawtooth', 0.5], [554, 0, 0.55, 'sawtooth', 0.4], [698, 0, 0.55, 'sawtooth', 0.35]]],
  tada: ['Ta-da', [[392, 0, 0.1, 'triangle'], [523, 0.1, 0.1, 'triangle'], [659, 0.2, 0.1, 'triangle'], [784, 0.3, 0.55, 'triangle']]],
  fanfare: ['Fanfare', [[523, 0, 0.12, 'square', 0.35], [523, 0.15, 0.12, 'square', 0.35], [523, 0.3, 0.12, 'square', 0.35], [659, 0.45, 0.4, 'square', 0.35]]],
  womp: ['Womp womp', [[233, 0, 0.3, 'triangle'], [220, 0.32, 0.3, 'triangle'], [208, 0.64, 0.3, 'triangle'], [196, 0.96, 0.7, 'triangle', 1, 150]]],
  boing: ['Boing', [[200, 0, 0.4, 'sine', 1, 760]]],
  pew: ['Pew', [[1300, 0, 0.22, 'sawtooth', 0.4, 180]]],
  ding: ['Ding', [[1175, 0, 0.7, 'sine', 0.8], [2349, 0, 0.5, 'sine', 0.2]]],
  sparkle: ['Sparkle', [[1047, 0, 0.12], [1319, 0.07, 0.12], [1568, 0.14, 0.12], [2093, 0.21, 0.3]]],
  sad: ['Sad slide', [[420, 0, 0.9, 'triangle', 1, 140]]],
  rimshot: ['Rimshot', [[190, 0, 0.09, 'square', 0.4], [150, 0.12, 0.09, 'square', 0.4], [900, 0.32, 0.18, 'triangle', 0.6]]],
}
export const SOUND_LIST = Object.entries(SOUNDS).map(([id, [label]]) => [id, label])

let ctx
const audio = () => {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)() } catch { return null } }
  if (ctx.state === 'suspended') ctx.resume?.().catch(() => {})
  return ctx
}

export function playSoundboard(id) {
  const def = SOUNDS[id]
  const c = audio()
  const vol = Math.max(0, Math.min(1, getPrefs().outVolume)) * 0.25
  if (!def || !c || vol <= 0) return
  const now = c.currentTime + 0.01
  for (const [f, at, len, type = 'sine', gain = 1, to] of def[1]) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, now + at)
    if (to) o.frequency.exponentialRampToValueAtTime(to, now + at + len)
    o.connect(g)
    g.connect(c.destination)
    g.gain.setValueAtTime(0.0001, now + at)
    g.gain.exponentialRampToValueAtTime(vol * gain, now + at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, now + at + len)
    o.start(now + at)
    o.stop(now + at + len + 0.05)
  }
}

// What goes over the wire is checked on both ends: only these two kinds, only ids we know.
// A group's own sounds are sent as the file's path inside our media bucket, never as a free-form address,
// so a call can only ever make your device fetch a short clip from Nook's own storage.
const CUSTOM_PATH = /^[0-9a-f-]{36}\/sound-\d+(-[a-z0-9-]{0,40})?\.(mp3|m4a|aac|ogg|wav|weba)$/
const base = () => `${import.meta.env?.VITE_SUPABASE_URL || ''}/storage/v1/object/public/media/`
export const pathOfSound = (url) => decodeURIComponent((url || '').split('/object/public/media/')[1] || '')
let cur = null
export function playCustom(path) {
  if (!CUSTOM_PATH.test(path || '') || typeof Audio === 'undefined') return
  try {
    cur?.pause()
    const a = new Audio(base() + path)
    a.volume = Math.max(0, Math.min(1, getPrefs().outVolume))
    cur = a
    a.play().catch(() => {})
    setTimeout(() => a.pause(), 8200) // clips are capped at 8 seconds when uploaded; this is the backstop
  } catch { /* no audio available */ }
}

export const encodeFx = (t, id, label) => new TextEncoder().encode(JSON.stringify(label ? { t, id, label } : { t, id }))
export function decodeFx(bytes) {
  try {
    const m = JSON.parse(new TextDecoder().decode(bytes))
    if (m?.t === 'react' && REACTION_IDS.has(m.id)) return m
    if (m?.t === 'sound' && SOUNDS[m.id]) return m
    if (m?.t === 'csound' && CUSTOM_PATH.test(m.id || '')) return { t: m.t, id: m.id, label: String(m.label || '').slice(0, 24) }
  } catch { /* not ours */ }
  return null
}

// A small bus so the floating reactions can listen without going through React state for every message.
const subs = new Set()
export const onFx = (f) => { subs.add(f); return () => subs.delete(f) }
export const emitFx = (e) => subs.forEach((f) => f(e))

// One person cannot flood the call: at most 4 effects a second from each.
const seen = new Map()
export function allowFx(from) {
  const now = Date.now()
  const recent = (seen.get(from) || []).filter((t) => now - t < 1000)
  if (recent.length >= 4) return false
  recent.push(now)
  seen.set(from, recent)
  return true
}
