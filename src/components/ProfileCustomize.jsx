import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Avatar from './Avatar.jsx'
import { supabase } from '../supabase.js'
import Icon from './Icon.jsx'
import ColorPicker, { ACCENTS, BANNERS } from './ColorPicker.jsx'
import { CardBody } from './ProfileUI.jsx'
import { NAME_FONTS, NAME_EFFECTS, CARD_THEMES, Name, themeColors } from '../cosmetics.jsx'
import { STATUSES } from '../status.js'
import { badgeInfo, badgeIds, applyPrefs, useGroupBadges, forgetGroupBadges, GroupBadgeChip } from '../badges.jsx'
import { DECO_LIST, DECO_COLLECTIONS, decoIds, parseDeco, makeDeco } from '../decorations.jsx'
import { normalizeUrl } from '../socials.js'
import ImageCropper, { isAnimatedImage } from './ImageCropper.jsx'
import { notify } from '../dialog.jsx'
import { deviceZone, zoneList, localTime, zoneDiff, useMinute } from '../timezone.js'

/* The profile and style tabs of Settings: sections on the left, a live preview on the right (card, chat or member list). */

// One-click looks. Every id here exists in cosmetics.jsx (and so in the database constraints).
const LOOKS = [
  ['clean', 'Clean', { deco: 'none', name_font: 'default', name_effect: 'none', card_theme: 'default', name_color2: '' }],
  ['ocean', 'Ocean', { deco: 'coral-kingdom', name_font: 'round', name_effect: 'none', card_theme: 'ocean', accent_color: '#7cc4ff', name_color2: '#3e8bff' }],
  ['sunset', 'Sunset', { deco: 'starfall', name_font: 'bold', name_effect: 'glow', card_theme: 'sunset', accent_color: '#ffb86b', name_color2: '#ff5d8f' }],
  ['neon', 'Neon', { deco: 'neon-visor', name_font: 'tech', name_effect: 'glow', card_theme: 'night', accent_color: '#43d17a', name_color2: '#3ee0ff' }],
  ['candy', 'Candy', { deco: 'ribbon-kitty', name_font: 'cartoon', name_effect: 'none', card_theme: 'candy', accent_color: '#ff8cd0', name_color2: '#c58cff' }],
  ['gold', 'Gold', { deco: 'gilded-crown', name_font: 'classic', name_effect: 'shadow', card_theme: 'night', accent_color: '#f5c542', name_color2: '' }],
  ['storybook', 'Storybook', { deco: 'none', name_font: 'elegant', name_effect: 'marker', card_theme: 'mint', accent_color: '#7be0a0', name_color2: '' }],
  ['arcade', 'Arcade', { deco: 'none', name_font: 'poster', name_effect: 'outline', card_theme: 'aurora', accent_color: '#ffd36b', name_color2: '' }],
]
const STYLE_KEYS = ['deco', 'name_font', 'name_effect', 'card_theme', 'accent_color', 'name_color2', 'banner_color']

function Section({ title, hint, children, action }) {
  return (
    <section className="pc-sec">
      <header><h3>{title}</h3>{action}</header>
      {hint && <p className="muted tiny pc-hint">{hint}</p>}
      {children}
    </section>
  )
}

function Counter({ value, max }) {
  return <span className={'pc-count' + (value.length > max * 0.9 ? ' warn' : '')}>{value.length}/{max}</span>
}

/* Picking and cropping a picture or banner. The preview card is where you change them, like Discord.
   Still pictures open a crop window; animated ones (GIF, animated WebP) go up as they are so they keep moving. */
