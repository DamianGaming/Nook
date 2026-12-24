import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import Avatar from './Avatar.jsx'
import Icon from './Icon.jsx'
import { LocalTime } from './Clock.jsx'
import { BadgeRow, GroupBadgeRow, GroupTagInline, useGroupBadges } from '../badges.jsx'
import { RoleIcon } from './Roles.jsx'
import { Name, themeColors } from '../cosmetics.jsx'
import { replaceShortcodes, loadEmoji } from '../emoji.js'
import { linksOf, hostLabel, normalizeUrl, siteOf } from '../socials.js'
import { desktop } from '../desktop.js'
import { usePresenceOf, usePlatformsOf, PLATFORM } from '../presence.jsx'
import { STATUS_COLOR, STATUSES, CLEAR_AFTER, expiryFor, ACTIVITIES, activityList, manualActivity, sinceLabel, splitSong } from '../status.js'
import { confirmDialog, reportDialog, notify } from '../dialog.jsx'
import { savedAccounts, switchAccount, forgetAccount, addAnotherAccount } from '../accounts.js'

const since = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/* The speech bubble next to the avatar: a person's custom status. Yours is clickable and invites you to set one. */
function Bubble({ profile, onSet }) {
  if (profile.status_text) {
    return (
      <div className="bubble" title={profile.status_text}>
        <span>{profile.status_text}</span>
      </div>
    )
  }
  if (!onSet) return null
  return <button className="bubble empty" onClick={onSet}><Icon name="plus" size={14} /> <span>What are you up to?</span></button>
}

/* Everything someone is doing, as small cards: the program's own icon (when known), what it is, and for how long.
   Two or more sit in a tidy stack; all of them keep the same size and spacing. */
function ActivityCard({ a, multi }) {
  const src = a.img ? supabase.storage.from('media').getPublicUrl(a.img).data.publicUrl : null
  const song = a.id === 'listening' ? splitSong(a.name) : null
  const since = a.at ? sinceLabel(a.at, a.id === 'listening') : ''
  const title = song ? song.title : a.name
  const sub = song ? song.artist : (since ? `for ${since}` : '')
  return (
    <div className={`activity-card ${a.auto ? 'live' : ''} ${multi ? 'multi' : ''}`}>
      <span className="ac-verb">{a.verb}</span>
      <div className="ac-body">
        <span className={`ac-ico ${src ? 'has-img' : ''}`}>
          {src ? <img src={src} alt="" width="40" height="40" decoding="async" draggable="false" /> : <Icon name={a.icon} size={18} />}
        </span>
        <span className="ac-text">
          <strong className="ellipsis" title={a.name}>{title}</strong>
          {sub && <span className="ac-sub ellipsis">{sub}</span>}
          {song && since && <span className="ac-sub ellipsis">{since} elapsed</span>}
        </span>
      </div>
    </div>
  )
}
export function ActivityLine({ profile, className = '' }) {
  const list = activityList(profile)
  const [, tick] = useState(0)
  const hasTime = list.some((a) => a.at)
  const fast = list.some((a) => a.at && a.id === 'listening')
  // The elapsed times keep counting while the card is open (every second for music, every 30 seconds otherwise).
  useEffect(() => {
    if (!hasTime) return undefined
    const t = setInterval(() => tick((n) => n + 1), fast ? 1000 : 30000)
    return () => clearInterval(t)
  }, [hasTime, fast])
  if (!list.length) return null
  return (
    <div className={`activity-stack ${className}`} role="list" aria-label="Activity">
      {list.map((a) => <div role="listitem" key={`${a.id}:${a.name}`}><ActivityCard a={a} multi={list.length > 1} /></div>)}
    </div>
  )
}

