import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal } from './Modals.jsx'
import Icon from './Icon.jsx'
import { CLIP_SECONDS, sliceToWav } from '../wav.js'

/* Shown when a clip is longer than 8 seconds: drag the window to the part you want, listen, then use it. */
export default function SoundTrim({ file, onDone }) {
  const [buf, setBuf] = useState(null)
  const [err, setErr] = useState('')
  const [start, setStart] = useState(0)
  const [playing, setPlaying] = useState(false)
  const ctxRef = useRef(null)
  const srcRef = useRef(null)
  const canvas = useRef(null)

  useEffect(() => {
    let dead = false
    ;(async () => {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)()
        ctxRef.current = ctx
        const b = await ctx.decodeAudioData(await file.arrayBuffer())
        if (!dead) setBuf(b)
      } catch { if (!dead) setErr('That file could not be read as audio.') }
    })()
    return () => { dead = true; try { srcRef.current?.stop() } catch { /* not playing */ } ctxRef.current?.close?.().catch(() => {}) }
  }, [file])

  const peaks = useMemo(() => {
    if (!buf) return []
    const d = buf.getChannelData(0)
    const bins = 120
    const size = Math.max(1, Math.floor(d.length / bins))
    return Array.from({ length: bins }, (_, i) => { let m = 0; for (let j = i * size; j < Math.min(d.length, (i + 1) * size); j += 16) m = Math.max(m, Math.abs(d[j])); return m })
  }, [buf])

  useEffect(() => {
    const c = canvas.current
    if (!c || !peaks.length) return
    const g = c.getContext('2d')
    const w = c.width; const h = c.height
    g.clearRect(0, 0, w, h)
    g.fillStyle = getComputedStyle(c).color
    peaks.forEach((p, i) => { const bh = Math.max(2, p * h * 0.9); g.fillRect((i / peaks.length) * w + 1, (h - bh) / 2, Math.max(1, w / peaks.length - 2), bh) })
  }, [peaks])

  function stop() { try { srcRef.current?.stop() } catch { /* not playing */ } setPlaying(false) }
  function play() {
    if (playing) return stop()
    const ctx = ctxRef.current
    if (!ctx || !buf) return
    ctx.resume?.()
    const s = ctx.createBufferSource()
    s.buffer = buf
    s.connect(ctx.destination)
    s.onended = () => setPlaying(false)
    s.start(0, start, CLIP_SECONDS)
    srcRef.current = s
    setPlaying(true)
  }
  const dur = buf?.duration || 0
  const maxStart = Math.max(0, dur - CLIP_SECONDS)
  const name = file.name.replace(/\.[^.]+$/, '')
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`

  return (
    <Modal title="Pick the 8 seconds" onClose={() => onDone(null)}>
      <div className="form trim">
        <p className="muted small">Sounds can be up to 8 seconds long. Drag the slider to choose which part of the clip to keep, and press play to hear it.</p>
        {err && <p className="error">{err}</p>}
        {buf && (
          <>
            <div className="trim-wave">
              <canvas ref={canvas} width={600} height={80} aria-hidden="true" />
              <span className="trim-window" style={{ left: `${(start / dur) * 100}%`, width: `${(CLIP_SECONDS / dur) * 100}%` }} />
            </div>
            <input type="range" min="0" max={maxStart} step="0.1" value={start} onChange={(e) => { stop(); setStart(Number(e.target.value)) }} aria-label="Where the 8 seconds start" />
            <div className="row between muted small"><span>From {fmt(start)}</span><span>to {fmt(Math.min(dur, start + CLIP_SECONDS))}</span><span>of {fmt(dur)}</span></div>
          </>
        )}
        <div className="row">
          <button type="button" className="ghost" disabled={!buf} onClick={play}><Icon name={playing ? 'x' : 'play'} size={14} /> {playing ? 'Stop' : 'Play this part'}</button>
          <span className="grow" />
          <button type="button" className="ghost" onClick={() => onDone(null)}>Cancel</button>
          <button type="button" className="primary" disabled={!buf} onClick={() => { stop(); onDone(sliceToWav(buf, start, name)) }}>Use this part</button>
        </div>
      </div>
    </Modal>
  )
}
