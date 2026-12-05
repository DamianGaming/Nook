import { desktop } from '../desktop.js'
import { confirmDialog, promptDialog, notify as toast } from '../dialog.jsx'
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { usePrefs, setPrefs } from '../prefs.js'
import Mascot from './Mascot.jsx'
import { normalizeUrl, linksOf, hostLabel } from '../socials.js'
import { NAME_FONTS, CARD_THEMES, Name } from '../cosmetics.jsx'
import { CardBody } from './ProfileUI.jsx'
import ProfileCustomize from './ProfileCustomize.jsx'
import ImageCropper, { isAnimatedImage } from './ImageCropper.jsx'
import { parseSpec, exportSpec, specSummary, templateCode } from '../groupSpec.js'
import Automod from './Automod.jsx'
import Bans from './Bans.jsx'
import Webhooks from './Webhooks.jsx'
import { ToolSwitches } from './GroupTools.jsx'
import Devices from './Devices.jsx'
import SoundTrim from './SoundTrim.jsx'
import Insights from './Insights.jsx'
import RolesTab, { MemberRoles, PermEditor as PermGroups, RoleDot, useRoles } from './Roles.jsx'
import ColorPicker, { ACCENTS, BANNERS } from './ColorPicker.jsx'
import { supabase } from '../supabase.js'
import { uploadMedia, removeMedia } from '../upload.js'
import Avatar, { GroupIcon } from './Avatar.jsx'
import Icon from './Icon.jsx'
import { inviteUrl } from '../embeds.jsx'
import { sendDM } from '../sendDM.js'
import { AuditLog } from './ModerationUI.jsx'
import { getTheme, setTheme } from '../theme.js'
import { pushSupported, pushEnabled, enablePush, disablePush } from '../push.js'
import { loadCustomEmoji } from '../emoji.js'
import { playCustom, pathOfSound } from '../call/fx.js'
import { dropSoundCache } from '../call/mySounds.js'
import { loadStickers } from '../stickers.js'
import { isMissingDb } from '../dbErrors.js'
const TwoFactorPanel = lazy(() => import('./TwoFactor.jsx').then((m) => ({ default: m.TwoFactorPanel })))
const EncryptionPanel = lazy(() => import('./Encryption.jsx').then((m) => ({ default: m.EncryptionPanel })))

const VoiceSettingsBody = lazy(() => import('./VoiceSettings.jsx').then((m) => ({ default: m.VoiceSettingsBody })))
const SETTINGS_TABS = [
  ['profile', 'user', 'My profile'],
  ['account', 'key', 'Account and privacy'],
  ['look', 'sparkle', 'Appearance'],
  ['notify', 'bell', 'Notifications'],
  ['voice', 'headphones', 'Voice and video'],
  ['about', 'heart', 'About'],
]
// Two settings pages share one tab and switch with a small control at the top.
const TAB_HOME = { style: 'profile', privacy: 'account' }
const TAB_PARTS = { account: [['account', 'Account'], ['privacy', 'Privacy and safety']] }

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function RulesModal({ onClose }) {
  return (
    <Modal title="Rules, privacy and terms" onClose={onClose}>
      <div className="form prose">
        <p className="muted">Nook is built to be a friendly place for everyone. These pages explain how it works and what we expect.</p>
        <div className="legal-list">
          <a className="legal-row" href="#/rules" onClick={onClose}><Icon name="shield" size={16} /><span><strong>Community guidelines</strong><small>What is and is not okay here</small></span></a>
          <a className="legal-row" href="#/terms" onClick={onClose}><Icon name="copy2" size={16} /><span><strong>Terms of Service</strong><small>The agreement for using Nook</small></span></a>
          <a className="legal-row" href="#/privacy" onClick={onClose}><Icon name="lock" size={16} /><span><strong>Privacy Policy</strong><small>What we store, why, and your choices</small></span></a>
          <a className="legal-row" href="#/safety" onClick={onClose}><Icon name="heart" size={16} /><span><strong>Safety centre</strong><small>Reporting, blocking and getting help</small></span></a>
          <a className="legal-row" href="#/copyright" onClick={onClose}><Icon name="flag" size={16} /><span><strong>Copyright and takedowns</strong><small>Report content that infringes your rights</small></span></a>
        </div>
      </div>
    </Modal>
  )
}

const STATUSES = [
  ['online', 'Online'],
  ['idle', 'Idle'],
  ['dnd', 'Do not disturb'],
  ['invisible', 'Invisible'],
]

/* The group's banner and picture, edited right on a little preview: hover to change, crop windows like Discord. */
// A group can offer one badge that members choose to wear on their profile.
function GroupBadgeEditor({ group }) {
  const [row, setRow] = useState(null)
  const [label, setLabel] = useState('')
  const [color, setColor] = useState('#7c8cff')
  const [icon, setIcon] = useState('')
  const pic = useRef(null)
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let off = false
    Promise.resolve(supabase.from('groups').select('badge_on, badge_label, badge_color, badge_icon').eq('id', group.id).maybeSingle()).then(({ data, error }) => {
      if (off) return
      setRow(error ? false : data || {})
      if (data) { setOn(!!data.badge_on); setLabel(data.badge_label || ''); setColor(data.badge_color || '#7c8cff'); setIcon(data.badge_icon || '') }
    }).catch(() => !off && setRow(false))
    return () => { off = true }
  }, [group.id])
  if (row === null || row === false) return null
  async function save(nextOn) {
    setBusy(true)
    const { error } = await supabase.rpc('set_group_badge', { gid: group.id, enabled: nextOn, blabel: label, bcolor: color, bicon: icon || null })
    setBusy(false)
    if (error) return toast(error.message, 'error')
    setOn(nextOn); toast(nextOn ? 'Group badge saved' : 'Group badge turned off', 'success')
  }
  async function pickIcon(file) {
    if (!file) return
    if (file.size > 256 * 1024) return toast('Badge pictures must be under 256 KB.', 'error')
    setBusy(true)
    try {
      const { data } = await supabase.auth.getSession()
      const uid = data?.session?.user?.id
      if (!uid) throw new Error('Sign in again to upload.')
      setIcon(await uploadMedia(uid, file, 'role'))
    } catch (e) { toast(e.message || 'Upload failed.', 'error') }
    setBusy(false)
  }
  return (
    <section className="gbadge-edit" aria-label="Group badge">
      <div className="export-row">
        <span className="col"><strong>Group badge</strong><span className="muted tiny">Members can choose to show it on their profile, with this group named on hover.</span></span>
        <button type="button" role="switch" aria-checked={on} aria-label="Group badge" className={'adm-switch' + (on ? ' on' : '')} disabled={busy || (!on && !label.trim())} onClick={() => save(!on)}><i /></button>
      </div>
      <div className="gbadge-fields">
        <label>Badge name<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={24} placeholder="Crew" /></label>
        <ColorPicker label="Badge colour" value={color} presets={ACCENTS} onChange={(v) => setColor(v || '#7c8cff')} />
        <span className="gbadge-icon">
          <span className="bchip gbchip" style={{ '--bc': color, '--bs': '32px' }} aria-hidden="true">{icon ? <img src={icon} alt="" width="32" height="32" /> : <Icon name="users" size={18} />}</span>
          <input ref={pic} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => { pickIcon(e.target.files?.[0]); e.target.value = '' }} />
          <button type="button" className="ghost small" disabled={busy} onClick={() => pic.current?.click()}><Icon name="upload" size={14} /> {icon ? 'Change picture' : 'Upload picture'}</button>
          {icon && <button type="button" className="ghost small" disabled={busy} onClick={() => setIcon('')}>Remove</button>}
        </span>
        <button type="button" className="ghost small" disabled={busy || !label.trim()} onClick={() => save(on || true)}>{on ? 'Save badge' : 'Save and turn on'}</button>
      </div>
    </section>
  )
}