function Banner({ profile, edit }) {
  if (edit?.bannerCrop) return edit.bannerCrop
  return (
    <div className={'pf-banner' + (edit ? ' editable' : '')} style={{ background: profile.banner_color }}>
      {profile.banner_url && <img src={profile.banner_url} alt="" draggable="false" decoding="async" />}
      {edit && (
        <>
          <button type="button" className="pf-edit-hit" onClick={edit.onBanner} disabled={edit.busy === 'banner'} aria-label={profile.banner_url ? 'Change banner' : 'Add a banner'}>
            <span className="pf-edit-pill"><Icon name="image" size={14} />{edit.busy === 'banner' ? 'Uploading…' : profile.banner_url ? 'Change banner' : 'Add a banner'}</span>
          </button>
          {profile.banner_url && <button type="button" className="pf-edit-x" onClick={edit.onRemoveBanner} aria-label="Remove banner" title="Remove banner"><Icon name="trash" size={14} /></button>}
        </>
      )}
    </div>
  )
}

// A decorated profile picture is not covered by the status dot, so the status is shown beside the name instead.
function StatusChip({ profile }) {
  const status = usePresenceOf(profile.id)
  if (profile.is_system || !profile.deco || profile.deco === 'none') return null
  const st = status || 'offline'
  return <span className="pf-status small"><i className={`status-dot-inline s-${st}`} style={{ background: STATUS_COLOR[st] }} />{st === 'dnd' ? 'Do not disturb' : st[0].toUpperCase() + st.slice(1)}</span>
}

/* "Online on Desktop app and Website": where someone is right now (only while they are online). */
function WhereLine({ profile }) {
  const status = usePresenceOf(profile.id)
  const where = usePlatformsOf(profile.id)
  const list = where ? where.split(',').filter((p) => PLATFORM[p]) : []
  if (profile.is_system || status === 'offline' || !list.length) return null
  return (
    <span className="pf-where">
      {list.map((p) => <Icon key={p} name={PLATFORM[p].icon} size={13} />)}
      <span>{list.map((p) => PLATFORM[p].label).join(' and ')}</span>
    </span>
  )
}