function useImageEdit({ pick, setForm, busy }) {
  const bannerIn = useRef(null)
  const avatarIn = useRef(null)
  const [crop, setCrop] = useState(null) // { kind, file }
  const choose = async (kind, f) => {
    if (await isAnimatedImage(f)) { notify('Animated picture kept as it is, so it keeps moving.'); return pick(kind, f) }
    setCrop({ kind, file: f })
  }
  const input = (ref, kind) => (
    <input ref={ref} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) choose(kind, f) }} />
  )
  return {
    edit: {
      busy,
      // A new banner is cropped right inside the banner box on the card.
      bannerCrop: crop?.kind === 'banner' ? <ImageCropper inline kind="banner" file={crop.file} onCancel={() => setCrop(null)} onDone={(f) => { setCrop(null); pick('banner', f) }} /> : null,
      onBanner: () => bannerIn.current?.click(),
      onAvatar: () => avatarIn.current?.click(),
      onRemoveBanner: () => setForm((f) => ({ ...f, banner_url: null })),
      onRemoveAvatar: () => setForm((f) => ({ ...f, avatar_url: null })),
    },
    nodes: (
      <>
        {input(bannerIn, 'banner')}{input(avatarIn, 'avatar')}
        {crop && crop.kind !== 'banner' && <ImageCropper kind={crop.kind} file={crop.file} onCancel={() => setCrop(null)} onDone={(f) => { const k = crop.kind; setCrop(null); pick(k, f) }} />}
      </>
    ),
  }
}

/* Keeps a popover inside the card and the screen: if it would run past an edge, slide it back in. */
function useKeepInside(ref, active, dep) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!active || !el) return
    el.style.left = ''
    el.style.maxWidth = ''
    let r = el.getBoundingClientRect()
    const box = el.closest('.pfull, .modal, .sheet')?.getBoundingClientRect()
    const lo = Math.max(8, (box?.left ?? 0) + 8)
    const hi = Math.min(window.innerWidth - 8, (box?.right ?? window.innerWidth) - 8)
    if (r.width > hi - lo) { el.style.maxWidth = `${Math.floor(hi - lo)}px`; r = el.getBoundingClientRect() }
    let dx = 0
    if (r.right > hi) dx = hi - r.right
    if (r.left + dx < lo) dx = lo - r.left
    if (dx) el.style.left = `${Math.round(dx + (parseFloat(getComputedStyle(el).left) || 0))}px`
  }, [ref, active, dep])
}

/* Small popover that belongs to a button, so a control can open right where it lives on the card. */
function PopBtn({ btnClass, btnLabel, btn, popClass = '', label, children }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const popRef = useRef(null)
  useKeepInside(popRef, open)
  useEffect(() => {
    if (!open) return undefined
    const down = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key, true) }
  }, [open])
  return (
    <span ref={ref} className="pf-anchor">
      <button type="button" className={btnClass} aria-label={btnLabel} aria-expanded={open} aria-haspopup="dialog" title={btnLabel} onClick={() => setOpen((o) => !o)}>{btn}</button>
      {open && <div ref={popRef} className={`pf-pop ${popClass}`} role="dialog" aria-label={label || btnLabel}>{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>}
    </span>
  )
}

/* The status dot on your picture. Click it to pick Online, Idle, Do not disturb or Invisible. */
function StatusPick({ form, setForm }) {
  const cur = STATUSES.find((x) => x.id === form.status) || STATUSES[0]
  return (
    <PopBtn btnClass="pf-sdot" btnLabel={`Status: ${cur.label}. Change status`} btn={<i style={{ background: cur.color }} />} popClass="pf-pop-status" label="Status">
      {(close) => (
        <div role="radiogroup" aria-label="Status" className="pf-status-list">
          {STATUSES.map((st) => (
            <button type="button" key={st.id} role="radio" aria-checked={form.status === st.id} className={form.status === st.id ? 'on' : ''} onClick={() => { setForm((f) => ({ ...f, status: st.id })); close() }}>
              <i style={{ background: st.color }} />
              <span><strong>{st.label}</strong><span className="muted tiny">{st.desc}</span></span>
            </button>
          ))}
        </div>
      )}
    </PopBtn>
  )
}

/* The decoration button on your picture. Opens the collection right there. */
function DecoBtn({ form, setForm, preview }) {
  return (
    <PopBtn btnClass="pf-edit-deco" btnLabel="Change avatar decoration" btn={<Icon name="sparkle" size={13} />} popClass="pf-pop-deco" label="Avatar decoration">
      <DecoPicker value={form.deco || 'none'} preview={preview} onChange={(v) => setForm((f) => ({ ...f, deco: v }))} />
    </PopBtn>
  )
}

