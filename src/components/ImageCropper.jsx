import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal } from './Modals.jsx'
import Icon from './Icon.jsx'

/* Crop a picture to the exact shape Nook shows, the same sizes Discord uses:
   profile picture: square (shown round), at least 128 x 128, saved at 512 x 512;
   banner: 17:6 (680 x 240), at least 600 x 240, saved at 1360 x 480. */
export const CROP_SPECS = {
  avatar: { title: 'Crop your profile picture', ratio: 1, outW: 512, outH: 512, minW: 128, minH: 128, round: true, hint: 'Drag to move, use the slider to zoom. Pictures at least 128 x 128 work, bigger is sharper.' },
  gicon: { title: 'Crop the group picture', ratio: 1, outW: 512, outH: 512, minW: 128, minH: 128, round: false, rounded: true, hint: 'Drag to move, use the slider to zoom. Square pictures at least 128 x 128 work best.' },
  gbanner: { title: 'Crop the group banner', ratio: 3, outW: 1200, outH: 400, minW: 480, minH: 160, round: false, hint: 'Drag to move, use the slider to zoom. The banner sits behind the group name, so keep the important part in the middle.' },
  banner: { title: 'Crop your banner', ratio: 17 / 6, outW: 1360, outH: 480, minW: 600, minH: 240, round: false, hint: 'Drag to move, use the slider to zoom. Banners are shown 680 x 240, so use at least 600 x 240.' },
}

/* GIFs and animated WebPs cannot be cropped without losing the animation, so they are uploaded as they are. */
export async function isAnimatedImage(f) {
  if (/gif/i.test(f.type)) return true
  if (/webp/i.test(f.type)) return new TextDecoder('latin1').decode(await f.slice(0, 128).arrayBuffer()).includes('ANIM')
  return false
}

const M = 28 // how much of the picture shows, dimmed, around the crop window