function ExportStructure({ group }) {
  async function run() {
    const [c, ch, r] = await Promise.all([
      supabase.from('categories').select('id, name, position').eq('group_id', group.id),
      supabase.from('channels').select('name, category_id, position, parent_id, topic, kind, slowmode, read_only').eq('group_id', group.id),
      supabase.from('group_roles').select('name, color, perms, pickable, hoist').eq('group_id', group.id),
    ])
    if (c.error || ch.error) return toast((c.error || ch.error).message, 'error')
    const file = exportSpec({ categories: c.data || [], channels: (ch.data || []).filter((x) => !x.parent_id), roles: r.data || [], welcome: group.welcome })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }))
    a.download = `nook-structure-${group.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  return (
    <div className="export-row">
      <span className="col"><strong>Save the layout</strong><span className="muted tiny">Download your categories, channels and role names so you can start another group from them (Create group, then Import).</span></span>
      <button type="button" className="ghost small" onClick={run}><Icon name="download" size={14} /> Export</button>
    </div>
  )
}

export function GroupBrand({ group, canIcon, canBanner, busy, onIcon, onBanner, onRemoveIcon, onRemoveBanner }) {
  const bannerIn = useRef(null)
  const iconIn = useRef(null)
  const [crop, setCrop] = useState(null)
  const choose = async (kind, f, send) => {
    if (await isAnimatedImage(f)) { toast('Animated picture kept as it is, so it keeps moving.'); return send(f) }
    setCrop({ kind, file: f, send })
  }
  const input = (ref, kind, send) => <input ref={ref} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) choose(kind, f, send) }} />
  return (
    <div className={"gbrand" + (crop?.kind === "gbanner" ? " cropping" : "")}>
      {input(bannerIn, 'gbanner', onBanner)}{input(iconIn, 'gicon', onIcon)}
      {crop?.kind === 'gbanner' ? (
        <ImageCropper inline kind="gbanner" file={crop.file} onCancel={() => setCrop(null)} onDone={(f) => { const send = crop.send; setCrop(null); send(f) }} />
      ) : (
        <div className={'gbrand-banner' + (canBanner ? ' editable' : '')} style={group.banner_url ? { backgroundImage: `url("${group.banner_url}")` } : undefined}>
        {!group.banner_url && <span className="muted small">No banner</span>}
        {canBanner && <button type="button" className="pf-edit-hit" disabled={busy} onClick={() => bannerIn.current?.click()} aria-label={group.banner_url ? 'Change banner' : 'Add a banner'}><span className="pf-edit-pill"><Icon name="image" size={14} />{busy ? 'Uploading…' : group.banner_url ? 'Change banner' : 'Add a banner'}</span></button>}
        {canBanner && group.banner_url && <button type="button" className="pf-edit-x" onClick={onRemoveBanner} aria-label="Remove banner" title="Remove banner"><Icon name="trash" size={14} /></button>}
      </div>
      )}
      <div className="gbrand-row">
        <span className={'gbrand-icon' + (canIcon ? ' editable' : '')}>
          <GroupIcon group={group} size={64} />
          {canIcon && <button type="button" className="pf-edit-av gbrand-av" disabled={busy} onClick={() => iconIn.current?.click()} aria-label="Change group picture"><Icon name="image" size={18} /><span>Change</span></button>}
          {canIcon && group.icon_url && <button type="button" className="pf-edit-avx" onClick={onRemoveIcon} aria-label="Remove group picture" title="Remove picture"><Icon name="x" size={12} /></button>}
        </span>
        <div className="col"><strong>{group.name}</strong><span className="muted tiny">{canIcon || canBanner ? 'Hover the banner or picture to change it. Animated GIFs and WebPs are supported and keep moving.' : 'Only people with the right powers can change these.'}</span></div>
      </div>
      {crop && crop.kind !== 'gbanner' && <ImageCropper kind={crop.kind} file={crop.file} onCancel={() => setCrop(null)} onDone={(f) => { const send = crop.send; setCrop(null); send(f) }} />}
    </div>
  )
}

function FilePick({ label, onFile, busy }) {
  const ref = useRef(null)
  return (
    <>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
      <button type="button" className="ghost small" disabled={busy} onClick={() => ref.current?.click()}>
        <Icon name="upload" size={14} /> {busy ? 'Uploading…' : label}
      </button>
    </>
  )
}

export function ProfileEditor({ profile, onClose, onSaved, onSignOut, initialTab = 'profile' }) {
  const [tab, setTab] = useState(initialTab)
  const [form, setForm] = useState({
    display_name: profile.display_name,
    bio: profile.bio,
    pronouns: profile.pronouns,
    timezone: profile.timezone || '',
    accent_color: profile.accent_color,
    banner_color: profile.banner_color,
    avatar_url: profile.avatar_url || null,
    banner_url: profile.banner_url || null,
    status: profile.status,
    status_text: profile.status_text,
    name_effect: profile.name_effect || 'none',
    deco: profile.deco || 'none',
    name_color2: profile.name_color2 || '',
    name_font: profile.name_font || 'default',
    card_theme: profile.card_theme || 'default',
    badge_prefs: profile.badge_prefs || {},
    username: profile.username,
  })
  const [links, setLinks] = useState(() => [...linksOf(profile).map((l) => l.url), '', '', '', '', ''].slice(0, 5))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  // account tab
  const [username, setUsername] = useState(profile.username)
  const [pw, setPw] = useState('')
  const [accMsg, setAccMsg] = useState('')
  const [accErr, setAccErr] = useState('')
  const [notify, setNotify] = useState(localStorage.getItem('nook-notify') === '1')
  const [blocked, setBlocked] = useState([])
  const [confirmDel, setConfirmDel] = useState('')
  const [rules, setRules] = useState(false)

  async function loadBlocked() {
    const { data: b } = await supabase.from('blocks').select('blocked').eq('blocker', profile.id)
    if (!b?.length) return setBlocked([])
    const { data: p } = await supabase.from('profiles').select('id, username, display_name').in('id', b.map((x) => x.blocked))
    setBlocked(p || [])
  }
  useEffect(() => {
    loadBlocked()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function pick(kind, file) {
    setError('')
    setBusy(kind)
    try {
      const url = await uploadMedia(profile.id, file, kind)
      setForm((f) => ({ ...f, [kind === 'avatar' ? 'avatar_url' : 'banner_url']: url }))
    } catch (e) {
      setError(e.message)
    }
    setBusy('')
  }

  async function save() {
    const clean = links.map(normalizeUrl).filter(Boolean)
    if (links.some((l) => l.trim()) && clean.length !== links.filter((l) => l.trim()).length) return setError('One of your links does not look right. Use a full web address.')
    const uname = (form.username || '').trim().toLowerCase()
    if (uname !== profile.username && !/^[a-z0-9_]{3,20}$/.test(uname)) return setError('Username: 3 to 20 letters, numbers or underscores.')
    const payload = { ...form, name_color2: form.name_color2 || null, timezone: form.timezone || null, username: uname }
    if (uname === profile.username) delete payload.username
    let { error } = await supabase.from('profiles').update({ ...payload, socials: clean.map((url) => ({ url })) }).eq('id', profile.id)
    if (error && /timezone/i.test(error.message)) {
      // The time zone column comes from update_v54.sql; until it has been run, everything else still saves.
      const { timezone, ...rest } = payload
      ;({ error } = await supabase.from('profiles').update({ ...rest, socials: clean.map((url) => ({ url })) }).eq('id', profile.id))
      if (!error && timezone) toast('Saved, but your time zone needs update_v54.sql to be run first.', 'error')
    }
    if (error && /socials/i.test(error.message)) {
      // The links column comes from update_v8.sql; until it has been run, everything else still saves.
      ;({ error } = await supabase.from('profiles').update(form).eq('id', profile.id))
      if (!error && clean.length) toast('Saved, but links need update_v8.sql to be run first.', 'error')
    }
    if (error && /deco|name_effect|name_color2|name_font|card_theme/i.test(error.message)) {
      // Style options come from update_v9.sql; until it has been run, the rest of the profile still saves.
      const { deco, name_effect, name_color2, name_font, card_theme, ...rest } = form
      ;({ error } = await supabase.from('profiles').update({ ...rest, socials: clean.map((url) => ({ url })) }).eq('id', profile.id))
      if (!error) toast('Saved, but profile styles need update_v9.sql, update_v10.sql, update_v36.sql and update_v55.sql to be run first.', 'error')
    }
    if (error && /badge_prefs/i.test(error.message)) {
      // Badge choices come from update_v68.sql; until it has been run, everything else still saves.
      const { badge_prefs, ...rest } = payload
      ;({ error } = await supabase.from('profiles').update({ ...rest, socials: clean.map((url) => ({ url })) }).eq('id', profile.id))
      if (!error) toast('Saved, but badge choices need update_v68.sql to be run first.', 'error')
    }
    if (error?.code === '23505') return setError('That username is taken.')
    if (error) return setError(error.message)
    if (profile.avatar_url && profile.avatar_url !== form.avatar_url) removeMedia(profile.avatar_url)
    if (profile.banner_url && profile.banner_url !== form.banner_url) removeMedia(profile.banner_url)
    onSaved()
    onClose()
  }

  async function saveUsername() {
    setAccErr('')
    setAccMsg('')
    const u = username.trim().toLowerCase()
    if (u === profile.username) return
    if (!/^[a-z0-9_]{3,20}$/.test(u)) return setAccErr('Username: 3–20 letters, numbers or underscores.')
    const { error } = await supabase.from('profiles').update({ username: u }).eq('id', profile.id)
    if (error) return setAccErr(error.code === '23505' ? 'That username is taken.' : error.message)
    setAccMsg('Username updated.')
    onSaved()
  }

  async function savePassword() {
    setAccErr('')
    setAccMsg('')
    if (pw.length < 8) return setAccErr('Password must be at least 8 characters.')
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) return setAccErr(error.message)
    setPw('')
    setAccMsg('Password changed.')
  }

  async function signOutOthers() {
    setAccErr(''); setAccMsg('')
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    error ? setAccErr(error.message) : setAccMsg('Signed out of every other device. This one stays signed in.')
  }

  const [look, setLook] = useState(getTheme())
  const [pushOn, setPushOn] = useState(false)
  useEffect(() => { if (pushSupported()) pushEnabled().then(setPushOn) }, [])
  async function togglePush(on) {
    setAccErr('')
    try {
      if (on) await enablePush(profile.id); else await disablePush()
      setPushOn(on)
    } catch (e) { setAccErr(e.message) }
  }

  async function toggleNotify(on) {
    if (on) {
      if (!('Notification' in window)) return setAccErr('This browser does not support notifications.')
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') return setAccErr('Notifications are blocked in your browser settings.')
    }
    localStorage.setItem('nook-notify', on ? '1' : '0')
    setNotify(on)
  }

  async function unblock(id) {
    await supabase.from('blocks').delete().eq('blocker', profile.id).eq('blocked', id)
    loadBlocked()
  }

  async function exportData() {
    const { data, error } = await supabase.rpc('export_my_data')
    if (error) return toast(error.message, 'error')
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `nook-data-${profile.username}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  async function deleteAccount() {
    if (confirmDel !== profile.username) return
    const { error } = await supabase.rpc('delete_my_account')
    if (error) return setAccErr(error.message)
    await supabase.auth.signOut()
  }

  const preview = { ...profile, ...form }
  const first = useRef(JSON.stringify([form, links]))
  const dirty = JSON.stringify([form, links]) !== first.current
  async function cancel() {
    if (dirty && !(await confirmDialog({ title: 'Discard your changes?', body: 'What you changed on your profile has not been saved.', confirmLabel: 'Discard', danger: true }))) return
    onClose()
  }
  const prefs = usePrefs()
  return (
    <Modal title="Settings" onClose={onClose} wide>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {SETTINGS_TABS.map(([id, icon, label]) => (
            <button key={id} className={(TAB_HOME[tab] || tab) === id ? 'on' : ''} onClick={() => setTab(id)} aria-current={(TAB_HOME[tab] || tab) === id ? 'page' : undefined}><Icon name={icon} size={15} /> <span>{label}</span></button>
          ))}
          {onSignOut && <button className="out" onClick={onSignOut}><Icon name="logout" size={15} /> <span>Sign out</span></button>}
        </nav>
        <div className="settings-pane" key={tab}>
      {TAB_PARTS[TAB_HOME[tab] || tab] && (
        <div className="seg subtabs" role="tablist" aria-label="Section">
          {TAB_PARTS[TAB_HOME[tab] || tab].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}
        </div>
      )}
      {tab === 'profile' ? (
        <ProfileCustomize tab={tab} form={form} setForm={setForm} links={links} setLinks={setLinks} busy={busy} pick={pick} error={error} preview={preview} profile={profile}
          dirty={dirty} nameError={form.display_name.trim() ? '' : 'Your display name cannot be empty.'} userError={form.username === profile.username || /^[a-z0-9_]{3,20}$/.test(form.username || '') ? '' : 'Username: 3 to 20 letters, numbers or underscores.'} onSave={save} onCancel={cancel} />
            ) : tab === 'account' ? (
        <div className="form account">
          <div className="section">Username</div>
          <div className="row nowrap">
            <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={20} />
            <button className="ghost" onClick={saveUsername} disabled={username === profile.username}>Change</button>
          </div>
          <div className="hint">Usernames can be changed once every 14 days.</div>

          <div className="section">Password</div>
          <div className="row nowrap">
            <input type="password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <button className="ghost" onClick={savePassword} disabled={!pw}>Update</button>
          </div>
          {(accErr || accMsg) && <div className={accErr ? 'error' : 'info'}>{accErr || accMsg}</div>}

          <div className="section">Signed-in devices</div>
          <div className="hint">Lost a phone or used a shared computer? This signs Nook out everywhere except here.</div>
          <Devices />
          <div className="row nowrap"><button className="ghost" onClick={signOutOthers}>Sign out all other devices</button></div>

          <div className="section">Your data</div>
          <div className="hint">Download a copy of your profile, groups, friends and the messages you wrote (up to 20,000 of each kind). Private messages are end-to-end encrypted, so those are exported as the sealed text we store.</div>
          <div className="row nowrap"><button className="ghost" onClick={exportData}>Download my data</button></div>

          <div className="section danger-zone">Delete account</div>
          <div className="hint">This permanently removes your profile and messages. Groups you founded pass to the longest-standing member, or are deleted if you are the only member. Type <code>{profile.username}</code> to confirm.</div>
          <div className="row nowrap">
            <input value={confirmDel} onChange={(e) => setConfirmDel(e.target.value)} placeholder={profile.username} />
            <button className="ghost danger" disabled={confirmDel !== profile.username} onClick={deleteAccount}>Delete</button>
          </div>
        </div>
      ) : tab === 'voice' ? (
        <Suspense fallback={<div className="form muted">Loading…</div>}><VoiceSettingsBody /></Suspense>
      ) : tab === 'look' ? (
        <div className="form account">
          <div className="section">Theme</div>
          <div className="choice-list" role="radiogroup" aria-label="Theme">
            {[['dark', 'Dark'], ['light', 'Light'], ['system', 'Match my device']].map(([id, l]) => (
              <button type="button" key={id} role="radio" aria-checked={look.mode === id} className={`choice ${look.mode === id ? 'on' : ''}`} onClick={() => { setTheme({ mode: id }); setLook(getTheme()) }}><strong>{l}</strong></button>
            ))}
          </div>
          <div className="section">Accent colour</div>
          <div className="theme-opts">
            <button type="button" className="ghost small" onClick={() => { setTheme({ accent: '' }); setLook(getTheme()) }} aria-pressed={!look.accent}>Default</button>
            {ACCENTS.map((c) => <button type="button" key={c} className="swatch" style={{ background: c }} aria-label={`Accent ${c}`} aria-pressed={look.accent === c} onClick={() => { setTheme({ accent: c }); setLook(getTheme()) }} />)}
          </div>
          <p className="muted tiny">Saved on this device only.</p>
        </div>
      ) : tab === 'notify' ? (
        <div className="form account">
          <div className="section">Notifications</div>
          <label className="switch-row">
            <span>Desktop notifications<span className="muted tiny">Alerts for new messages and calls when Nook is in the background.</span></span>
            <input type="checkbox" className="switch" checked={notify} onChange={(e) => toggleNotify(e.target.checked)} />
          </label>
          {pushSupported() && (
            <label className="switch-row">
              <span>Alerts when Nook is closed<span className="muted tiny">Get a notification on this device even when the tab is shut. Turn it on per device. Encrypted DMs only say "New message".</span></span>
              <input type="checkbox" className="switch" checked={pushOn} onChange={(e) => togglePush(e.target.checked)} />
            </label>
          )}
          <div className="section">Messages</div>
          <label className="switch-row">
            <span>Link previews<span className="muted tiny">Show a small card under links in group channels. Nook fetches the page for you, so the other site never sees you.</span></span>
            <input type="checkbox" className="switch" checked={prefs.linkPreviews} onChange={(e) => setPrefs({ linkPreviews: e.target.checked })} />
          </label>
          <div className="section">Sounds</div>
          <label className="switch-row">
            <span>Call and message sounds<span className="muted tiny">Joining, leaving, muting, ringing and new messages.</span></span>
            <input type="checkbox" className="switch" checked={prefs.sounds} onChange={(e) => setPrefs({ sounds: e.target.checked })} />
          </label>
          <label>
            Sound volume <span className="muted tiny">{Math.round(prefs.soundVolume * 100)}%</span>
            <input type="range" min="0" max="1" step="0.05" value={prefs.soundVolume} disabled={!prefs.sounds} onChange={(e) => setPrefs({ soundVolume: Number(e.target.value) })} />
          </label>
          {accErr && <div className="error">{accErr}</div>}
        </div>
      ) : tab === 'privacy' ? (
        <div className="form account">
          <div className="section">Blocked people</div>
          {blocked.length === 0 && <div className="muted small">You have not blocked anyone.</div>}
          {blocked.map((b) => (
            <div className="row between item" key={b.id}>
              <span>{b.display_name || b.username} <span className="muted small">@{b.username}</span></span>
              <button className="ghost small" onClick={() => unblock(b.id)}>Unblock</button>
            </div>
          ))}
          <Suspense fallback={null}><TwoFactorPanel /></Suspense>
          <Suspense fallback={<div className="muted small">Loading…</div>}><EncryptionPanel me={profile} /></Suspense>
          <div className="section">Rules and privacy</div>
          <button className="ghost" onClick={() => setRules(true)}><Icon name="shield" size={15} /> Guidelines, terms and privacy</button>
        </div>
      ) : (
        <div className="form account about">
          <div className="about-head"><Mascot mood="happy" size={72} animated /><div><strong>Nook</strong><div className="muted small">Group chats and DMs. No servers, no fuss.</div></div></div>
          {desktop && <DesktopUpdates />}
          <div className="section">Help</div>
          <button className="ghost" onClick={() => setRules(true)}><Icon name="shield" size={15} /> Guidelines, terms and privacy</button>
          <div className="hint">Report a message from the flag button on it. Block someone from their profile.</div>
        </div>
      )}
        </div>
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </Modal>
  )
}