/* Your badges, right where they show on the card. Drag them to reorder; hover one to hide or show it. */
function BadgeInline({ profile, form, setForm }) {
  const own = badgeIds({ ...profile, badge_prefs: {} }, { all: true })
  const prefs = form.badge_prefs || {}
  const hidden = new Set(prefs.hidden || [])
  const ordered = applyPrefs(own, { order: prefs.order, hidden: [] })
  const [drag, setDrag] = useState(null) // { id, order } while a badge is being dragged
  const rowRef = useRef(null)
  const dragRef = useRef(null)
  if (!own.length) return null
  const list = drag ? drag.order : ordered
  const write = (order, hide) => setForm((f) => ({ ...f, badge_prefs: { order, hidden: [...hide] } }))
  const toggle = (id) => { const h = new Set(hidden); h.has(id) ? h.delete(id) : h.add(id); write(ordered, h) }
  const down = (e, id) => {
    if (e.button != null && e.button !== 0) return
    if (e.target.closest('.bp-x')) return
    dragRef.current = { id, x: e.clientX, y: e.clientY, moved: false, order: ordered, pid: e.pointerId }
  }
  const move = (e) => {
    const d = dragRef.current
    if (!d || d.pid !== e.pointerId) return
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return
      d.moved = true
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* not supported */ }
    }
    const kids = [...rowRef.current.querySelectorAll('[data-bid]')]
    let to = kids.length - 1
    for (let i = 0; i < kids.length; i++) { const r = kids[i].getBoundingClientRect(); if (e.clientX < r.left + r.width / 2) { to = i; break } }
    const from = d.order.indexOf(d.id)
    if (to !== from) {
      const next = [...d.order]; next.splice(from, 1); next.splice(to, 0, d.id)
      d.order = next
    }
    setDrag({ id: d.id, order: d.order })
  }
  const up = (e) => {
    const d = dragRef.current
    if (!d || d.pid !== e.pointerId) return
    dragRef.current = null
    if (d.moved) { write(d.order, hidden); setDrag(null) }
  }
  const key = (e, id) => {
    const i = ordered.indexOf(id)
    const go = (j) => {
      if (j < 0 || j >= ordered.length) return
      const next = [...ordered]; next.splice(i, 1); next.splice(j, 0, id); write(next, hidden)
      requestAnimationFrame(() => rowRef.current?.querySelector(`[data-bid="${CSS.escape(id)}"]`)?.focus())
    }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); toggle(id) }
  }
  return (
    <span className="bp-inline" ref={rowRef} role="group" aria-label="Your badges. Drag to reorder, or use the arrow keys. Hover a badge to hide it">
      {list.map((id) => {
        const b = badgeInfo(id)
        if (!b) return null
        const h = hidden.has(id)
        return (
          <span key={id} className={'bp-i' + (h ? ' off' : '') + (drag?.id === id ? ' drag' : '')} data-bid={id} tabIndex={0} title={`${b.label}${h ? ' (hidden)' : ''}. ${b.desc}`}
            aria-label={`${b.label}, ${h ? 'hidden' : 'showing'}. Arrow keys move it, Delete ${h ? 'shows' : 'hides'} it`}
            onPointerDown={(e) => down(e, id)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => key(e, id)}>
            <span className="bchip" style={{ '--bc': b.color, '--bs': '22px' }}><Icon name={b.icon} size={14} /></span>
            <button type="button" className="bp-x" aria-label={h ? `Show ${b.label}` : `Hide ${b.label}`} title={h ? 'Show on my card' : 'Hide from my card'} onClick={() => toggle(id)}><Icon name={h ? 'eye' : 'eyeoff'} size={10} /></button>
          </span>
        )
      })}
    </span>
  )
}

