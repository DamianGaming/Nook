import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal } from './Modals.jsx'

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

export default function ImageCropper({ kind, file, onCancel, onDone }) {
  const spec = CROP_SPECS[kind]
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const [img, setImg] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 }) // image centre, as a share of the image (0 to 1)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const frame = useRef(null)
  const drag = useRef(null)

  useEffect(() => {
    const i = new Image()
    i.onload = () => setImg(i)
    i.src = url
  }, [url])
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [img])

  // Scale that makes the picture just cover the frame, times the zoom.
  const cover = img && box.w ? Math.max(box.w / img.naturalWidth, box.h / img.naturalHeight) : 1
  const scale = cover * zoom
  const clamp = (p, z = zoom) => {
    if (!img || !box.w) return p
    const s = cover * z
    const halfW = box.w / 2 / (img.naturalWidth * s)
    const halfH = box.h / 2 / (img.naturalHeight * s)
    return { x: Math.min(1 - halfW, Math.max(halfW, p.x)), y: Math.min(1 - halfH, Math.max(halfH, p.y)) }
  }
  useEffect(() => { if (img) setPos(clamp({ x: 0.5, y: 0.5 })) }, [img, box.w])

  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, p: pos } }
  const move = (e) => {
    if (!drag.current || !img) return
    const dx = (e.clientX - drag.current.x) / (img.naturalWidth * scale)
    const dy = (e.clientY - drag.current.y) / (img.naturalHeight * scale)
    setPos(clamp({ x: drag.current.p.x - dx, y: drag.current.p.y - dy }))
  }
  const up = () => { drag.current = null }
  const key = (e) => {
    const step = 0.02
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (d) { e.preventDefault(); setPos((p) => clamp({ x: p.x + d[0], y: p.y + d[1] })) }
  }
  const changeZoom = (z) => { setZoom(z); setPos((p) => clamp(p, z)) }

  const small = img && (img.naturalWidth < spec.minW || img.naturalHeight < spec.minH)
  async function done() {
    const c = document.createElement('canvas')
    c.width = spec.outW
    c.height = spec.outH
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    const sw = box.w / scale
    const sh = box.h / scale
    const sx = pos.x * img.naturalWidth - sw / 2
    const sy = pos.y * img.naturalHeight - sh / 2
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, spec.outW, spec.outH)
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.92))
    if (!blob) return onCancel()
    onDone(new File([blob], `${kind}.webp`, { type: 'image/webp' }))
  }

  const imgStyle = img ? {
    width: img.naturalWidth * scale, height: img.naturalHeight * scale,
    transform: `translate(${box.w / 2 - pos.x * img.naturalWidth * scale}px, ${box.h / 2 - pos.y * img.naturalHeight * scale}px)`,
  } : undefined

  return (
    <Modal title={spec.title} onClose={onCancel}>
      <div className="form crop">
        <div ref={frame} className={`crop-frame ${spec.round ? 'round' : ''} ${spec.rounded ? 'rounded' : ''}`} style={{ aspectRatio: String(spec.ratio) }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} tabIndex={0} role="application" aria-label="Crop area. Drag, or use the arrow keys, to move the picture.">
          {img && <img src={url} alt="" draggable="false" style={imgStyle} />}
        </div>
        <label className="crop-zoom">
          <span className="muted small">Zoom</span>
          <input type="range" min="1" max="4" step="0.01" value={zoom} onChange={(e) => changeZoom(Number(e.target.value))} aria-label="Zoom" />
        </label>
        <p className="muted tiny crop-note">{spec.hint}</p>
        {small && <p className="crop-warn">This picture is small ({img.naturalWidth} x {img.naturalHeight}). It may look blurry.</p>}
        <div className="row tight crop-actions">
          <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
          <button type="button" className="primary" disabled={!img} onClick={done}>Use this</button>
        </div>
      </div>
    </Modal>
  )
}
