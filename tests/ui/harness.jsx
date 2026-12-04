import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/styles.css'
import Mascot, { Logo, MASCOT_MOODS } from '../../src/components/Mascot.jsx'
import Forum from '../../src/components/Forum.jsx'
import Scheduled from '../../src/components/Scheduled.jsx'
import GettingStarted from '../../src/components/GettingStarted.jsx'
import ChatSearch from '../../src/components/ChatSearch.jsx'
import EncNotices from '../../src/components/ChatNotices.jsx'
import { AdminHealth } from '../../src/components/AdminPanel.jsx'
import MentionsInbox from '../../src/components/MentionsInbox.jsx'
import Disappearing from '../../src/components/Disappearing.jsx'
import Forward from '../../src/components/Forward.jsx'
import EditHistory from '../../src/components/EditHistory.jsx'
import Insights from '../../src/components/Insights.jsx'
import Events from '../../src/components/Events.jsx'
import Welcome from '../../src/components/Welcome.jsx'
import { GroupModal, GroupBrand } from '../../src/components/Modals.jsx'
import Automod from '../../src/components/Automod.jsx'
import RolesTab, { MemberRoles } from '../../src/components/Roles.jsx'
import ProfileCustomize, { DecoPicker, NameStyle } from '../../src/components/ProfileCustomize.jsx'
import { SlashForm } from '../../src/components/Slash.jsx'
import Icon from "../../src/components/Icon.jsx"
import Avatar from '../../src/components/Avatar.jsx'
import { CardBody } from '../../src/components/ProfileUI.jsx'
import { BadgeRow } from '../../src/badges.jsx'
import Webhooks from '../../src/components/Webhooks.jsx'
import Shortcuts from '../../src/components/Shortcuts.jsx'
import { DECO_LIST } from '../../src/decorations.jsx'
import { seedPresence } from '../../src/presence.jsx'
import { ActivityMenu } from '../../src/components/Activities.jsx'
import { StaffTab, GroupManage, BotManage, Settings as AdminSettings } from '../../src/components/AdminPanel.jsx'
import { DialogHost } from '../../src/dialog.jsx'
import SoundTrim from '../../src/components/SoundTrim.jsx'
import { PingBadge } from '../../src/call/CallUI.jsx'
import GroupTools, { ToolSwitches } from '../../src/components/GroupTools.jsx'
import ImageCropper from '../../src/components/ImageCropper.jsx'
import { UserMenu } from '../../src/components/ProfileUI.jsx'

localStorage.setItem('nook.accounts', JSON.stringify([
  { id: 'u1', username: 'amy', display_name: 'Amy', email: 'a@x.dev', access_token: 'x', refresh_token: 'y' },
  { id: 'u2', username: 'bee_the_longest_username_ever', display_name: 'Bee With A Very Long Display Name', email: 'b@x.dev', access_token: 'x', refresh_token: 'y' }]))
const me = { id: 'u1', username: 'amy', display_name: 'Amy', accent_color: '#7c8cff', status: 'online', deco: 'crown' }
const authors = { u2: { id: 'u2', username: 'bee', display_name: 'Bee', accent_color: '#ff7ab6' } }