// The desktop app's update status: what version you have, whether a newer one is downloading or ready.
function DesktopUpdates() {
  const [st, setSt] = useState(null)
  useEffect(() => {
    desktop.getUpdateState?.().then(setSt, () => {})
    return desktop.onUpdateState?.(setSt)
  }, [])
  if (!st) return null
  const when = st.lastCheck ? new Date(st.lastCheck).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''
  const line = !st.packaged ? 'Updates are checked in the installed app.'
    : st.state === 'ready' ? `Nook ${st.version} is ready. Restart to finish updating.`
    : st.state === 'downloading' ? `Downloading Nook ${st.version || ''}… ${st.percent || 0}%`
    : st.state === 'checking' ? 'Checking for updates…'
    : st.state === 'error' ? 'The last check did not work. It will try again soon.'
    : `You have the latest version.${when ? ` Last checked ${when}.` : ''}`
  return (
    <>
      <div className="section">Desktop app</div>
      <div className="row between item">
        <span><strong>Nook {st.current}</strong><br /><span className="muted small" role="status">{line}</span></span>
        {st.state === 'ready'
          ? <button className="primary small" onClick={() => desktop.installUpdate()}>Restart and update</button>
          : <button className="ghost small" disabled={st.state === 'checking' || st.state === 'downloading'} onClick={() => desktop.checkUpdates()}>Check now</button>}
      </div>
      {st.state === 'downloading' && <div className="upd-bar" aria-hidden="true"><span style={{ transform: `scaleX(${(st.percent || 0) / 100})` }} /></div>}
    </>
  )
}