export default function ImageCropper({ kind, file, onCancel, onDone, inline = false }) {
  const spec = CROP_SPECS[kind]
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const [img, setImg] = useState(null)
  const [src, setSrc] = useState(url) // changes when the picture is rotated
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0.5, y: 0.5 }) // image centre, as a share of the image (0 to 1)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const frame = useRef(null)
  const pointers = useRef(new Map())
  const gesture = useRef(null)

  useEffect(() => {
    const i = new Image()
    i.onload = () => setImg(i)
    i.src = src
  }, [src])
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [img])

  // Scale that makes the picture just cover the window, times the zoom.
  const cover = img && box.w ? Math.max(box.w / img.naturalWidth, box.h / img.naturalHeight) : 1
  const scale = cover * zoom
  const clampAt = (p, z) => {
    if (!img || !box.w) return p
    const s = cover * z
    const halfW = box.w / 2 / (img.naturalWidth * s)
    const halfH = box.h / 2 / (img.naturalHeight * s)
    return { x: Math.min(1 - halfW, Math.max(halfW, p.x)), y: Math.min(1 - halfH, Math.max(halfH, p.y)) }
  }
  useEffect(() => { if (img) setPos(clampAt({ x: 0.5, y: 0.5 }, 1)) }, [img, box.w]) // eslint-disable-line react-hooks/exhaustive-deps

  const setZ = (z) => { const nz = Math.min(5, Math.max(1, z)); setZoom(nz); setPos((p) => clampAt(p, nz)) }
  const reset = () => { setZoom(1); setPos(clampAt({ x: 0.5, y: 0.5 }, 1)) }
  function rotate(dir) {
    if (!img) return
    const c = document.createElement('canvas')
    c.width = img.naturalHeight; c.height = img.naturalWidth
    const ctx = c.getContext('2d')
    ctx.translate(c.width / 2, c.height / 2)
    ctx.rotate((dir * Math.PI) / 2)
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
    c.toBlob((b) => { if (b) { setZoom(1); setSrc(URL.createObjectURL(b)) } }, 'image/png')
  }

  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    gesture.current = { pos, zoom, pts: [...pointers.current.values()].map((p) => ({ ...p })) }
  }
  const move = (e) => {
    if (!pointers.current.has(e.pointerId) || !img || !gesture.current) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = [...pointers.current.values()]
    const g = gesture.current
    if (now.length >= 2 && g.pts.length >= 2) {
      const d0 = Math.hypot(g.pts[0].x - g.pts[1].x, g.pts[0].y - g.pts[1].y) || 1
      const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y)
      const nz = Math.min(5, Math.max(1, g.zoom * (d1 / d0)))
      setZoom(nz); setPos(clampAt(g.pos, nz))
    } else if (now.length === 1 && g.pts.length === 1) {
      const s = cover * g.zoom
      setPos(clampAt({ x: g.pos.x - (now[0].x - g.pts[0].x) / (img.naturalWidth * s), y: g.pos.y - (now[0].y - g.pts[0].y) / (img.naturalHeight * s) }, g.zoom))
    }
  }
  const up = (e) => {
    pointers.current.delete(e.pointerId)
    gesture.current = pointers.current.size ? { pos, zoom, pts: [...pointers.current.values()].map((p) => ({ ...p })) } : null
  }
  const wheel = (e) => { e.preventDefault(); setZ(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)) }
  useEffect(() => {
    const el = frame.current?.parentElement
    if (!el) return
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  const key = (e) => {
    const step = 0.02
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (d) { e.preventDefault(); setPos((p) => clampAt({ x: p.x + d[0], y: p.y + d[1] }, zoom)) }
    if (e.key === '+' || e.key === '=') setZ(zoom + 0.1)
    if (e.key === '-') setZ(zoom - 0.1)
  }

  const small = img && (img.naturalWidth < spec.minW || img.naturalHeight < spec.minH)
  async function done() {
    const c = document.createElement('canvas')
    c.width = spec.outW
    c.height = spec.outH
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    const sw = box.w / scale
    const sh = box.h / scale
    ctx.drawImage(img, pos.x * img.naturalWidth - sw / 2, pos.y * img.naturalHeight - sh / 2, sw, sh, 0, 0, spec.outW, spec.outH)
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.92))
    if (!blob) return onCancel()
    onDone(new File([blob], `${kind}.webp`, { type: 'image/webp' }))
  }

  // The same picture, placed for a window of width w (the big one, or a small preview).
  const place = (w, off = 0) => {
    if (!img || !box.w) return undefined
    const f = w / box.w
    return { width: img.naturalWidth * scale * f, height: img.naturalHeight * scale * f, transform: `translate(${off + (box.w / 2 - pos.x * img.naturalWidth * scale) * f}px, ${off + (box.h / 2 - pos.y * img.naturalHeight * scale) * f}px)` }
  }
  const shape = spec.round ? 'round' : spec.rounded ? 'rounded' : ''

  const frameEl = (
    <div ref={frame} className={`crop-frame ${shape}`} style={{ aspectRatio: String(spec.ratio) }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={reset} onKeyDown={key} tabIndex={0} role="application" aria-label="Crop area. Drag to move, scroll or pinch to zoom, or use the arrow keys and plus and minus.">
      {img && <img src={src} alt="" draggable="false" style={place(box.w)} />}
    </div>
  )
  const tools = (
    <div className="crop-tools">
      <button type="button" className="icon-btn" onClick={() => setZ(zoom - 0.25)} disabled={zoom <= 1} aria-label="Zoom out" title="Zoom out"><Icon name="minus" size={16} /></button>
      <input type="range" min="1" max="5" step="0.01" value={zoom} onChange={(e) => setZ(Number(e.target.value))} aria-label="Zoom" />
      <button type="button" className="icon-btn" onClick={() => setZ(zoom + 0.25)} disabled={zoom >= 5} aria-label="Zoom in" title="Zoom in"><Icon name="plus" size={16} /></button>
      <span className="crop-sep" />
      <button type="button" className="icon-btn" onClick={() => rotate(-1)} aria-label="Rotate left" title="Rotate left"><Icon name="rotateleft" size={16} /></button>
      <button type="button" className="icon-btn" onClick={() => rotate(1)} aria-label="Rotate right" title="Rotate right"><Icon name="rotateright" size={16} /></button>
    </div>
  )
  const warn = small && <p className="crop-warn">This picture is small ({img.naturalWidth} x {img.naturalHeight}), so it may look blurry.</p>
  const actions = (
    <div className="crop-actions">
      <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      <button type="button" className="primary" disabled={!img} onClick={done}>Use this</button>
    </div>
  )

  if (inline) {
    return (
      <div className="crop-inline">
        {frameEl}
        <div className="crop-inline-bar">{tools}{actions}</div>
        {warn}
      </div>
    )
  }
  return (
    <Modal title={spec.title} onClose={onCancel}>
      <div className="form crop">
        <div className={`crop-stage ${shape}`} style={{ '--m': `${M}px` }}>
          {img && <img className="crop-ghost" src={src} alt="" draggable="false" style={place(box.w, M)} />}
          {frameEl}
        </div>
        {tools}
        <p className="muted tiny crop-note">Drag to move. Scroll, pinch or use the slider to zoom. Double-click to reset.</p>
        {warn}
        {actions}
      </div>
    </Modal>
  )
}
