import { useRef, useState } from 'react'
import Avatar from './Avatar.jsx'
import Icon from './Icon.jsx'
import ColorPicker, { ACCENTS, BANNERS } from './ColorPicker.jsx'
import { CardBody } from './ProfileUI.jsx'
import { NAME_FONTS, NAME_EFFECTS, CARD_THEMES, Name, themeColors } from '../cosmetics.jsx'
import { STATUSES } from '../status.js'
import { BADGES, badgeIds, applyPrefs } from '../badges.jsx'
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
      onBanner: () => bannerIn.current?.click(),
      onAvatar: () => avatarIn.current?.click(),
      onRemoveBanner: () => setForm((f) => ({ ...f, banner_url: null })),
      onRemoveAvatar: () => setForm((f) => ({ ...f, avatar_url: null })),
    },
    nodes: (
      <>
        {input(bannerIn, 'banner')}{input(avatarIn, 'avatar')}
        {crop && <ImageCropper kind={crop.kind} file={crop.file} onCancel={() => setCrop(null)} onDone={(f) => { const k = crop.kind; setCrop(null); pick(k, f) }} />}
      </>
    ),
  }
}

function Previews({ preview, links, view, setView, edit, showHint }) {
  const sam = { id: 'sam', username: 'sam', display_name: 'Sam', accent_color: '#7cc4ff' }
  const withLinks = { ...preview, socials: links.map(normalizeUrl).filter(Boolean).map((url) => ({ url })) }
  const st = STATUSES.find((s) => s.id === preview.status)
  return (
    <aside className="pc-preview" aria-label="Preview">
      <div className="seg" role="tablist" aria-label="Preview">
        {[['card', 'Card'], ['chat', 'Chat'], ['list', 'Members']].map(([id, l]) => <button key={id} role="tab" type="button" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{l}</button>)}
      </div>
      {view === 'card' && <CardBody profile={withLinks} founder={false} size={72} flat edit={showHint ? edit : undefined} />}
      {view === 'card' && showHint && <p className="muted tiny pc-edit-note">Hover your picture or banner to change it. Pictures: square, at least 128 x 128. Banners: 680 x 240 works best. PNG, JPG, GIF or WebP up to 8 MB. Animated GIFs and WebPs are supported on both and keep moving, but are not cropped.</p>}
      {view === 'chat' && (
        <div className="pc-surface pc-chat">
          <div className="pv-msg"><Avatar profile={sam} size={36} /><div><div className="pv-head"><Name profile={sam} /><span className="muted tiny">Today at 12:46</span></div><p>Game night later?</p></div></div>
          <div className="pv-msg"><Avatar profile={preview} size={36} /><div><div className="pv-head"><Name profile={preview} /><span className="muted tiny">Today at 12:48</span></div><p>Yes! I'll bring snacks.</p></div></div>
        </div>
      )}
      {view === 'list' && (
        <div className="pc-surface pc-list">
          <div className="pv-label">Online, 2</div>
          <div className="pv-row"><Avatar profile={sam} size={32} status /><span className="pv-who"><Name profile={sam} /></span></div>
          <div className="pv-row on"><Avatar profile={preview} size={32} status /><span className="pv-who"><Name profile={preview} /><small className="muted">{preview.status_text || st?.label || ''}</small></span></div>
        </div>
      )}
    </aside>
  )
}