const GROUP_TEMPLATES = [
  ['', 'Blank', 'One channel, set up your own'],
  ['friends', 'Friends', 'Hangout, memes, media, plans'],
  ['study', 'Study group', 'Homework help, resources, exam prep'],
  ['gaming', 'Gaming', 'Lobby, game channels, pick-your-game roles'],
  ['community', 'Community', 'Announcements, introductions, questions'],
]

export function GroupModal({ onClose, onDone }) {
  const [tab, setTab] = useState('create')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [tpl, setTpl] = useState('')
  const [spec, setSpec] = useState('')
  const fileIn = useRef(null)
  const [link, setLink] = useState('')
  const [looking, setLooking] = useState(false)
  const [manual, setManual] = useState(false)
  async function lookUp() {
    const code = templateCode(link)
    if (!code) return setError('Paste a Discord template link, like discord.new/AbC123.')
    setError(''); setLooking(true)
    try {
      const r = await fetch(`https://discord.com/api/v9/guilds/templates/${code}`)
      if (r.status === 404) throw new Error('Discord could not find that template. Check the link.')
      if (!r.ok) throw new Error('Discord did not answer. Try again in a moment.')
      const j = await r.json()
      setSpec(JSON.stringify(j))
      if (!name.trim() && j.name) setName(String(j.name).slice(0, 40))
    } catch (e) {
      setManual(true)
      setError(e.message === 'Failed to fetch' ? 'Your browser could not reach Discord from here. Open the link below, copy what you see and paste it in the box that just appeared.' : e.message)
    } finally { setLooking(false) }
  }
  const specInfo = useMemo(() => { if (!spec.trim()) return null; try { return { spec: parseSpec(spec) } } catch (e) { return { error: e.message } } }, [spec])
  async function importGroup(e) {
    e.preventDefault()
    if (!specInfo?.spec) return
    const { data, error } = await supabase.rpc('create_group', { group_name: name.trim() })
    if (error) return setError(error.message)
    const t = await supabase.rpc('apply_group_spec', { gid: data, spec: specInfo.spec })
    if (t.error) toast(isMissingDb(t.error.message) ? 'Importing needs update_v70.sql in Supabase. Your group was made without it.' : t.error.message, 'error')
    onDone(data)
  }

  async function create(e) {
    e.preventDefault()
    const { data, error } = await supabase.rpc('create_group', { group_name: name.trim() })
    if (error) return setError(error.message)
    if (tpl) {
      const t = await supabase.rpc('apply_group_template', { gid: data, tpl })
      if (t.error) toast(isMissingDb(t.error.message) ? 'Templates need update_v42.sql in Supabase. Your group was made without one.' : t.error.message, 'error')
    }
    onDone(data)
  }
  async function join(e) {
    e.preventDefault()
    const { data, error } = await supabase.rpc('join_group', { code: code.trim() })
    if (error) return setError(error.message)
    if (!data) return setError('That invite code is not valid. Check it and try again.')
    onDone(data)
  }
  return (
    <Modal title="Group chats" onClose={onClose}>
      <div className="tabs">
        <button className={tab === 'create' ? 'on' : ''} onClick={() => { setTab('create'); setError('') }}>Create</button>
        <button className={tab === 'join' ? 'on' : ''} onClick={() => { setTab('join'); setError('') }}>Join with code</button>
        <button className={tab === 'import' ? 'on' : ''} onClick={() => { setTab('import'); setError('') }}>Import</button>
      </div>
      {tab === 'create' ? (
        <form className="form" onSubmit={create}>
          <label>Group name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoFocus /></label>
          <div className="section small">Start from</div>
          <div className="tpl-grid" role="radiogroup" aria-label="Template">
            {GROUP_TEMPLATES.map(([id, label, hint]) => (
              <button key={id} type="button" role="radio" aria-checked={tpl === id} className={`tpl${tpl === id ? ' on' : ''}`} onClick={() => setTpl(id)}>
                <strong>{label}</strong><span className="muted tiny">{hint}</span>
              </button>
            ))}
          </div>
          <div className="hint">You can add an icon afterwards in group settings, and change channels any time.</div>
          {error && <div className="error">{error}</div>}
          <button className="primary">Create group</button>
        </form>
      ) : tab === 'import' ? (
        <form className="form" onSubmit={importGroup}>
          <label>Group name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required /></label>
          <label>Discord template link
            <span className="row nowrap tight">
              <input value={link} onChange={(e) => { setLink(e.target.value); setError('') }} placeholder="discord.new/AbC123" inputMode="url" autoCapitalize="none" spellCheck="false" />
              <button type="button" className="ghost" onClick={lookUp} disabled={looking || !link.trim()}>{looking ? 'Looking…' : 'Look up'}</button>
            </span>
          </label>
          {manual && templateCode(link) && <a className="hint link" href={`https://discord.com/api/v9/guilds/templates/${templateCode(link)}`} target="_blank" rel="noreferrer">Open the template data</a>}
          <button type="button" className="linkish tiny" onClick={() => setManual((m) => !m)}>{manual ? 'Hide' : 'Have a pasted template or a Nook layout file instead?'}</button>
          {manual && (
            <>
              <textarea value={spec} onChange={(e) => { setSpec(e.target.value); setError('') }} rows={5} placeholder="Paste the JSON here" spellCheck="false" aria-label="Template JSON" />
              <input ref={fileIn} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setSpec(await f.text()) }} />
              <button type="button" className="ghost small" onClick={() => fileIn.current?.click()}><Icon name="upload" size={14} /> Choose a file</button>
            </>
          )}
          {specInfo && <div className={specInfo.error ? 'error' : 'hint'}>{specInfo.error || `Found ${specSummary(specInfo.spec)}.`}</div>}
          {specInfo?.spec?.notes?.map((n) => <div key={n} className="hint">{n}</div>)}
          <div className="hint">Paste a Discord server template link (from Server Settings, then Server Template in Discord). Channels, categories, topics, slowmode and roles come across, and Discord role permissions are matched to Nook's powers. Voice channels, bots and messages do not.</div>
          {error && <div className="error">{error}</div>}
          <button className="primary" disabled={!specInfo?.spec}>Create and import</button>
        </form>
      ) : (
        <form className="form" onSubmit={join}>
          <label>Invite code<input value={code} onChange={(e) => setCode(e.target.value)} required autoFocus /></label>
          {error && <div className="error">{error}</div>}
          <button className="primary">Join group</button>
        </form>
      )}
    </Modal>
  )
}

const SLOW = [[0, 'Off'], [5, '5 seconds'], [10, '10 seconds'], [30, '30 seconds'], [60, '1 minute'], [300, '5 minutes'], [900, '15 minutes'], [3600, '1 hour'], [21600, '6 hours']]