/* Links on a profile: one row per link with the site's name and the handle. The compact card shows round icon buttons. */
function SocialLinks({ links, compact }) {
  if (compact) {
    return (
      <div className="soc-icons umenu-links">
        {links.map((l) => { const x = siteOf(l.url); return <a key={l.url} className="soc-ico" href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc" data-tip={`${x.name}${x.handle ? `: ${x.handle}` : ''}`} aria-label={`${x.name} ${x.handle}`}><Icon name={x.icon} size={16} /></a> })}
      </div>
    )
  }
  return (
    <div className="soc-grid">
      {links.map((l) => {
        const x = siteOf(l.url)
        return (
          <a key={l.url} className="soc-card" href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc" title={l.url}>
            <span className="soc-tile"><Icon name={x.icon} size={18} /></span>
            <span className="soc-text"><span className="soc-site ellipsis">{x.name}</span><strong className="ellipsis">{x.handle || hostLabel(l.url)}</strong></span>
            <Icon name="popout" size={13} className="soc-go" />
          </a>
        )
      })}
    </div>
  )
}

/* The one profile card. The profile popup, your own menu and the editor preview all draw it, so they always match. */
function GroupBadgeRowSec({ profile }) {
  const gb = useGroupBadges(profile.id)
  return gb.length ? <div className="pf-sec"><h3>Group badges</h3><GroupBadgeRow profile={profile} /></div> : null
}
export function CardBody({ profile, founder, role, memberRoles, onSet, size = 84, flat, bare, compact, label, onClose, footer, children, edit }) {
  const links = linksOf(profile)
  const theme = themeColors(profile.card_theme)
  const roleLabel = role === 'founder' || founder ? 'Founder' : null
  const F = edit?.fields
  return (
    <div
      className={`pfull ${flat ? "flat" : ""} ${bare ? "bare" : ""} ${compact ? "compact-card" : ""}`}
      data-theme={theme ? profile.card_theme : undefined}
      role={label ? 'dialog' : undefined}
      aria-modal={label ? 'true' : undefined}
      aria-label={label}
      style={{ '--pc': profile.accent_color, '--pb': theme ? theme[0] : profile.banner_color, '--pb2': theme ? theme[1] : undefined }}
    >
      {onClose && <button className="icon-btn pf-close" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button>}
      {edit?.slots?.theme && !edit.bannerCrop && <div className="pf-theme-anchor">{edit.slots.theme}</div>}
      <Banner profile={profile} edit={edit} />
      <div className="pf-top">
        <span className={'pf-avatar' + (edit ? ' editable' : '')}>
          <Avatar profile={profile} size={size} status={!edit} />
          {edit?.slots?.status}
          {edit?.slots?.deco}
          {edit && <button type="button" className="pf-edit-av" onClick={edit.onAvatar} disabled={edit.busy === 'avatar'} aria-label="Change profile picture"><Icon name="image" size={18} /><span>{edit.busy === 'avatar' ? '…' : 'Change'}</span></button>}
          {edit && profile.avatar_url && <button type="button" className="pf-edit-avx" onClick={edit.onRemoveAvatar} aria-label="Remove profile picture" title="Remove picture"><Icon name="x" size={12} /></button>}
        </span>
        {edit?.slots?.bubble || <Bubble profile={profile} onSet={onSet} />}
      </div>
      <div className="pf-name">
        <span className="pf-title">
          {F ? (
            <label className="pf-field pf-field-name"><span className="sr-only">Display name</span>
              <input value={F.form.display_name} onChange={F.set('display_name')} maxLength={32} placeholder="Display name" aria-invalid={!!F.nameError} style={{ color: profile.accent_color }} />
            </label>
          ) : <Name profile={profile} as="strong" className="pf-display" />}
          {edit?.slots?.nameStyle}
          {!F && !profile.is_bot && <GroupTagInline uid={profile.id} />}
          {edit?.slots?.badges || <BadgeRow profile={profile} founder={founder || role === 'founder'} labels max={6} />}
        </span>
        {F ? (
          <span className="pf-handle-row">
            <label className="pf-field pf-field-user"><span className="sr-only">Username</span><b aria-hidden="true">@</b>
              <input value={F.form.username} onChange={(e) => F.setForm((f) => ({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') }))} maxLength={20} autoCapitalize="none" autoCorrect="off" spellCheck="false" aria-invalid={!!F.userError} />
            </label>
            <label className="pf-field pf-field-pro"><span className="sr-only">Pronouns</span>
              <input value={F.form.pronouns || ''} onChange={F.set('pronouns')} maxLength={20} placeholder="Pronouns" />
            </label>
          </span>
        ) : <span className="muted small">@{profile.username}{profile.pronouns && <> <i className="dot" /> {profile.pronouns}</>}</span>}
        {F && (F.nameError || F.userError) && <span className="pc-err" role="alert">{F.nameError || F.userError}</span>}
        {F && F.form.username !== F.profile.username && !F.userError && <span className="muted tiny">Usernames can be changed once every 14 days.</span>}
        {profile.real_name && !F && <span className="muted tiny">Goes by {profile.real_name} everywhere else</span>}
        <StatusChip profile={profile} />
        <WhereLine profile={profile} />
        <LocalTime zone={profile.timezone} />
      </div>
      <ActivityLine profile={profile} />
      {compact ? (
        links.length > 0 && <SocialLinks links={links} compact />
      ) : (
      <div className="pf-panel">
        {profile.is_system && (
          <div className="pf-sec pf-bot">
            <span className="pf-bot-ico"><Icon name="shield" size={18} /></span>
            <div><h3>Official account</h3><p>This is Nook itself. It sends you notes about your account, like a welcome, a report outcome or a message from the team. You cannot reply to it.</p></div>
          </div>
        )}
        {profile.is_bot && !profile.is_system && (
          <div className="pf-sec pf-bot">
            <span className="pf-bot-ico"><Icon name="bot" size={18} /></span>
            <div><h3>Webhook</h3><p>This account posts messages sent by a webhook. It cannot be messaged.</p></div>
          </div>
        )}
        {F ? (
          <div className="pf-sec">
            <h3>About me</h3>
            <textarea className="pf-field pf-bio" value={F.form.bio || ''} onChange={F.set('bio')} maxLength={200} rows={3} placeholder="Tell people a little about you" aria-label="About me" />
            <span className="pf-count">{(F.form.bio || '').length}/200</span>
          </div>
        ) : profile.bio && (<div className="pf-sec"><h3>About me</h3><p>{profile.bio}</p></div>)}
        {F ? (
          <div className="pf-sec">
            <h3>Links <span className="muted tiny">{F.links.filter((l) => l.trim()).length}/5</span></h3>
            <div className="links-edit">
              {F.links.map((l, i) => {
                const bad = l.trim() && !normalizeUrl(l)
                return (
                  <div className={'link-input' + (bad ? ' bad' : '')} key={i}>
                    <Icon name="link" size={14} />
                    <input value={l} onChange={(e) => F.setLinks((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? 'youtube.com/@you' : 'Another link'} maxLength={200} autoCapitalize="none" spellCheck="false" aria-label={`Link ${i + 1}`} />
                  </div>
                )
              })}
            </div>
          </div>
        ) : links.length > 0 && (
          <div className="pf-sec">
            <h3>Links</h3>
            <SocialLinks links={links} />
          </div>
        )}
        {edit?.slots?.groupBadges ? (
          <div className="pf-sec"><h3>Group badges</h3>{edit.slots.groupBadges}</div>
        ) : !profile.is_bot && <GroupBadgeRowSec profile={profile} />}
        <div className="pf-sec pf-two">
          <div><h3>Nook member since</h3><p>{profile.created_at ? since(profile.created_at) : 'Today'}</p></div>
        </div>
        {(roleLabel || memberRoles?.length > 0) && (
          <div className="pf-sec">
            <h3>Roles in this group</h3>
            <div className="pf-roles">
              {roleLabel && <span className="pf-role"><i style={{ background: 'var(--accent)' }} />Founder</span>}
              {(memberRoles || []).map((r) => <span key={r.id} className="pf-role" style={{ '--rc': r.color }}>{r.icon ? <RoleIcon icon={r.icon} size={14} /> : <i />}{r.name}</span>)}
            </div>
          </div>
        )}
        {F?.extra}
        {children}
      </div>
      )}
      {footer}
    </div>
  )
}

/* Full profile, opened by clicking a name or avatar. */
export function ProfileCard({ profile, me, role, memberRoles, onClose, onMessage, onBlocked, onEdit }) {
  const links = linksOf(profile)
  const isMe = profile.id === me.id
  const noteKey = `nook-note-${profile.id}`
  const [note, setNote] = useState(() => { try { return localStorage.getItem(noteKey) || '' } catch { return '' } })
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  async function reportUser() {
    const r = await reportDialog({ title: `Report @${profile.username}`, body: 'Tell us what is wrong with this account. We never tell them who reported them.' })
    if (!r) return
    const row = { reporter: me.id, reported_user: profile.id, reason: (r.reason || r.category).slice(0, 500), message_snapshot: `[profile] @${profile.username}`, category: r.category }
    let { error } = await supabase.from('reports').insert(row)
    if (error && /category/i.test(error.message)) ({ error } = await supabase.from('reports').insert({ ...row, category: undefined }))
    notify(error ? error.message : 'Thanks, your report was sent.', error ? 'error' : 'info')
  }
  async function block() {
    if (!(await confirmDialog({ title: `Block @${profile.username}?`, body: "They won't be able to DM you. You can unblock them in Settings.", confirmLabel: 'Block', danger: true }))) return
    const { error } = await supabase.from('blocks').insert({ blocker: me.id, blocked: profile.id })
    notify(error ? error.message : 'Blocked.', error ? 'error' : 'info')
    onBlocked?.()
    onClose()
  }
  const [rel, setRel] = useState(null) // null (loading) | { status, mine, id }
  useEffect(() => {
    if (isMe || profile.is_bot) return
    let live = true
    supabase.from('friendships').select('*').or(`and(requester.eq.${me.id},addressee.eq.${profile.id}),and(requester.eq.${profile.id},addressee.eq.${me.id})`).maybeSingle()
      .then(({ data }) => { if (live) setRel(data ? { id: data.id, status: data.status, mine: data.requester === me.id } : { status: 'none' }) })
    return () => { live = false }
  }, [isMe, me.id, profile.id])
  async function addFriend() {
    const { data, error } = await supabase.rpc('send_friend_request', { uname: profile.username })
    if (error) return notify(error.message, 'error')
    setRel({ status: data === 'accepted' || data === 'already' ? 'accepted' : 'pending', mine: data === 'sent' || data === 'pending' })
    notify(data === 'accepted' ? `You and ${profile.display_name || profile.username} are now friends.` : 'Friend request sent.')
  }
  const saveNote = () => { try { note ? localStorage.setItem(noteKey, note) : localStorage.removeItem(noteKey) } catch { /* private mode */ } }
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <CardBody profile={profile} role={role} memberRoles={memberRoles} label={`${profile.display_name || profile.username}'s profile`} onClose={onClose} footer={
        <div className="pf-actions">
          {isMe ? (
            <button className="primary" onClick={() => { onClose(); onEdit?.() }}><Icon name="pencil" size={15} /> Edit profile</button>
          ) : (
            <>
              {!profile.is_bot && !profile.is_system && <button className="primary" onClick={() => { onMessage(profile.id); onClose() }}><Icon name="message" size={15} /> Message</button>}
              {!profile.is_bot && rel && rel.status === 'none' && <button className="ghost" onClick={addFriend}><Icon name="plus" size={15} /> Add friend</button>}
              {!profile.is_bot && rel && rel.status === 'pending' && <span className="muted small pill-note">{rel.mine ? 'Request sent' : 'Wants to be friends'}</span>}
              {!profile.is_bot && rel && rel.status === 'accepted' && <span className="muted small pill-note"><Icon name="check" size={13} /> Friends</span>}
              <button className="ghost icon-only" onClick={reportUser} title="Report" aria-label="Report"><Icon name="flag" size={15} /></button>
              <button className="ghost danger icon-only" onClick={block} title="Block" aria-label="Block"><Icon name="ban" size={15} /></button>
            </>
          )}
        </div>
      }>
        {!isMe && (
          <div className="pf-sec">
            <h3>Note <span className="muted tiny">only you see this</span></h3>
            <textarea className="pf-note" rows={2} maxLength={200} placeholder="Click to add a note" value={note} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} />
          </div>
        )}
      </CardBody>
    </div>
  )
}

/* Your own menu above your name: status, custom status, edit profile, copy ID. */
function AccountsView({ profile, onBack }) {
  const [list, setList] = useState(savedAccounts)
  const [busy, setBusy] = useState(null)
  const others = list.filter((a) => a.id !== profile.id)
  async function go(a) {
    setBusy(a.id)
    try { await switchAccount(a.id) } catch (e) { notify(e.message, 'error'); setBusy(null); setList(savedAccounts()) }
  }
  return (
    <div className="umenu-list">
      <button className="umenu-back" onClick={onBack}><Icon name="chevron" size={14} className="to-left" /> Accounts</button>
      <div className="acct-row current">
        <Avatar profile={profile} size={32} />
        <span className="acct-text"><strong className="ellipsis">{profile.display_name || profile.username}</strong><span className="muted tiny ellipsis">@{profile.username}</span></span>
        <span className="acct-now"><Icon name="check" size={14} /> In use</span>
      </div>
      {others.map((a) => (
        <div className="acct-row" key={a.id}>
          <button type="button" className="acct-go" onClick={() => go(a)} disabled={busy === a.id} aria-label={`Switch to ${a.display_name || a.username || a.email}`}>
            <Avatar profile={{ id: a.id, username: a.username || '?', display_name: a.display_name, avatar_url: a.avatar_url, accent_color: a.accent_color }} size={32} />
            <span className="acct-text"><strong className="ellipsis">{a.display_name || a.username || a.email}</strong><span className="muted tiny ellipsis">{busy === a.id ? 'Switching…' : a.username ? '@' + a.username : a.email}</span></span>
          </button>
          <button type="button" className="icon-btn" title="Forget this account on this device" aria-label="Forget this account" onClick={() => { forgetAccount(a.id); setList(savedAccounts()) }}><Icon name="x" size={14} /></button>
        </div>
      ))}
      {others.length === 0 && <p className="muted tiny acct-empty">Add another account to switch between them without signing in again.</p>}
      <div className="umenu-sep" />
      {list.length < 5
        ? <button className="umenu-row" onClick={() => addAnotherAccount()}><Icon name="plus" size={16} /> Add another account</button>
        : <p className="muted tiny acct-empty">You can keep up to 5 accounts on this device.</p>}
    </div>
  )
}

export function UserMenu({ profile, onClose, onEdit, onVoice, onDev, onSignOut, onHome, reload }) {
  const [view, setView] = useState('main') // main | settings | status | custom | activity | accounts
  const [actType, setActType] = useState(profile.activity_type || 'playing')
  const [actName, setActName] = useState(profile.activity_name || '')
  const [text, setText] = useState(profile.status_text || '')
  const [clear, setClear] = useState('never')
  const ref = useRef(null)

  useEffect(() => { loadEmoji() }, [])
  useEffect(() => {
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose() }
    const k = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', away)
    window.addEventListener('keydown', k)
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('keydown', k) }
  }, [onClose])

  async function save(patch, done = true) {
    const { error } = await supabase.from('profiles').update(patch).eq('id', profile.id)
    if (error) return notify(error.message, 'error')
    await reload()
    if (done) setView('main')
  }
  const cur = STATUSES.find((s) => s.id === profile.status) || STATUSES[0]

  return (
    <div className="umenu" ref={ref} role="menu" style={{ '--pc': profile.accent_color }}>
      {view === 'main' && (
        <>
          <div className="um-top">
            <div className="um-banner" style={profile.banner_url ? { backgroundImage: `url("${profile.banner_url}")` } : undefined} />
            <div className="um-who">
              <span className="um-avatar"><Avatar profile={profile} size={64} status /></span>
              <strong className="um-name ellipsis"><Name profile={profile} /></strong>
              <span className="muted small ellipsis">@{profile.username}</span>
              <BadgeRow profile={profile} size={18} max={12} />
            </div>
          </div>
          <div className="um-actions">
            <button type="button" onClick={() => setView('status')} aria-label={`Status: ${cur.label}. Change status`}><span className="um-ic"><span className="sdot" style={{ background: cur.color }} /></span><span className="ellipsis">{cur.label}</span></button>
            <button type="button" onClick={() => { onClose(); onEdit() }}><span className="um-ic"><Icon name="pencil" size={16} /></span><span>Edit profile</span></button>
            <button type="button" onClick={() => setView('settings')}><span className="um-ic"><Icon name="settings" size={16} /></span><span>Settings</span></button>
          </div>
        </>
      )}

      {view === 'settings' && (
        <div className="umenu-list">
          <button className="umenu-back" onClick={() => setView('main')}><Icon name="chevron" size={14} className="to-left" /> Settings</button>
          <button className="umenu-row" onClick={() => setView('custom')}><Icon name="smile" size={16} /> <span className="grow">{profile.status_text ? 'Change custom status' : 'Set a custom status'}</span></button>
          <button className="umenu-row" onClick={() => setView('activity')}><Icon name="play" size={16} /> <span className="grow">{manualActivity(profile) ? 'Change activity' : 'Set an activity'}</span></button>
          <button className="umenu-row" role="switch" aria-checked={profile.activity_auto !== false} onClick={() => save({ activity_auto: profile.activity_auto === false, ...(profile.activity_auto !== false ? { activities: [], activity_seen: null } : {}) }, false)}>
            <Icon name="sparkle" size={16} /> <span className="grow">{desktop ? "Show games and what I'm doing" : "Show what I'm doing"}</span><span className={`switch ${profile.activity_auto !== false ? 'on' : ''}`} aria-hidden="true" />
          </button>
          <div className="umenu-sep" />
          <button className="umenu-row" onClick={() => { onClose(); onVoice() }}><Icon name="headphones" size={16} /> <span className="grow">Voice and video</span></button>
          {onDev && <button className="umenu-row" onClick={() => { onClose(); onDev() }}><Icon name="grid" size={16} /> <span className="grow">App Library</span></button>}
          {onHome && !desktop && <button className="umenu-row" onClick={() => { onClose(); onHome() }}><Icon name="leaf" size={16} /> <span className="grow">Nook home page</span></button>}
          <button className="umenu-row" onClick={() => setView('accounts')}><Icon name="users" size={16} /> <span className="grow">Switch account</span><Icon name="chevron" size={14} className="to-right" /></button>
          <button className="umenu-row" onClick={async () => { try { await navigator.clipboard.writeText(profile.id); notify('User ID copied.') } catch { notify('Could not copy.', 'error') } onClose() }}><Icon name="copy" size={16} /> <span className="grow">Copy my user ID</span></button>
          <div className="umenu-sep" />
          <button className="umenu-row danger" onClick={onSignOut}><Icon name="logout" size={16} /> <span className="grow">Sign out</span></button>
        </div>
      )}

      {view === 'accounts' && <AccountsView profile={profile} onBack={() => setView('settings')} />}

      {view === 'status' && (
        <div className="umenu-list">
          <button className="umenu-back" onClick={() => setView('main')}><Icon name="chevron" size={14} className="to-left" /> Status</button>
          {STATUSES.map((s) => (
            <button key={s.id} className="umenu-row two" onClick={() => save({ status: s.id })}>
              <span className="sdot" style={{ background: s.color }} />
              <span className="grow"><strong>{s.label}</strong><span className="muted tiny">{s.desc}</span></span>
              {profile.status === s.id && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
      )}

      {view === 'activity' && (
        <div className="umenu-custom">
          <button className="umenu-back" onClick={() => setView('settings')}><Icon name="chevron" size={14} className="to-left" /> Activity</button>
          <div className="act-types" role="radiogroup" aria-label="Activity type">
            {ACTIVITIES.filter((a) => !a.auto).map((a) => <button type="button" key={a.id} role="radio" aria-checked={actType === a.id} className={`choice small ${actType === a.id ? 'on' : ''}`} onClick={() => setActType(a.id)}><Icon name={a.icon} size={13} /> {a.verb}</button>)}
          </div>
          <input value={actName} maxLength={60} autoFocus placeholder={`Name of ${ACTIVITIES.find((a) => a.id === actType)?.hint}`} onChange={(e) => setActName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && actName.trim() && save({ activity_type: actType, activity_name: actName.trim(), activity_at: new Date().toISOString(), activity_src: null, activity_icon: null, activity_seen: null })} />
          <p className="muted tiny">Shown on your profile and next to your name. It clears itself after a day.</p>
          <div className="row">
            {manualActivity(profile) && <button className="ghost" onClick={() => save({ activity_type: null, activity_name: null, activity_at: null, activity_src: null, activity_icon: null, activity_seen: null })}>Clear</button>}
            <button className="primary grow-btn" disabled={!actName.trim()} onClick={() => save({ activity_type: actType, activity_name: actName.trim(), activity_at: new Date().toISOString(), activity_src: null, activity_icon: null, activity_seen: null })}>Save</button>
          </div>
        </div>
      )}

      {view === 'custom' && (
        <div className="umenu-custom">
          <button className="umenu-back" onClick={() => setView('settings')}><Icon name="chevron" size={14} className="to-left" /> Custom status</button>
          <input value={text} maxLength={60} autoFocus placeholder="What are you up to? Emojis welcome" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save({ status_text: replaceShortcodes(text.trim()), status_icon: '', status_expires_at: text.trim() ? expiryFor(clear) : null })} />
          <label>Clear after
            <select value={clear} onChange={(e) => setClear(e.target.value)}>{CLEAR_AFTER.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          </label>
          <div className="row">
            {profile.status_text && <button className="ghost" onClick={() => save({ status_text: '', status_icon: '', status_expires_at: null })}>Clear</button>}
            <button className="primary grow-btn" onClick={() => save({ status_text: replaceShortcodes(text.trim()), status_icon: '', status_expires_at: text.trim() ? expiryFor(clear) : null })}>Save</button>
          </div>
        </div>
      )}
    </div>
  )
}