/* Badges: put them in the order you like and hide the ones you do not want to show. Staff powers never depend on what is shown. */
function BadgePrefs({ profile, form, setForm }) {
  const own = badgeIds({ ...profile, badge_prefs: {} }, { all: true })
  const prefs = form.badge_prefs || {}
  const hidden = new Set(prefs.hidden || [])
  const ordered = applyPrefs(own, { order: prefs.order, hidden: [] })
  if (!own.length) return null
  const write = (order, hide) => setForm((f) => ({ ...f, badge_prefs: { order, hidden: [...hide] } }))
  const move = (id, d) => {
    const i = ordered.indexOf(id), j = i + d
    if (j < 0 || j >= ordered.length) return
    const next = [...ordered]; [next[i], next[j]] = [next[j], next[i]]
    write(next, hidden)
  }
  const toggle = (id) => { const h = new Set(hidden); h.has(id) ? h.delete(id) : h.add(id); write(ordered, h) }
  const shown = ordered.length - ordered.filter((id) => hidden.has(id)).length
  return (
    <Section title="Badges" hint={`Use the arrows to change the order, which is also the order people see. Hide any you would rather not show. ${shown} of ${ordered.length} showing.`}>
      <ul className="bp-list">
        {ordered.map((id, i) => {
          const b = BADGES[id]
          const off = hidden.has(id)
          return (
            <li key={id} className={off ? 'off' : ''}>
              <span className="bchip bp-chip" style={{ '--bc': b.color, '--bs': '26px' }}><Icon name={b.icon} size={17} /></span>
              <span className="bp-text"><strong>{b.label}</strong><span className="muted tiny">{b.desc}</span></span>
              <span className="bp-tools">
                <button type="button" className="icon-btn" aria-label={`Move ${b.label} earlier`} disabled={i === 0} onClick={() => move(id, -1)}><Icon name="chevup" size={14} /></button>
                <button type="button" className="icon-btn" aria-label={`Move ${b.label} later`} disabled={i === ordered.length - 1} onClick={() => move(id, 1)}><Icon name="chevron" size={14} /></button>
                <button type="button" className="icon-btn" aria-label={off ? `Show ${b.label}` : `Hide ${b.label}`} aria-pressed={off} title={off ? 'Hidden. Click to show' : 'Showing. Click to hide'} onClick={() => toggle(id)}><Icon name={off ? 'eyeoff' : 'eye'} size={14} /></button>
              </span>
            </li>
          )
        })}
      </ul>
    </Section>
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
export function NameStyle({ form, setForm, preview }) {
  const name = preview.display_name || preview.username || 'Your name'
  const cur = { ...preview, display_name: name, name_font: form.name_font, name_effect: form.name_effect, accent_color: form.accent_color, name_color2: form.name_color2 }
  return (
    <Section title="Name style" hint="Fonts use what is already on each device, so they can look a little different from one device to another.">
      <div className="ns-preview" aria-label="Preview of your name">
        <div className="ns-row ns-sample"><Name profile={cur} /></div>
        <div className="ns-row ns-sample ns-chat"><Avatar profile={{ ...preview, deco: 'none' }} size={28} /><Name profile={cur} /><span className="muted tiny">Today at 8:42 PM</span></div>
      </div>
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

export default function ProfileCustomize({ tab, form, setForm, links, setLinks, busy, pick, error, preview, profile, dirty, onSave, onCancel, nameError }) {
  const [view, setView] = useState('card')
  const img = useImageEdit({ pick, setForm, busy })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const shown = links.filter((l) => l.trim()).length
  const looked = LOOKS.find(([, , v]) => Object.entries(v).every(([k, x]) => (form[k] || '') === x))?.[0]
  const surprise = () => {
    const [, , v] = LOOKS[1 + Math.floor(Math.random() * (LOOKS.length - 1))]
    const decos = decoIds()
    const pickOne = (list) => list[Math.floor(Math.random() * list.length)]
    setForm((f) => ({ ...f, ...v, deco: makeDeco(pickOne(decos), Math.random() < 0.5), name_font: pickOne(NAME_FONTS)[0], name_effect: pickOne(NAME_EFFECTS)[0], accent_color: pickOne(ACCENTS), name_color2: Math.random() < 0.5 ? pickOne(ACCENTS) : '' }))
  }
  const resetStyle = () => setForm((f) => ({ ...f, ...Object.fromEntries(STYLE_KEYS.map((k) => [k, profile[k] ?? ''])), deco: profile.deco || 'none', name_font: profile.name_font || 'default', name_effect: profile.name_effect || 'none', card_theme: profile.card_theme || 'default', name_color2: profile.name_color2 || '' }))
  return (
    <>
      <div className="pc">
        <div className="pc-main">
          {tab === 'profile' ? (
            <>
              <Section title="About you">
                <label className="pc-field">Display name <Counter value={form.display_name} max={32} />
                  <input value={form.display_name} onChange={set('display_name')} maxLength={32} aria-invalid={!!nameError} />
                  {nameError && <span className="pc-err">{nameError}</span>}
                </label>
                <label className="pc-field">Pronouns<Counter value={form.pronouns || ''} max={20} />
                  <input value={form.pronouns || ''} onChange={set('pronouns')} maxLength={20} placeholder="she/her, he/him, they/them…" />
                </label>
                <TimezoneField value={form.timezone || ''} onChange={(v) => setForm((f) => ({ ...f, timezone: v }))} />
                <label className="pc-field">About me <Counter value={form.bio || ''} max={200} />
                  <textarea value={form.bio || ''} onChange={set('bio')} maxLength={200} rows={3} placeholder="Tell people a little about you" />
                </label>
              </Section>
              <Section title="Status" hint="Others see this next to your name.">
                <div className="pc-status" role="radiogroup" aria-label="Status">
                  {STATUSES.map((s) => (
                    <button type="button" key={s.id} role="radio" aria-checked={form.status === s.id} className={form.status === s.id ? 'on' : ''} onClick={() => setForm((f) => ({ ...f, status: s.id }))} title={s.desc}>
                      <i style={{ background: s.color }} />{s.label}
                    </button>
                  ))}
                </div>
                <label className="pc-field">Status message <Counter value={form.status_text || ''} max={60} />
                  <input value={form.status_text || ''} onChange={set('status_text')} maxLength={60} placeholder="What are you up to?" />
                </label>
              </Section>
              <BadgePrefs profile={profile} form={form} setForm={setForm} />
              <Section title="Links" hint={`Up to 5, shown on your card. ${shown}/5 used.`}>
                <div className="links-edit">
                  {links.map((l, i) => {
                    const bad = l.trim() && !normalizeUrl(l)
                    return (
                      <div className={'link-input' + (bad ? ' bad' : '')} key={i}>
                        <Icon name="link" size={14} />
                        <input value={l} onChange={(e) => setLinks((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? 'youtube.com/@you' : 'Another link'} maxLength={200} autoCapitalize="none" spellCheck="false" aria-label={`Link ${i + 1}`} aria-invalid={!!bad} />
                      </div>
                    )
                  })}
                </div>
              </Section>
            </>
          ) : (
            <>
              <Section title="Quick looks" hint="Start from a look, then change anything below." action={<button type="button" className="ghost small" onClick={surprise}><Icon name="sparkle" size={14} /> Surprise me</button>}>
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
              </Section>
              <DecoPicker value={form.deco || 'none'} preview={preview} onChange={(v) => setForm((f) => ({ ...f, deco: v }))} />
              <NameStyle form={form} setForm={setForm} preview={preview} />
              <Section title="Profile card">
                <div className="opt-grid wide">
                  {CARD_THEMES.map(([id, label, [c1, c2]]) => (
                    <button type="button" key={id} className={`opt theme ${form.card_theme === id ? 'on' : ''}`} onClick={() => setForm((f) => ({ ...f, card_theme: id }))} aria-pressed={form.card_theme === id}>
                      <span className="theme-chip" style={{ background: id === 'default' ? form.banner_color : `linear-gradient(135deg, ${c1}, ${c2})` }} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
                <ColorPicker label={form.card_theme === 'default' ? 'Banner colour' : 'Banner colour (used when the card theme is "Your banner")'} value={form.banner_color} presets={BANNERS} onChange={(v) => setForm((f) => ({ ...f, banner_color: v }))} />
              </Section>
              <button type="button" className="ghost small pc-reset" onClick={resetStyle}>Undo style changes</button>
            </>
          )}
          {error && <div className="error" role="alert">{error}</div>}
        </div>
        <Previews preview={preview} links={links} view={view} setView={setView} edit={img.edit} showHint={tab === 'profile'} />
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