function Search() {
  const [scope, setScope] = useState('channel'), [query, setQuery] = useState('hello from:bee')
  const results = [{ id: 'r1', author_id: 'u2', created_at: new Date().toISOString(), channel_name: 'general', content: 'hello there, this is a long search result that should be cut off nicely by the ellipsis rule' }]
  return <div style={{ width: 'min(520px, 100%)' }}><ChatSearch scope={scope} setScope={setScope} query={query} setQuery={setQuery} runSearch={(e) => e.preventDefault()} groupId="g" target={{ channel_id: 'c' }} results={results} setResults={() => {}} authors={authors} view={(r) => ({ text: r.content })} openResult={() => {}} /></div>
}
function Notices() {
  return <div style={{ width: 'min(520px, 100%)' }}>
    <EncNotices target={{ dm_id: 'd1' }} sess={{ status: 'ready', changed: true }} title="Bee" setSafetyOpen={() => {}} setPlain={() => {}} />
    <EncNotices target={{ dm_id: 'd2' }} sess={{ status: 'locked' }} title="Bee" setSafetyOpen={() => {}} setPlain={() => {}} />
    <EncNotices target={{ dm_id: 'd3' }} sess={{ status: 'no-peer' }} title="Bee" setSafetyOpen={() => {}} setPlain={() => {}} />
  </div>
}
const roles = [{ id: 'r1', name: 'Moderator', color: '#ff8fb1', perms: ['messages', 'members'] }, { id: 'r2', name: 'Helper', color: '#7be0a0', perms: ['invites'] }]
const members = [{ user_id: 'u1', role_ids: ['r1'] }, { user_id: 'u2', role_ids: ['r1', 'r2'] }]
function Roles() {
  return <div style={{ width: 'min(640px, 100%)' }}><RolesTab group={{ id: 'g' }} roles={roles} members={members} reload={() => {}} onChanged={() => {}} />
    <MemberRoles group={{ id: 'g' }} member={members[1]} roles={roles} onDone={() => {}} /></div>
}
const pick = [{ id: 'r1', name: 'Minecraft', color: '#7be0a0' }, { id: 'r2', name: 'Shooters', color: '#ff6b8a' }, { id: 'r3', name: 'Party games', color: '#ffd36b' }]
const ments = [
  { id: 'm1', channel_id: 'c', channel_name: 'general', group_id: 'g', group_name: 'Block Party', author_id: 'u2', content: 'hey @amy are you coming tonight? we need one more person for the long quest and it would be great to have you', created_at: new Date(Date.now() - 300000).toISOString(), direct: true },
  { id: 'm2', channel_id: 'c', channel_name: 'announcements', group_id: 'g2', group_name: 'Study Group', author_id: 'u2', content: '@everyone exam moved to friday', created_at: new Date(Date.now() - 86400000 * 2).toISOString(), direct: false }]