/* Discord-style access: Everyone, or only the roles you add. Only chosen roles are listed, and an Add role menu finds the rest. */
export function RoleAccess({ title, everyone, picked, roles, value, onChange, hint }) {
  const [mode, setMode] = useState(value.length ? 'roles' : 'all')
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const chosen = roles.filter((r) => value.includes(r.id))
  const rest = roles.filter((r) => !value.includes(r.id) && r.name.toLowerCase().includes(q.trim().toLowerCase()))
  const wrap = useRef(null)
  const panel = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const off = (e) => { if (!wrap.current?.contains(e.target) && !panel.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc, true) }
  }, [open])
  return (
    <div className="field-block role-access">
      <span className="field-label">{title}</span>
      <div className="seg" role="radiogroup" aria-label={title}>
        <button type="button" role="radio" aria-checked={mode === 'all'} className={mode === 'all' ? 'on' : ''} onClick={() => { setMode('all'); onChange([]) }}>{everyone}</button>
        <button type="button" role="radio" aria-checked={mode === 'roles'} className={mode === 'roles' ? 'on' : ''} onClick={() => setMode('roles')} disabled={!roles.length} title={roles.length ? '' : 'Make a role first in group settings'}>{picked}</button>
      </div>
      {mode === 'roles' && (
        <div className="ra-list">
          {chosen.map((r) => (
            <span key={r.id} className="ra-role"><i style={{ background: r.color }} /><span className="ellipsis">{r.name}</span>
              <button type="button" className="icon-btn" aria-label={`Remove ${r.name}`} onClick={() => onChange(value.filter((x) => x !== r.id))}><Icon name="x" size={12} /></button></span>
          ))}
          <span className="ra-add" ref={wrap}>
            <button type="button" className={'ghost small' + (open ? ' on' : '')} aria-haspopup="listbox" aria-expanded={open} disabled={!rest.length && !q && !open} onClick={() => { setOpen((o) => !o); setQ('') }}><Icon name={open ? 'chevup' : 'plus'} size={13} /> {open ? 'Close' : 'Add role'}</button>
          </span>
          {open && (
            <div className="ra-panel" ref={panel} role="group" aria-label="Add a role">
              <div className="ra-panel-head">
                <strong>Add a role</strong>
                <span className="muted tiny">{rest.length} available</span>
              </div>
              {roles.length > 5 && <div className="adm-search ra-search"><Icon name="search" size={14} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search roles" aria-label="Search roles" /></div>}
              <div className="ra-options" role="listbox" aria-label="Roles you can add">
                {rest.length ? rest.map((r) => (
                  <button key={r.id} type="button" role="option" aria-selected="false" onClick={() => { onChange([...value, r.id]); if (rest.length === 1) setOpen(false) }}>
                    <i style={{ background: r.color }} /><span className="ellipsis">{r.name}</span><span className="ra-plus"><Icon name="plus" size={12} /> Add</span>
                  </button>
                )) : <span className="muted small ra-none">{q ? 'No role matches that.' : 'Every role is already added.'}</span>}
              </div>
            </div>
          )}
        </div>
      )}
      <span className="muted tiny">{mode === 'roles' && !value.length ? 'Add at least one role, or this stays open to everyone.' : hint}</span>
    </div>
  )
}