/* Equip group badges right on the card. Saves straight away. */
export function GroupBadgeEquip({ profile }) {
  const [rows, setRows] = useState(null)
  const [wear, setWear] = useState([])
  const [err, setErr] = useState('')
  const gb = useGroupBadges(profile.id)
  useEffect(() => {
    let off = false
    Promise.resolve(supabase.from('group_members').select('group_id, groups(id, name, badge_label, badge_color, badge_icon, badge_on)').eq('user_id', profile.id))
      .then(async ({ data, error }) => {
        let list = (data || []).map((r) => r.groups).filter((g) => g && g.badge_on)
        if (error) { // before update_v84.sql
          const r2 = await supabase.from('group_members').select('group_id, groups(id, name, badge_label, badge_color, badge_on)').eq('user_id', profile.id)
          list = (r2.data || []).map((r) => r.groups).filter((g) => g && g.badge_on)
        }
        if (!off) setRows(list.map((g) => ({ group_id: g.id, group_name: g.name, label: g.badge_label, color: g.badge_color, icon: g.badge_icon })))
      }).catch(() => { if (!off) setRows([]) })
    return () => { off = true }
  }, [profile.id])
  useEffect(() => { setWear(gb.map((g) => g.group_id)) }, [gb])
  if (!rows || !rows.length) return <p className="muted tiny gb-none">Group badges you can wear show up here when a group you are in turns its badge on.</p>
  const save = async (ids) => {
    setErr(''); setWear(ids)
    const { error } = await supabase.rpc('set_my_group_badges', { gids: ids })
    if (error) { setErr(error.message); setWear(gb.map((g) => g.group_id)); return }
    forgetGroupBadges(profile.id)
  }
  return (
    <div className="gb-equip">
      <div className="gb-row">
        {rows.map((g) => {
          const on = wear.includes(g.group_id)
          return <GroupBadgeChip key={g.group_id} g={g} active={on} disabled={!on && wear.length >= 3} onClick={() => save(on ? wear.filter((x) => x !== g.group_id) : [...wear, g.group_id])} />
        })}
      </div>
      <span className="muted tiny">Tap to wear or remove. Up to 3.</span>
      {err && <span className="pc-err" role="alert">{err}</span>}
    </div>
  )
}

/* Name style, quick looks and the colours of the whole card, opened right next to your name. */
function NameStyleBtn({ form, setForm, preview, profile }) {
  const looked = LOOKS.find(([, , v]) => Object.entries(v).every(([k, x]) => (form[k] || '') === x))?.[0]
  const surprise = () => {
    const [, , v] = LOOKS[1 + Math.floor(Math.random() * (LOOKS.length - 1))]
    const decos = decoIds()
    const one = (list) => list[Math.floor(Math.random() * list.length)]
    setForm((f) => ({ ...f, ...v, deco: makeDeco(one(decos), Math.random() < 0.5), name_font: one(NAME_FONTS)[0], name_effect: one(NAME_EFFECTS)[0], accent_color: one(ACCENTS), name_color2: Math.random() < 0.5 ? one(ACCENTS) : '' }))
  }
  const reset = () => setForm((f) => ({ ...f, ...Object.fromEntries(STYLE_KEYS.map((k) => [k, profile[k] ?? ''])), deco: profile.deco || 'none', name_font: profile.name_font || 'default', name_effect: profile.name_effect || 'none', card_theme: profile.card_theme || 'default' }))
  return (
    <PopBtn btnClass="pf-edit-style" btnLabel="Change name style" btn={<Icon name="type" size={14} />} popClass="pf-pop-style" label="Name style">
      <div className="pf-pop-head">
        <strong>Look</strong>
        <span><button type="button" className="ghost small" onClick={surprise}><Icon name="sparkle" size={13} /> Surprise me</button><button type="button" className="ghost small" onClick={reset}>Undo</button></span>
      </div>
      <div className="pc-looks">
        {LOOKS.map(([id, label, v]) => {
          const t = themeColors(v.card_theme)
          return (
            <button type="button" key={id} className={looked === id ? 'on' : ''} aria-pressed={looked === id} onClick={() => setForm((f) => ({ ...f, ...v, accent_color: v.accent_color || f.accent_color }))}>
              <span className="pc-look-bar" style={{ background: t ? `linear-gradient(135deg, ${t[0]}, ${t[1]})` : form.banner_color }} />
              <Name profile={{ display_name: label, accent_color: v.accent_color || form.accent_color, name_color2: v.name_color2 || '', name_font: v.name_font }} />
            </button>
          )
        })}
      </div>
      <NameStyle form={form} setForm={setForm} preview={preview} inCard />
    </PopBtn>
  )
}