const galleryImg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><rect width='400' height='300' fill='%23556'/></svg>"
function DecoScene() {
  const [v, setV] = useState('none')
  const p = { id: 'u1', username: 'amy', display_name: 'Amy', avatar_url: null, accent_color: '#7c8cff' }
  return <div style={{ width: 'min(520px, 100%)' }}><div className="hero-demo" style={{ display: 'grid', placeItems: 'center', padding: 32 }}><Avatar profile={{ ...p, deco: v }} size={96} /></div><DecoPicker value={v} preview={p} onChange={setV} /></div>
}
const badgeUser = { timezone: 'Asia/Tokyo', id: 'u1', username: 'amy', display_name: 'Amy the Brave', accent_color: '#7c8cff', badges: ['staff', 'early', 'supporter', 'bughunter', 'creator', 'tester', 'champion'], created_at: new Date(Date.now() - 400 * 86400000).toISOString(), bio: 'Hello there', socials: [] }
function CropScene({ kind }) {
  const [file, setFile] = useState(null)
  const [out, setOut] = useState('')
  useEffect(() => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 500
    const g = c.getContext('2d'); g.fillStyle = '#7c8cff'; g.fillRect(0, 0, 800, 500); g.fillStyle = '#fff'; g.fillRect(100, 100, 200, 200)
    c.toBlob((b) => setFile(new File([b], 'a.png', { type: 'image/png' })))
  }, [])
  return <div>{file && !out && <ImageCropper kind={kind} file={file} onCancel={() => {}} onDone={(f) => { const i = new Image(); i.onload = () => setOut(`${i.naturalWidth}x${i.naturalHeight}`); i.src = URL.createObjectURL(f) }} />}<div id="cropped">{out}</div></div>
}
function NameScene() {
  const [form, setForm] = useState({ name_font: 'default', name_effect: 'none', accent_color: '#7c8cff', name_color2: '' })
  const p = { id: 'u1', username: 'amy', display_name: 'Amy', accent_color: '#7c8cff' }
  return <div style={{ width: 'min(560px, 100%)' }}><NameStyle form={form} setForm={setForm} preview={p} /><div id="picked">{form.name_font}/{form.name_effect}</div></div>
}
function ProfileScene() {
  const base = { id: 'me', badges: ['early', 'supporter', 'bughunter'], created_at: '2025-01-01T00:00:00Z', username: 'amy', display_name: 'Amy', accent_color: '#7cc4ff', banner_color: '#3a3f7a', banner_url: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="680" height="240"><rect width="680" height="240" fill="%23c06"/><circle cx="500" cy="80" r="90" fill="%23fc6"/></svg>', avatar_url: null, status: 'online', status_text: '', bio: '', pronouns: '', timezone: '', card_theme: 'default', deco: 'none', name_font: 'default', name_effect: 'none', name_color2: '' }
  const [form, setForm] = useState(base)
  const [links, setLinks] = useState(['', ''])
  return <div className="modal wide" style={{ position: 'static', maxHeight: 'none' }}><ProfileCustomize tab="profile" form={form} setForm={setForm} links={links} setLinks={setLinks} busy={null} pick={() => {}} error="" preview={form} profile={base} dirty={form !== base} onSave={() => {}} onCancel={() => {}} nameError="" /></div>
}

const gsvg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect width="600" height="200" fill="#36a"/><circle cx="420" cy="70" r="70" fill="#fa3"/></svg>')
const scenes = {
  groupbrand: <div className="modal" style={{ position: 'static', maxHeight: 'none', padding: 16 }}><GroupBrand group={{ name: 'Block Party', banner_url: gsvg, icon_url: null }} canIcon canBanner busy={false} onIcon={() => {}} onBanner={() => {}} onRemoveIcon={() => {}} onRemoveBanner={() => {}} /></div>,
  profilesettings: <ProfileScene />,
  namestyle: <NameScene />,
  started: <div style={{ padding: 16, width: 'min(480px, 100%)' }}><GettingStarted steps={[{ id: 'a', title: 'Add a profile picture', hint: 'So friends know it is you.', cta: 'Set up', done: true, onClick() {} }, { id: 'b', title: 'Add a friend', hint: 'Search by username.', cta: 'Add', done: false, onClick() {} }, { id: 'c', title: 'Create or join a group', hint: 'Channels, roles and calls for your people.', cta: 'Start', done: false, onClick() {} }]} /></div>,
  forum: <div style={{ display: 'flex', height: 560, width: 'min(900px, 100%)' }}><Forum channel={{ id: 'f1', name: 'ideas', topic: 'Share and vote' }} me={{ id: 'u1' }} canModerate onOpen={() => {}} onMenu={() => {}} /></div>,
  tools: <GroupTools group={{ id: 'g', tools: ['tasks', 'notes'] }} me={{ id: 'u1' }} canManage onClose={() => {}} />,
  toolswitch: <div className="modal" style={{ padding: 16 }}><ToolSwitches group={{ id: 'g', tools: ['tasks'] }} /></div>,
  adminsettings: <div className="adm" style={{ padding: 16, background: 'var(--bg-2)', display: 'grid', gap: 16 }}><AdminSettings /></div>,
  bannerhead: <div style={{ width: 'min(260px, 100%)', background: 'var(--bg-1)' }}><div className="side-head has-banner" style={{ '--gb': `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="260" height="120"><rect width="260" height="120" fill="#d6a548"/></svg>')}")` }}><strong className="ellipsis">Block Party With A Very Long Name</strong><button className="icon-btn" aria-label="Events"><Icon name="calendar" size={16} /></button><button className="icon-btn" aria-label="Group settings"><Icon name="sliders" size={16} /></button></div></div>,
  slashpick: <div style={{ padding: 16, maxWidth: 520, background: 'var(--bg-2)' }}><SlashForm cmd={{ name: 'promote', description: 'Give a role', bot_username: 'helper', bot_name: 'Helper', options: [{ name: 'where', description: 'Channel', type: 'channel', required: true }, { name: 'role', description: 'Role', type: 'role', required: true }, { name: 'song', description: 'Song', type: 'string', autocomplete: true }] }} people={[]} groupId="g1" onRun={async () => ''} onCancel={() => {}} /></div>,
  manyroles: <div style={{ padding: 16, maxWidth: 520, background: 'var(--bg-2)' }}><RolesTab group={{ id: 'g1' }} roles={Array.from({ length: 30 }, (_, i) => ({ id: 'r' + i, name: i === 7 ? 'Moderators' : 'Role ' + (i + 1), color: '#7c8cff', perms: [], pickable: false }))} members={[]} reload={() => {}} onChanged={() => {}} /></div>,
  botmanage: <div className="adm" style={{ padding: 16, background: 'var(--bg-2)' }}><article className="adm-card split"><BotManage b={{ id: 'b1', username: 'helper', display_name: 'Helper Bot' }} /></article></div>,
  groupmanage: <div className="adm" style={{ padding: 16, background: 'var(--bg-2)' }}><article className="adm-card split"><GroupManage g={{ id: 'g1' }} /></article></div>,
  staffpanel: <div className="adm" style={{ padding: 16, background: 'var(--bg-2)' }}><StaffTab owner /></div>,
  trim: (() => { // a 12 second test tone, so the picker has something longer than 8 seconds to cut
    const rate = 8000; const n = rate * 12; const dv = new DataView(new ArrayBuffer(44 + n * 2)); const t = (o, x) => [...x].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)))
    t(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); t(36, 'data'); dv.setUint32(40, n * 2, true)
    for (let i = 0; i < n; i += 1) dv.setInt16(44 + i * 2, Math.sin(i / 12) * 12000 * Math.abs(Math.sin(i / 9000)), true)
    return <SoundTrim file={new File([dv.buffer], 'airhorn.wav', { type: 'audio/wav' })} onDone={() => {}} />
  })(),
  ping: <div style={{ display: 'flex', gap: 12, padding: 20, background: 'var(--bg-1)' }}><PingBadge ms={42} /><PingBadge ms={160} /><PingBadge ms={400} /></div>,
  menus: <div style={{ display: 'flex', gap: 24, padding: 24, background: 'var(--bg-2)', minHeight: 560, alignItems: 'flex-start' }}>
    <div style={{ position: 'relative', width: 330, height: 520 }}><ActivityMenu act={null} onStart={() => {}} onOpen={() => {}} onClose={() => {}} /></div>
    <div className="ctx" style={{ position: 'static' }}>
      <button className="ctx-item"><Icon name="reply" size={15} />Reply</button><button className="ctx-item"><Icon name="pin" size={15} />Pin message</button><button className="ctx-item"><Icon name="smile" size={15} />Add reaction</button>
      <div className="ctx-sep" /><button className="ctx-item danger"><Icon name="trash" size={15} />Delete message</button></div></div>,
  scheduled: <Scheduled target={{ channel_id: 'c1' }} text="See you all at the game tonight, bring snacks!" me={{ id: 'u1' }} onClose={() => {}} onScheduled={() => {}} />,
  mascot: <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: 16, background: 'var(--bg-2)' }}><Logo size={40} />{MASCOT_MOODS.map((m) => <Mascot key={m} mood={m} size={64} />)}<Mascot mood="wave" size={120} animated /><Mascot mood="happy" size={120} animated /></div>,
  cropavatar: <CropScene kind="avatar" />,
  cropbanner: <CropScene kind="banner" />,
  decodot: (<div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 14, padding: 24, background: 'var(--bg-1)', width: 'min(900px, 100%)', '--dot-ring': 'var(--bg-1)' }}>{DECO_LIST.slice(0, 16).flatMap(([id]) => [28, 36, 48].map((z) => <div key={id + z} style={{ display: 'grid', placeItems: 'center', height: 64 }}><Avatar profile={{ id: 'y' + id + z, username: id, display_name: id, deco: id, avatar_url: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="%23c9a"/><circle cx="32" cy="26" r="12" fill="%23fff"/></svg>' }} size={z} status /></div>))}</div>),
  memberlist: (() => {
    seedPresence({ ...Object.fromEntries(DECO_LIST.slice(0, 16).flatMap(([id]) => [28, 36, 48].map((z) => ['y' + id + z, 'online|desktop']))), mMira: 'online|desktop', mOdin: 'idle|web', mBee: 'dnd|desktop', mCat: 'online|web', 'mA very long display name indeed': 'online|desktop', medamian: 'online|desktop', mecatnap: 'idle|desktop', 'mecelestial-wings': 'dnd|desktop', menone: 'online|web' })
    const mk = (n, deco, ico, col) => ({ n, deco, ico, col })
    const secs = [['Admins', '#f5c542', 'crown', [mk('Mira', 'catnap', 'crown', '#f5c542'), mk('Odin', 'none', 'shield', '#f5c542')]], ['Online', null, null, [mk('Bee', 'celestial-wings'), mk('Cat', 'none'), mk('A very long display name indeed', 'bunny-bows')]], ['Offline', null, null, [mk('Dan', 'none'), mk('Eve', 'bunny-bow')]]]
    return (
      <div style={{ display: 'flex', height: 560, width: 260, '--dot-ring': 'var(--bg-1)' }}>
        <aside className="members open" style={{ width: 260 }}>
          <div className="side-head"><strong>Members <span className="muted">7</span></strong></div>
          <div className="side-list">
            {secs.map(([t, c, ic, list]) => (
              <div key={t} className={`member-sec${t === 'Offline' ? ' off' : ''}`}>
                <div className="member-sec-head">{ic && <span className="role-ico" style={{ color: c }}><Icon name={ic} size={13} /></span>}<span className="ellipsis">{t}</span><span className="muted">{list.length}</span></div>
                {list.map((m) => (
                  <button key={m.n} className="row-btn">
                    <Avatar profile={{ id: 'm' + m.n, username: m.n.toLowerCase(), display_name: m.n, deco: m.deco }} size={28} status />
                    <span className="member-text"><span className="ellipsis">{m.n}</span><span className="muted tiny ellipsis">Playing something</span></span>
                    {m.ico && <span className="member-ico" style={{ color: m.col }}><Icon name={m.ico} size={14} /></span>}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </aside>
      </div>
    )
  })(),
  mebar: <div style={{ width: 260, background: 'var(--bg-1)', padding: 8, '--dot-ring': 'var(--bg-3)' }}>{['none', 'catnap', 'celestial-wings'].map((d) => (
    <div key={d} className="me-bar"><button className="me-btn"><Avatar profile={{ id: 'me' + d, username: 'damian', display_name: 'Damian', deco: d }} size={36} status /><span className="me-text"><strong className="ellipsis">Damian</strong><span className="muted tiny ellipsis">Online</span></span></button></div>))}</div>,
  decofit: <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 20, padding: 24, background: 'var(--bg-2)', width: 'min(900px, 100%)' }}>{DECO_LIST.map(([id]) => <div key={id} style={{ display: 'grid', placeItems: 'center', height: 100 }}><Avatar profile={{ id: 'x' + id, username: id, display_name: id, deco: id, avatar_url: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="%23c9a"/><circle cx="32" cy="26" r="12" fill="%23fff"/></svg>' }} size={64} status /></div>)}</div>,
  shortcuts: <Shortcuts onClose={() => {}} />,
  webhooks: <div style={{ width: 'min(560px, 100%)' }}><Webhooks group={{ id: 'g' }} channels={[{ id: 'c1', name: 'general' }, { id: 'c2', name: 'memes' }]} /></div>,
  badges: <div style={{ width: 'min(420px, 100%)', display: 'grid', gap: 16 }}><div className="msg-meta"><strong className="name">Amy</strong><BadgeRow profile={badgeUser} size={14} max={3} /><span className="muted tiny">08:30</span></div><CardBody profile={badgeUser} role="founder" /></div>,
  decos: <DecoScene />,
  gallery: <div>{[2, 3, 4].map((n) => <div key={n} className={`gallery g${n}`} style={{ marginBottom: 16 }}>{Array.from({ length: n }, (_, i) => <button key={i} className="gallery-item" aria-label={`Open image ${i + 1}`}><img src={galleryImg} alt="Attached" /></button>)}</div>)}</div>,
  history: <EditHistory message={{ id: 'm', content: 'final version of the message', edited_at: new Date().toISOString() }} onClose={() => {}} />,
  forward: <Forward preview="look at this very long message that should clamp after three lines of text so that the dialog stays tidy even when someone forwards an essay, which people sometimes do, and this is that essay" from="Bee" me={{ id: 'u1' }} onSend={async () => null} onClose={() => {}} />,
  disappearing: <Disappearing kind="dm" id="d" current={null} onClose={() => {}} onChanged={() => {}} />,
  mentions: <MentionsInbox list={ments} seenBefore={Date.now() - 3600000} onOpen={() => {}} onClose={() => {}} />,
  health: <div style={{ width: 'min(720px, 100%)' }}><AdminHealth /></div>,
  insights: <div style={{ width: 'min(720px, 100%)' }}><Insights group={{ id: 'g' }} /></div>,
  events: <Events group={{ id: 'g', name: 'Block Party' }} channels={[{ id: 'c1', name: 'general' }]} canManage me={{ id: 'u1' }} onClose={() => {}} />,
  welcome: <Welcome group={{ id: 'g', name: 'Block Party', welcome: 'Welcome, gamer. Pick the games you play.', rules: 'Be kind.' }} needsRules channels={[{ id: 'c', name: 'general' }]} pickRoles={pick} mine={['r2']} onDone={() => {}} onClose={() => {}} />,
  newgroup: <GroupModal onClose={() => {}} onDone={() => {}} />,
  automod: <div style={{ width: 'min(640px, 100%)' }}><Automod group={{ id: 'g' }} /></div>,
  roles: <Roles />,
  search: <Search />,
  notices: <Notices />,
  switcher: <div style={{ position: 'fixed', left: 8, bottom: 8, width: 300 }}><div style={{ position: 'relative' }}><UserMenu profile={me} reload={async () => {}} onClose={() => {}} onEdit={() => {}} onVoice={() => {}} onSignOut={() => {}} onHome={() => {}} /></div></div>,
}
const scene = new URLSearchParams(location.search).get('scene') || 'search'
createRoot(document.getElementById('r')).render(<div style={{ padding: 16 }}>{scenes[scene]}<DialogHost /></div>)