export function ChannelSettings({ channel, me, onClose, onSaved }) {
  const [f, setF] = useState({ name: channel.name, topic: channel.topic || '', icon: channel.icon || '', slowmode: channel.slowmode || 0, read_only: Boolean(channel.read_only), view_roles: channel.view_roles || [], post_roles: channel.post_roles || [], kind: channel.kind || 'text' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [iconUrl, setIconUrl] = useState(channel.icon_url || null)
  const [roles] = useRoles(channel.group_id)
  const [tab, setTab] = useState('general')
  async function pickIcon(file) {
    setBusy(true); setErr('')
    try { setIconUrl(await uploadMedia(me.id, file, 'cicon')) } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  async function save(e) {
    e.preventDefault()
    const name = f.name.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 30)
    if (!name) return setErr('Give the channel a name.')
    setBusy(true)
    let { error } = await supabase.from('channels').update({ name, topic: f.topic.trim().slice(0, 120), icon: [...f.icon.trim()].slice(0, 2).join('') || null, slowmode: Number(f.slowmode), read_only: f.read_only, icon_url: iconUrl, ...(f.view_roles.join() !== (channel.view_roles || []).join() || f.post_roles.join() !== (channel.post_roles || []).join() ? { view_roles: f.view_roles, post_roles: f.post_roles } : {}) }).eq('id', channel.id)
    if (!error && f.kind !== (channel.kind || 'text')) ({ error } = await supabase.rpc('set_channel_kind', { cid: channel.id, new_kind: f.kind }))
    setBusy(false)
    if (error) return setErr(/view_roles|post_roles/.test(error.message) ? 'Run update_v80.sql in Supabase to limit a channel to roles.' : isMissingDb(error.message) ? 'Run update_v59.sql in Supabase to change the channel type.' : error.message)
    onSaved()
  }
  return (
    <Modal title={`Channel settings`} onClose={onClose}>
      <div className="seg-tabs" role="tablist" aria-label="Channel settings">
        {[['general', 'Overview', 'hash'], ['access', 'Permissions', 'lock']].map(([id, l, ic]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}><Icon name={ic} size={14} /> {l}</button>)}
      </div>
      <form className="form" onSubmit={save}>
        {tab === 'access' ? (
          <>
            <RoleAccess title="Who can see this channel" everyone="Everyone" picked="Only selected roles" roles={roles} value={f.view_roles} onChange={(v) => setF((x) => ({ ...x, view_roles: v }))}
              hint={f.view_roles.length ? 'People with one of these roles can see it. Admins and the founder always can.' : 'Everyone in the group can see this channel.'} />
            <RoleAccess title="Who can post" everyone="Everyone who can see it" picked="Only selected roles" roles={roles} value={f.post_roles} onChange={(v) => setF((x) => ({ ...x, post_roles: v }))}
              hint={f.post_roles.length ? 'Others can read but not write. Admins, the founder and people who manage messages can always post.' : 'Anyone who can see the channel can write in it.'} />
            <label className="switch-row">
              <span>Read-only<span className="muted tiny">Only people who can manage messages can post here.</span></span>
              <input type="checkbox" className="switch" checked={f.read_only} onChange={(e) => setF({ ...f, read_only: e.target.checked })} />
            </label>
          </>
        ) : (<>
        <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={30} /></label>
        <label>Topic<input value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} maxLength={120} placeholder="What is this channel for?" /></label>
        <div className="chan-icon-edit">
          <span className="chan-icon-prev">{iconUrl ? <img src={iconUrl} alt="" /> : f.icon ? <span>{f.icon}</span> : <Icon name="hash" size={20} />}</span>
          <div className="col">
            <strong>Picture</strong>
            <div className="row"><FilePick label={iconUrl ? 'Change picture' : 'Upload picture'} onFile={pickIcon} busy={busy} />{iconUrl && <button type="button" className="ghost small" onClick={() => setIconUrl(null)}>Remove</button>}</div>
          </div>
        </div>
        <label>Symbol instead<input value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} maxLength={4} placeholder="One emoji or symbol (optional)" /></label>
        {!channel.parent_id && (
          <div className="field-block">
            <span className="field-label">Type</span>
            <div className="tpl-grid kinds" role="radiogroup" aria-label="Channel type">
              {[['text', 'Text', 'Everyone can chat.'], ['announcement', 'Announcement', 'One-way news and updates.'], ['forum', 'Forum', 'Posts with their own threads.']].map(([k, label, hint]) => (
                <button key={k} type="button" role="radio" aria-checked={f.kind === k} className={`tpl${f.kind === k ? ' on' : ''}`} onClick={() => setF({ ...f, kind: k })}><strong>{label}</strong><span className="muted tiny">{hint}</span></button>
              ))}
            </div>
          </div>
        )}
        <label>Slowmode
          <select value={f.slowmode} onChange={(e) => setF({ ...f, slowmode: e.target.value })}>
            {SLOW.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <span className="muted tiny">How long people wait between messages. Moderators are exempt.</span>
        </label>
        </>)}
        {err && <div className="error">{err}</div>}
        <div className="modal-foot"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  )
}

function EmojiManager({ group, me }) {
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const load = async () => {
    const { data, error } = await supabase.from('group_emojis').select('id, name, url').eq('group_id', group.id).order('name')
    if (error) { setErr(isMissingDb(error.message) ? 'Run update_v12.sql in Supabase to use custom emoji.' : error.message); setList([]) } else setList(data || [])
  }
  useEffect(() => { load() }, [group.id])
  async function add(file) {
    if (!file) return
    if (file.size > 256 * 1024) return setErr('Emoji pictures must be under 256 KB.')
    const guess = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32)
    const name = await promptDialog({ title: 'Name this emoji', body: 'Letters, numbers and underscores. People type it as :name:', value: guess, maxLength: 32, confirmLabel: 'Add' })
    if (name === null) return
    const clean = name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
    if (clean.length < 2) return setErr('Names need at least 2 letters or numbers.')
    setBusy(true); setErr('')
    try {
      const url = await uploadMedia(me.id, file, 'emoji')
      const { error } = await supabase.from('group_emojis').insert({ group_id: group.id, name: clean, url, created_by: me.id })
      if (error) { removeMedia(url); throw new Error(/duplicate/i.test(error.message) ? 'This group already has an emoji with that name.' : error.message) }
      await load(); loadCustomEmoji(true)
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  async function del(e) {
    if (!(await confirmDialog({ title: `Remove :${e.name}:?`, body: 'Messages that used it will show its name instead.', confirmLabel: 'Remove', danger: true }))) return
    const { error } = await supabase.from('group_emojis').delete().eq('id', e.id)
    if (error) return setErr(error.message)
    removeMedia(e.url); await load(); loadCustomEmoji(true)
  }
  return (
    <>
      <div className="section">Custom emoji</div>
      <div className="hint">Everyone in the group can use these, and so can they in their DMs. Up to 50, pictures under 256 KB.</div>
      {list?.length > 0 && (
        <div className="emoji-grid">
          {list.map((e) => (
            <div className="emoji-item" key={e.id}>
              <img src={e.url} alt={`:${e.name}:`} loading="lazy" />
              <span className="ellipsis">:{e.name}:</span>
              <button type="button" className="icon-btn danger" aria-label={`Remove ${e.name}`} onClick={() => del(e)}><Icon name="x" size={13} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="row"><FilePick label="Add emoji" onFile={add} busy={busy} /></div>
      {err && <div className="error">{err}</div>}
    </>
  )
}

function SoundManager({ group, me }) {
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ref = useRef(null)
  const [trim, setTrim] = useState(null)
  const askTrim = (f) => new Promise((res) => setTrim({ file: f, res }))
  const load = async () => {
    const { data, error } = await supabase.from('group_sounds').select('id, name, url, ms').eq('group_id', group.id).order('created_at')
    if (error) { setErr(isMissingDb(error.message) ? 'Run update_v63.sql in Supabase to use custom sounds.' : error.message); setList([]) } else setList(data || [])
  }
  useEffect(() => { load() }, [group.id])
  const length = (file) => new Promise((res, rej) => {
    const u = URL.createObjectURL(file)
    const a = new Audio()
    a.preload = 'metadata'
    a.onloadedmetadata = () => { URL.revokeObjectURL(u); res(a.duration) }
    a.onerror = () => { URL.revokeObjectURL(u); rej(new Error('That file could not be read as audio.')) }
    a.src = u
  })
  async function add(file) {
    if (!file) return
    setErr('')
    if (file.size > 25 * 1024 * 1024) return setErr('That file is too big. Choose one under 25 MB.')
    let secs
    try { secs = await length(file) } catch (e) { return setErr(e.message) }
    if (!Number.isFinite(secs) || secs < 0.1) return setErr('That file could not be read as audio.')
    if (secs > 8) { // too long: let them choose which 8 seconds to keep
      const cut = await askTrim(file)
      setTrim(null)
      if (!cut) return
      file = cut.file; secs = cut.secs
    }
    if (file.size > 600 * 1024) return setErr('Sounds must be under 600 KB.')
    const guess = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 24)
    const name = await promptDialog({ title: 'Name this sound', body: 'This is what people see on the soundboard.', value: guess, maxLength: 24, confirmLabel: 'Add' })
    if (name === null || !name.trim()) return
    setBusy(true)
    try {
      const url = await uploadMedia(me.id, file, 'sound', { video: true })
      const { error } = await supabase.from('group_sounds').insert({ group_id: group.id, name: name.trim(), url, ms: Math.max(100, Math.min(8000, Math.round(secs * 1000))), created_by: me.id })
      if (error) { removeMedia(url); throw new Error(error.message) }
      dropSoundCache(); await load()
    } catch (e) { setErr(isMissingDb(e.message) ? 'Run update_v63.sql in Supabase to use custom sounds.' : e.message) }
    setBusy(false)
  }
  async function del(x) {
    if (!(await confirmDialog({ title: `Remove "${x.name}"?`, body: 'It disappears from the soundboard for everyone in this group.', confirmLabel: 'Remove', danger: true }))) return
    const { error } = await supabase.from('group_sounds').delete().eq('id', x.id)
    if (error) return setErr(error.message)
    removeMedia(x.url); dropSoundCache(); await load()
  }
  return (
    <>
      <div className="section">Soundboard sounds</div>
      <div className="hint">Short clips anyone in the group can play in a call, private calls too. Up to 24. Longer than 8 seconds? You can pick which part to keep.</div>
      {trim && <SoundTrim file={trim.file} onDone={trim.res} />}
      {list?.length > 0 && (
        <ul className="sound-list">
          {list.map((x) => (
            <li key={x.id}>
              <button type="button" className="icon-btn" aria-label={`Play ${x.name}`} title="Preview" onClick={() => playCustom(pathOfSound(x.url))}><Icon name="play" size={14} /></button>
              <span className="ellipsis">{x.name}</span>
              <span className="muted tiny">{(x.ms / 1000).toFixed(1)}s</span>
              <button type="button" className="icon-btn danger" aria-label={`Remove ${x.name}`} onClick={() => del(x)}><Icon name="x" size={13} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <input ref={ref} type="file" accept="audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/aac,audio/webm,.mp3,.ogg,.wav,.m4a,.aac" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f) }} />
        <button type="button" className="ghost small" disabled={busy} onClick={() => ref.current?.click()}><Icon name="upload" size={14} /> {busy ? 'Uploading…' : 'Add sound'}</button>
      </div>
      {err && <div className="error">{err}</div>}
    </>
  )
}

function StickerManager({ group, me }) {
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const load = async () => {
    const { data, error } = await supabase.from('group_stickers').select('id, name, url').eq('group_id', group.id).order('name')
    if (error) { setErr(isMissingDb(error.message) ? 'Run update_v24.sql in Supabase to use stickers.' : error.message); setList([]) } else setList(data || [])
  }
  useEffect(() => { load() }, [group.id])
  async function add(file) {
    if (!file) return
    if (file.size > 512 * 1024) return setErr('Sticker pictures must be under 512 KB.')
    const guess = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32)
    const name = await promptDialog({ title: 'Name this sticker', body: 'Letters, numbers and underscores. Letters, numbers and underscores.', value: guess, maxLength: 32, confirmLabel: 'Add' })
    if (name === null) return
    const clean = name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
    if (clean.length < 2) return setErr('Names need at least 2 letters or numbers.')
    setBusy(true); setErr('')
    try {
      const url = await uploadMedia(me.id, file, 'sticker')
      const { error } = await supabase.from('group_stickers').insert({ group_id: group.id, name: clean, url, created_by: me.id })
      if (error) { removeMedia(url); throw new Error(/duplicate/i.test(error.message) ? 'This group already has a sticker with that name.' : error.message) }
      await load(); loadStickers(true)
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  async function del(e) {
    if (!(await confirmDialog({ title: `Remove the ${e.name} sticker?`, body: 'Messages that used it will show its name instead.', confirmLabel: 'Remove', danger: true }))) return
    const { error } = await supabase.from('group_stickers').delete().eq('id', e.id)
    if (error) return setErr(error.message)
    removeMedia(e.url); await load(); loadStickers(true)
  }
  return (
    <>
      <div className="section">Stickers</div>
      <div className="hint">Everyone in the group can use these, and so can they in their DMs. Up to 50, pictures under 512 KB.</div>
      {list?.length > 0 && (
        <div className="emoji-grid sticker-manage">
          {list.map((e) => (
            <div className="emoji-item" key={e.id}>
              <img src={e.url} alt={e.name} loading="lazy" />
              <span className="ellipsis">{e.name}</span>
              <button type="button" className="icon-btn danger" aria-label={`Remove sticker ${e.name}`} onClick={() => del(e)}><Icon name="x" size={13} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="row"><FilePick label="Add sticker" onFile={add} busy={busy} /></div>
      {err && <div className="error">{err}</div>}
    </>
  )
}

function PermEditor({ member, group, onDone }) {
  const [perms, setPerms] = useState(member.extra_perms || member.perms || [])
  const [busy, setBusy] = useState(false)
  const toggle = (k) => setPerms((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))
  async function save() {
    setBusy(true)
    const { error } = await supabase.rpc('set_member_perms', { gid: group.id, uid: member.user_id, new_perms: perms })
    setBusy(false)
    if (error) return toast(isMissingDb(error.message) ? 'Run update_v12.sql in Supabase first.' : error.message, 'error')
    toast('Permissions saved.')
    onDone()
  }
  return (
    <div className="perm-editor">
      <PermGroups value={perms} onToggle={toggle} />
      <div className="row"><button type="button" className="primary small" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save permissions'}</button></div>
    </div>
  )
}

function AddBot({ group, onDone, isFounder, can = {} }) {
  const [code, setCode] = useState('')
  const [bot, setBot] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function look() {
    setErr(''); setBot(null)
    if (!code.trim()) return
    setBusy(true)
    const { data, error } = await supabase.rpc('bot_by_code', { code })
    setBusy(false)
    if (error) return setErr(error.message)
    if (!data?.[0]) return setErr('That bot code is not valid.')
    setBot(data[0])
  }
  async function add() {
    setBusy(true)
    const { error } = await supabase.rpc('add_bot_to_group', { gid: group.id, code })
    setBusy(false)
    if (error) return setErr(error.message)
    toast(`${bot.display_name} was added.`)
    setCode(''); setBot(null); onDone()
  }
  return (
    <div className="bot-card">
      <strong>Add a bot</strong>
      <span className="muted small">Paste the add code from the bot's card in the Developer portal.</span>
      <div className="row nowrap">
        <input value={code} onChange={(e) => { setCode(e.target.value); setBot(null) }} placeholder="Bot add code" aria-label="Bot add code" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), look())} />
        <button type="button" className="ghost nowrap-btn" disabled={busy || !code.trim()} onClick={look}>Look up</button>
      </div>
      {bot && (
        <div className="row between">
          <span className="row tight"><Avatar profile={{ id: bot.id, username: bot.username, display_name: bot.display_name, avatar_url: bot.avatar_url }} size={32} /><span className="bot-title"><strong>{bot.display_name} <span className="bot-tag">BOT</span></strong><span className="muted tiny">by @{bot.owner_name}{bot.description ? ` · ${bot.description}` : ''}</span></span></span>
          <button type="button" className="primary small" disabled={busy} onClick={add}>Add to group</button>
        </div>
      )}
      {bot && (() => {
        const want = bot.default_perms || []
        const give = isFounder ? want : want.filter((p) => can[p])
        return (
          <p className="muted tiny" role="status">
            {give.length ? <>It will join with these permissions: {give.map((p) => <code key={p}>{p}</code>).reduce((a, b) => [a, ', ', b])}.</> : 'It will join as a normal chatter with no extra permissions.'}
            {give.length < want.length && ' (Only permissions you have yourself can be passed on.)'} The founder can change this later in Members.
          </p>
        )
      })()}
      {err && <div className="error">{err}</div>}
    </div>
  )
}

export function GroupSettings({ group, categories, channels, members, me, isFounder, can = {}, dms = [], onClose, onChanged, onLeft }) {
  const [tab, setTab] = useState('overview')
  const [sendOpen, setSendOpen] = useState(false)
  const [sentTo, setSentTo] = useState({})
  const [openPerm, setOpenPerm] = useState(null)
  const [roles, reloadRoles] = useRoles(group.id)
  const [desc, setDesc] = useState(group.description || '')
  const [name, setName] = useState(group.name)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState(group.invite_code)
  const [welcome, setWelcome] = useState(group.welcome || '')
  const [rulesText, setRulesText] = useState(group.rules || '')
  const [firstChan, setFirstChan] = useState(group.first_channel || '')
  const wrap = async (p) => {
    const { error } = await p
    if (error) setError(error.message)
    else { setError(''); onChanged() }
  }

  async function pickIcon(file) {
    setBusy(true)
    try {
      const url = await uploadMedia(me.id, file, 'group')
      const old = group.icon_url
      await wrap(supabase.from('groups').update({ icon_url: url }).eq('id', group.id))
      if (old) removeMedia(old)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }
  async function removeIcon() {
    const old = group.icon_url
    await wrap(supabase.from('groups').update({ icon_url: null }).eq('id', group.id))
    if (old) removeMedia(old)
  }
  async function pickBanner(file) {
    setBusy(true)
    try {
      const url = await uploadMedia(me.id, file, 'gbanner')
      const old = group.banner_url
      await wrap(supabase.from('groups').update({ banner_url: url }).eq('id', group.id))
      if (old) removeMedia(old)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }
  async function removeBanner() {
    const old = group.banner_url
    await wrap(supabase.from('groups').update({ banner_url: null }).eq('id', group.id))
    if (old) removeMedia(old)
  }
  async function newInvite() {
    if (!(await confirmDialog({ title: 'Create a new invite code?', body: 'The old code will stop working.', confirmLabel: 'Create' }))) return
    const { data, error } = await supabase.rpc('regenerate_invite', { gid: group.id })
    if (error) return setError(error.message)
    setCode(data)
    onChanged()
  }
  async function leave() {
    if (isFounder && members.length > 1) return setError('Pass the founder role to someone else before leaving.')
    if (!(await confirmDialog({ title: 'Leave this group?', confirmLabel: 'Leave', danger: true }))) return
    await supabase.from('group_members').delete().eq('group_id', group.id).eq('user_id', me.id)
    onLeft()
  }
  async function del() {
    if (!(await confirmDialog({ title: 'Delete this group?', body: 'All its channels and messages will be removed. This cannot be undone.', confirmLabel: 'Delete group', danger: true }))) return
    const { error } = await supabase.from('groups').delete().eq('id', group.id)
    if (error) setError(error.message)
    else onLeft()
  }

  // Settings are grouped so there are fewer tabs; a group with several parts shows a small switch at the top.
  const fc = Boolean(isFounder || can.customize)
  const fm = Boolean(isFounder || can.members)
  const tabs = [
    { id: 'general', label: 'General', icon: 'settings', subs: [['overview', 'Overview', true], ['invite', 'Invites', true]] },
    { id: 'custom', label: 'Customise', icon: 'sparkle', subs: [['welcome', 'Welcome', Boolean(can.customize)], ['emoji', 'Emoji, stickers and sounds', Boolean(can.emoji)]] },
    { id: 'people', label: 'People', icon: 'users', subs: [['members', 'Members', fm], ['roles', 'Roles', Boolean(isFounder || can.roles)]] },
    { id: 'safety', label: 'Safety', icon: 'shield', subs: [['automod', 'Automod', Boolean(fc || can.automod)], ['audit', 'Audit log', Boolean(fm || can.audit)]] },
    { id: 'tools', label: 'Tools and insights', icon: 'chart', subs: [['apps', 'Tools', fc], ['insights', 'Insights', Boolean(fc || can.insights)], ['webhooks', 'Webhooks', Boolean(fc || can.webhooks)]] },
    { id: 'leave', label: isFounder ? 'Leave or delete' : 'Leave group', icon: 'logout', subs: [['leave', '', true]] },
  ].map((t) => ({ ...t, subs: t.subs.filter((x) => x[2]) })).filter((t) => t.subs.length)
  const [subPick, setSubPick] = useState({})
  const cur = tabs.find((t) => t.id === tab || t.subs.some((x) => x[0] === tab)) || tabs[0]
  const shown = cur.id
  const panel = cur.subs.some((x) => x[0] === subPick[cur.id]) ? subPick[cur.id] : cur.subs.some((x) => x[0] === tab) ? tab : cur.subs[0][0]
  const onTabKey = (e) => {
    const i = tabs.findIndex((t) => t.id === shown)
    const next = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null
    if (next) { e.preventDefault(); setTab(next.id); document.getElementById(`gs-tab-${next.id}`)?.focus() }
  }

  return (
    <Modal title="Group settings" onClose={onClose} wide>
      <div className="settings-layout">
        <nav className="settings-nav" role="tablist" aria-orientation="vertical" aria-label="Settings sections" onKeyDown={onTabKey}>
          {tabs.map((t) => (
            <button key={t.id} id={`gs-tab-${t.id}`} type="button" role="tab" aria-selected={shown === t.id} aria-controls="gs-panel" tabIndex={shown === t.id ? 0 : -1} className={`${shown === t.id ? 'on' : ''} ${t.id === 'leave' ? 'out' : ''}`} onClick={() => { setTab(t.id); setError('') }}>
              <Icon name={t.icon} size={15} /><span>{t.label}</span>
            </button>
          ))}
        </nav>
        <div className="settings-pane" key={shown}><div className="form" id="gs-panel" role="tabpanel" aria-labelledby={`gs-tab-${shown}`}>
          {cur.subs.length > 1 && (
            <div className="seg subtabs" role="tablist" aria-label={`${cur.label} sections`}>
              {cur.subs.map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={panel === id} className={panel === id ? 'on' : ''} onClick={() => { setSubPick((v) => ({ ...v, [cur.id]: id })); setError('') }}>{label}</button>
              ))}
            </div>
          )}
          {panel === 'overview' && (
            <>
                      {isFounder && <ExportStructure group={group} />}
                      <GroupBrand group={group} canIcon={isFounder} canBanner={can.customize} busy={busy} onIcon={pickIcon} onBanner={pickBanner} onRemoveIcon={removeIcon} onRemoveBanner={removeBanner} />
                      {can.customize && (
                        <>
                          <label>Description
                            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} rows={2} placeholder="What is this group about?" onBlur={() => desc.trim() !== (group.description || '') && wrap(supabase.from('groups').update({ description: desc.trim() || null }).eq('id', group.id))} />
                          </label>
                          <GroupBadgeEditor group={group} />
                          <ColorPicker label="Group colour" value={group.accent || ''} presets={ACCENTS} noneLabel="Default" onChange={(v) => wrap(supabase.from('groups').update({ accent: v || null }).eq('id', group.id))} />
                        </>
                      )}
                      {can.customize && (
                        <label>Group name
                          <div className="row nowrap">
                            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
                            <button type="button" className="ghost" onClick={() => wrap(supabase.from('groups').update({ name: name.trim() }).eq('id', group.id))}>Rename</button>
                          </div>
                        </label>
                      )}
            </>
          )}
          {panel === 'invite' && (
            <>
                      <label>Invite code
                        <div className="row nowrap">
                          <input readOnly value={code} onFocus={(e) => e.target.select()} />
                          <button type="button" className="ghost" onClick={() => navigator.clipboard?.writeText(code)}><Icon name="copy" size={15} /> Copy</button>
                          {can.invites && <button type="button" className="icon-btn" title="New invite code" onClick={newInvite}><Icon name="refresh" size={15} /></button>}
                        </div>
                      </label>
                      <div className="row tight wrap">
                        <button type="button" className="ghost small" onClick={() => navigator.clipboard?.writeText(inviteUrl(code)).then(() => toast('Invite link copied.'), () => toast('Could not copy.', 'error'))}><Icon name="link" size={14} /> Copy invite link</button>
                        {dms.length > 0 && <button type="button" className="ghost small" aria-expanded={sendOpen} onClick={() => setSendOpen((v) => !v)}><Icon name="send" size={14} /> Send to someone</button>}
                      </div>
                      {sendOpen && (
                        <div className="invite-send" role="list">
                          {dms.map((d) => (
                            <div className="row between item" role="listitem" key={d.id}>
                              <span className="row tight"><Avatar profile={d.other} size={24} /><Name profile={d.other} /></span>
                              <button type="button" className="ghost small" disabled={Boolean(sentTo[d.id])} onClick={async () => {
                                setSentTo((x) => ({ ...x, [d.id]: 'busy' }))
                                try { await sendDM({ dmId: d.id, otherId: d.other.id, meId: me.id, text: inviteUrl(code) }); setSentTo((x) => ({ ...x, [d.id]: 'sent' })); toast('Invite sent.') } catch (e) { setSentTo((x) => { const n = { ...x }; delete n[d.id]; return n }); toast(e.message, 'error') }
                              }}>{sentTo[d.id] === 'sent' ? 'Sent' : sentTo[d.id] === 'busy' ? 'Sending…' : 'Send'}</button>
                            </div>
                          ))}
                        </div>
                      )}
            </>
          )}
          {panel === 'welcome' && (
            <>
                      {can.customize && (
                        <>
                          <div className="section">Welcome and rules</div>
                          <label>Welcome message<textarea rows={3} maxLength={500} value={welcome} onChange={(e) => setWelcome(e.target.value)} placeholder="Say hello to new people and tell them where to start." /></label>
                          <label>Rules<textarea rows={5} maxLength={1500} value={rulesText} onChange={(e) => setRulesText(e.target.value)} placeholder="One rule per line. New people must accept these before they can post. Changing them asks everyone to accept again." /></label>
                          <label>First channel
                            <select value={firstChan} onChange={(e) => setFirstChan(e.target.value)}>
                              <option value="">None</option>
                              {channels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
                            </select>
                          </label>
                          <button type="button" className="ghost small" onClick={async () => {
                            const { error } = await supabase.from('groups').update({ welcome: welcome.trim() || null, rules: rulesText.trim() || null, first_channel: firstChan || null }).eq('id', group.id)
                            if (error) setError(isMissingDb(error.message) ? 'Welcome and rules need the latest database update (update_v24.sql).' : error.message)
                            else { setError(''); toast('Welcome and rules saved.'); onChanged() }
                          }}>Save welcome and rules</button>
                        </>
                      )}
            </>
          )}
          {panel === 'emoji' && (
            <>
                      {can.emoji && <EmojiManager group={group} me={me} />}
                      {can.emoji && <StickerManager group={group} me={me} />}
                      {can.emoji && <SoundManager group={group} me={me} />}
            </>
          )}
          {panel === 'insights' && (isFounder || can.customize || can.insights) && <Insights group={group} />}
          {panel === 'automod' && (isFounder || can.customize || can.automod) && <Automod group={group} />}
          {panel === 'apps' && fc && <ToolSwitches group={group} onChanged={onChanged} />}
          {panel === 'webhooks' && (isFounder || can.customize || can.webhooks) && <Webhooks group={group} channels={channels} />}
          {panel === 'roles' && (isFounder || can.roles) && <RolesTab group={group} roles={roles} members={members} reload={reloadRoles} onChanged={onChanged} />}
          {panel === 'members' && (
            <>
                      {(isFounder || can.members) && (
                        <>
                          <div className="section">Members</div>
                          <AddBot group={group} onDone={onChanged} isFounder={isFounder} can={can} />
                          {members.filter((m) => m.user_id !== me.id).map((m) => (
                            <div key={m.user_id}>
                              <div className="row between item">
                                <span className="row tight"><Avatar profile={m.profile} size={24} /><Name profile={m.profile} />{m.role_color && <RoleDot color={m.role_color} />}{m.role === 'founder' ? <span className="muted tiny">Founder</span> : m.perms?.length > 0 && <span className="perm-count">{m.perms.length} {m.perms.length === 1 ? 'permission' : 'permissions'}</span>}</span>
                                <span className="row tight">
                                  {(isFounder || can.roles) && m.role !== 'founder' && <button type="button" className="ghost small" onClick={() => setOpenPerm(openPerm === m.user_id ? null : m.user_id)} aria-expanded={openPerm === m.user_id}><Icon name="key" size={13} /> Permissions</button>}
                                  {isFounder && !m.profile?.is_bot && <button type="button" className="ghost small" onClick={async () => (await confirmDialog({ title: 'Make them the founder?', body: 'You will become a regular member.', confirmLabel: 'Make founder' })) && wrap(supabase.rpc('transfer_founder', { gid: group.id, new_founder: m.user_id }))}>Make founder</button>}
                                  {m.role !== 'founder' && <button type="button" className="icon-btn danger" title="Remove member" onClick={async () => (await confirmDialog({ title: 'Remove this member?', confirmLabel: 'Remove', danger: true })) && wrap(supabase.from('group_members').delete().eq('group_id', group.id).eq('user_id', m.user_id))}><Icon name="x" size={15} /></button>}
                                  {m.role === 'member' && !m.profile?.is_bot && <button type="button" className="icon-btn danger" title="Ban from group" aria-label="Ban from group" onClick={async () => { const why = await promptDialog({ title: `Ban ${m.profile?.display_name || m.profile?.username || 'this person'}?`, body: 'They are removed and cannot rejoin until you unban them. A reason is optional and visible to people who manage members.', confirmLabel: 'Ban', danger: true, value: '' }); if (why === null) return; wrap(supabase.rpc('ban_member', { gid: group.id, uid: m.user_id, why: why || '' })) }}><Icon name="ban" size={15} /></button>}
                                </span>
                              </div>
                              {openPerm === m.user_id && (
                                <>
                                  <div className="section small">Roles</div>
                                  <MemberRoles group={group} member={m} roles={roles} onDone={onChanged} />
                                  <div className="section small">Extra powers for this person</div>
                                  <PermEditor member={m} group={group} onDone={() => { setOpenPerm(null); onChanged() }} />
                                </>
                              )}
                            </div>
                          ))}
                          <Bans key={members.length} group={group} />
                        </>
                      )}
            </>
          )}
          {panel === 'audit' && (
            <>
                          <AuditLog group={group} byId={Object.fromEntries(members.map((x) => [x.user_id, x.profile]))} />
            </>
          )}
          {panel === 'leave' && (
            <>
              <p className="muted small">{isFounder ? 'Leaving needs another founder first. Deleting removes every channel and message for everyone.' : 'You can rejoin later with an invite.'}</p>
              <div className="row">
                <button type="button" className="ghost danger" onClick={leave}>Leave group</button>
                {isFounder && <button type="button" className="ghost danger" onClick={del}>Delete group</button>}
              </div>
            </>
          )}
          {error && <div className="error">{error}</div>}
        </div>
        </div>
      </div>
    </Modal>
  )
}