/* The card's theme and banner colour, opened from the corner of the banner. */
function ThemeBtn({ form, setForm }) {
  return (
    <PopBtn btnClass="pf-edit-theme" btnLabel="Change card colours" btn={<><Icon name="layout" size={14} /><span>Card colours</span></>} popClass="pf-pop-theme" label="Card colours">
      <div className="pf-pop-head"><strong>Card theme</strong></div>
      <div className="opt-grid wide">
        {CARD_THEMES.map(([id, label, [c1, c2]]) => (
          <button type="button" key={id} className={`opt theme ${form.card_theme === id ? 'on' : ''}`} onClick={() => setForm((f) => ({ ...f, card_theme: id }))} aria-pressed={form.card_theme === id}>
            <span className="theme-chip" style={{ background: id === 'default' ? form.banner_color : `linear-gradient(135deg, ${c1}, ${c2})` }} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <ColorPicker label={form.card_theme === 'default' ? 'Banner colour' : 'Banner colour (used with "Your banner")'} value={form.banner_color} presets={BANNERS} onChange={(v) => setForm((f) => ({ ...f, banner_color: v }))} />
    </PopBtn>
  )
}

function TimezoneField({ value, onChange }) {
  const now = useMinute()
  const device = deviceZone()
  const zones = zoneList()
  return (
    <div className="pc-field tz-field">
      <label htmlFor="tz-pick">Time zone</label>
      <div className="row nowrap tight">
        <select id="tz-pick" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Don't show my time</option>
          {value && !zones.includes(value) && <option value={value}>{value}</option>}
          {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
        </select>
        {device && value !== device && <button type="button" className="ghost small" onClick={() => onChange(device)}>Use my device</button>}
      </div>
      <span className="muted tiny">{value ? `It is ${localTime(value, now)} for you there. People see this on your profile and in member lists.` : 'Others can see your local time on your profile. Off by default.'}</span>
    </div>
  )
}

/* Name style: a live preview, then every font and effect drawn with your own name so you can see before you choose. */
export function NameStyle({ form, setForm, preview, inCard = false }) {
  const name = preview.display_name || preview.username || 'Your name'
  const cur = { ...preview, display_name: name, name_font: form.name_font, name_effect: form.name_effect, accent_color: form.accent_color, name_color2: form.name_color2 }
  return (
    <Section title="Name style" hint="Fonts use what is already on each device, so they can look a little different from one device to another.">
      {!inCard && <div className="ns-preview" aria-label="Preview of your name">
        <div className="ns-row ns-sample"><Name profile={cur} /></div>
        <div className="ns-row ns-sample ns-chat"><Avatar profile={{ ...preview, deco: 'none' }} size={28} /><Name profile={cur} /><span className="muted tiny">Today at 8:42 PM</span></div>
      </div>}
      <div className="pc-sub">Font</div>
      <div className="ns-grid" role="radiogroup" aria-label="Name font">
        {NAME_FONTS.map(([id, label]) => (
          <button type="button" key={id} role="radio" aria-checked={(form.name_font || 'default') === id} className={`ns-opt ${(form.name_font || 'default') === id ? 'on' : ''}`} onClick={() => setForm((f) => ({ ...f, name_font: id }))}>
            <Name profile={{ ...cur, name_font: id, name_effect: 'none' }} />
            <span className="ns-label">{label}</span>
          </button>
        ))}
      </div>
      <div className="pc-sub">Effect</div>
      <div className="ns-grid" role="radiogroup" aria-label="Name effect">
        {NAME_EFFECTS.map(([id, label]) => (
          <button type="button" key={id} role="radio" aria-checked={(form.name_effect || 'none') === id} className={`ns-opt ${(form.name_effect || 'none') === id ? 'on' : ''}`} onClick={() => setForm((f) => ({ ...f, name_effect: id }))}>
            <Name profile={{ ...cur, name_effect: id }} />
            <span className="ns-label">{label}</span>
          </button>
        ))}
      </div>
      <div className="colors-stack">
        <ColorPicker label="Name colour" value={form.accent_color} presets={ACCENTS} onChange={(v) => setForm((f) => ({ ...f, accent_color: v }))} />
        <ColorPicker label="Name gradient (second colour)" value={form.name_color2} presets={ACCENTS} noneLabel="No gradient" onChange={(v) => setForm((f) => ({ ...f, name_color2: v }))} />
      </div>
    </Section>
  )
}

export function DecoPicker({ value, preview, onChange }) {
  const [group, setGroup] = useState('All')
  const cur = parseDeco(value)
  const list = group === 'All' ? DECO_LIST : DECO_LIST.filter((d) => d[2] === group)
  return (
    <Section title="Avatar decoration" hint="Artwork around your picture.">
      <div className="chip-row" role="tablist" aria-label="Decoration collections">
        {['All', ...DECO_COLLECTIONS].map((c) => (
          <button type="button" role="tab" aria-selected={group === c} key={c} className={`chip ${group === c ? 'on' : ''}`} onClick={() => setGroup(c)}>{c}</button>
        ))}
      </div>
      <div className="opt-grid deco-grid">
        <button type="button" className={`opt ${cur.id === 'none' ? 'on' : ''}`} onClick={() => onChange('none')} aria-pressed={cur.id === 'none'}>
          <span className="deco-demo"><Avatar profile={{ ...preview, deco: 'none' }} size={40} /></span>
          <span>None</span>
        </button>
        {list.map(([id, label, , , anim]) => (
          <button type="button" key={id} className={`opt ${cur.id === id ? 'on' : ''}`} onClick={() => onChange(makeDeco(id, cur.id === id ? cur.animated : false))} aria-pressed={cur.id === id}>
            <span className="deco-demo"><Avatar profile={{ ...preview, deco: id, }} size={44} /></span>
            <span>{label}</span>
            {anim && <span className="deco-anim-tag">Animated option</span>}
          </button>
        ))}
      </div>
      {cur.info && cur.info[4] && (
        <div className="deco-switch" role="group" aria-label={`${cur.info[1]} style`}>
          <span className="deco-switch-label">{cur.info[1]}</span>
          <div className="seg">
            <button type="button" className={!cur.animated ? 'on' : ''} aria-pressed={!cur.animated} onClick={() => onChange(makeDeco(cur.id, false))}>Still</button>
            <button type="button" className={cur.animated ? 'on' : ''} aria-pressed={cur.animated} onClick={() => onChange(makeDeco(cur.id, true))}>Animated</button>
          </div>
        </div>
      )}
    </Section>
  )
}

export default function ProfileCustomize({ tab, form, setForm, links, setLinks, busy, pick, error, preview, profile, dirty, onSave, onCancel, nameError, userError = '' }) {
  const img = useImageEdit({ pick, setForm, busy })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return (
    <>
      <div className={"pc" + (tab === "profile" ? " solo" : "")}>
        <div className="pc-main">
          {tab === 'profile' ? (
            <>
              <CardBody profile={{ ...preview, socials: links.map(normalizeUrl).filter(Boolean).map((url) => ({ url })) }} founder={false} size={84} flat edit={{ ...img.edit, slots: { nameStyle: <NameStyleBtn form={form} setForm={setForm} preview={preview} profile={profile} />, theme: <ThemeBtn form={form} setForm={setForm} />, status: <StatusPick form={form} setForm={setForm} />, deco: <DecoBtn form={form} setForm={setForm} preview={preview} />, badges: <BadgeInline profile={profile} form={form} setForm={setForm} />, groupBadges: <GroupBadgeEquip profile={profile} />, bubble: (
                <label className="bubble editable"><span className="sr-only">Status message</span>
                  <input value={form.status_text || ''} onChange={set('status_text')} maxLength={60} placeholder="What are you up to?" />
                </label>
              ) }, fields: { form, set, setForm, links, setLinks, profile, nameError, userError, extra: (
                <>
                  <TimezoneField value={form.timezone || ''} onChange={(v) => setForm((f) => ({ ...f, timezone: v }))} />
                  <p className="muted tiny pf-hint">Hover your picture or banner to swap it. The dot on your picture sets your status, the sparkle sets its decoration, the T button next to your name sets its style and colour, and your badges can be reordered or hidden right where they show. Pictures are square (128 px or more), banners 680 x 240 works best. PNG, JPG, GIF or WebP up to 8 MB. Animated ones keep moving but are not cropped.</p>
                </>
              ) } }} />
            </>
          ) : null}
          {error && <div className="error" role="alert">{error}</div>}
        </div>
        {img.nodes}
      </div>
      <div className="modal-foot pc-foot">
        <span className={'pc-dirty' + (dirty ? ' on' : '')} role="status">{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
        <button className="ghost" onClick={onCancel}>{dirty ? 'Discard' : 'Close'}</button>
        <button className="primary" onClick={onSave} disabled={Boolean(busy) || !dirty || !!nameError}>Save changes</button>
      </div>
    </>
  )
}
