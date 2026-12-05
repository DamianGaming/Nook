import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { confirmDialog, promptDialog, notify } from '../dialog.jsx'
import { Modal } from './Modals.jsx'
import { BADGES } from '../badges.jsx'
import Icon from './Icon.jsx'
import NoticeBanner, { NOTICE_STYLES } from './NoticeBanner.jsx'
import { Bars as ChartBars } from './Charts.jsx'
import { isMissingDb } from '../dbErrors.js'

// Staff only. The buttons here call database functions that check the staff badge again on the server,
// so hiding or showing this panel in the browser is only for convenience.
const GIVEN = ['team', 'mod', 'partner', 'champion', 'creator', 'supporter', 'bughunter', 'tester', 'translator', 'early']
const CATS = { harassment: 'Harassment', hate: 'Hate', sexual: 'Sexual content', minor: 'Child safety', threat: 'Threats', spam: 'Spam', illegal: 'Illegal', impersonation: 'Impersonation', other: 'Other' }
const ago = (iso) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}
const fail = (error) => notify(isMissingDb(error.message) ? 'Run the newest SQL files in Supabase first (update_v31.sql to update_v33.sql for the staff tools).' : error.message, 'error')

function exportCsv(rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const head = ['when', 'category', 'reporter', 'reported', 'reason', 'message', 'resolved', 'note']
  const body = rows.map((r) => [r.created_at, r.category, r.reporter_name, r.reported_name, r.reason, r.snapshot, r.resolved, r.note].map(cell).join(','))
  const url = URL.createObjectURL(new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url; a.download = `nook-reports-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

function Bars({ data, labels, title, unit }) {
  const max = Math.max(1, ...data)
  return (
    <div className="adm-chart" role="img" aria-label={`${title}: ${data.join(', ')}`}>
      <div className="adm-chart-head"><strong>{title}</strong><span className="muted tiny">{data.reduce((a, b) => a + b, 0)} {unit}</span></div>
      <div className="adm-bars">{data.map((n, i) => <i key={i} style={{ height: `${Math.max(6, (n / max) * 100)}%` }} title={`${n} ${unit}`}><b>{n}</b><em>{labels?.[i]}</em></i>)}</div>
    </div>
  )
}

function Overview({ go }) {
  const [s, setS] = useState(null)
  const [cfg, setCfg] = useState(null)
  useEffect(() => {
    supabase.rpc('admin_stats2').then(({ data, error }) => (error ? fail(error) : setS(data)))
    supabase.from('site_settings').select('key, value').then(({ data }) => setCfg(Object.fromEntries((data || []).map((r) => [r.key, r.value]))))
  }, [])
  const n = (k) => (s ? Number(s[k]).toLocaleString() : '–')
  const cards = [
    ['users', 'People', n('users'), `${n('new_7d')} new this week`, 'users'],
    ['active', 'Active today', n('active_24h'), 'people who posted', 'message'],
    ['msgs', 'Messages today', n('messages_24h'), `${n('messages_total')} in total`, 'send'],
    ['groups', 'Groups', n('groups'), 'chats with channels', 'grid'],
    ['bots', 'Bots', n('bots'), `${n('bots_online')} online now`, 'sparkle'],
    ['reports', 'Open reports', n('open_reports'), `${n('reports_7d')} this week`, 'flag'],
  ]
  return (
    <>
      {(cfg?.read_only === true || cfg?.signups_open === false) && (
        <div className="adm-alert" role="status">
          <Icon name="alert" size={16} />
          <span>{cfg.read_only === true && 'Read-only mode is on. '}{cfg.signups_open === false && 'Sign-ups are paused. '}</span>
          <button className="ghost small" onClick={() => go('settings')}>Change</button>
        </div>
      )}
      <div className="adm-stats">
        {cards.map(([k, label, big, sub, icon]) => (
          <div className={`adm-stat ${k === 'reports' && s && Number(s.open_reports) > 0 ? 'hot' : ''}`} key={k}>
            <span className="adm-stat-ico"><Icon name={icon} size={16} /></span>
            <strong>{big}</strong><span className="adm-stat-label">{label}</span><small>{sub}</small>
          </div>
        ))}
      </div>
      {s && (
        <div className="adm-charts">
          <Bars data={s.signups_7d} labels={s.days} title="New people" unit="joined" />
          <Bars data={s.messages_7d} labels={s.days} title="Messages" unit="sent" />
        </div>
      )}
      {s && Number(s.banned) > 0 && <p className="muted tiny">{s.banned} {Number(s.banned) === 1 ? 'account is' : 'accounts are'} suspended.</p>}
    </>
  )
}

function GroupMembers({ gid, onChanged }) {
  const [rows, setRows] = useState(null)
  const load = useCallback(() => supabase.rpc('admin_group_members', { gid }).then(({ data, error }) => (error ? (fail(error), setRows([])) : setRows(data || []))), [gid])
  useEffect(() => { load() }, [load])
  async function remove(m) {
    const why = await promptDialog({ title: `Remove @${m.username}?`, body: 'They are taken out of this group. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Remove' })
    if (!why) return
    const { error } = await supabase.rpc('admin_remove_member', { gid, uid: m.user_id, why })
    error ? fail(error) : (notify('Removed.'), load(), onChanged?.())
  }
  if (!rows) return <div className="adm-detail muted tiny">Loading…</div>
  return (
    <ul className="adm-members">
      {rows.map((m) => (
        <li key={m.user_id}>
          <span className="ellipsis"><strong>{m.display_name || m.username}</strong> <span className="muted tiny">@{m.username}</span></span>
          {m.is_bot && <span className="bot-pill"><Icon name="bot" size={11} /> BOT</span>}
          {m.role === 'founder' ? <span className="adm-cat">Founder</span> : <button className="icon-btn danger" title="Remove from group" aria-label={`Remove ${m.username}`} onClick={() => remove(m)}><Icon name="x" size={14} /></button>}
        </li>
      ))}
    </ul>
  )
}

function Notes({ kind, id }) {
  const [rows, setRows] = useState(null)
  const [text, setText] = useState('')
  const load = useCallback(() => supabase.rpc('admin_notes_list', { k: kind, tid: id }).then(({ data, error }) => (error ? (fail(error), setRows([])) : setRows(data || []))), [kind, id])
  useEffect(() => { load() }, [load])
  async function add(e) {
    e.preventDefault()
    if (!text.trim()) return
    const { error } = await supabase.rpc('admin_note_add', { k: kind, tid: id, txt: text })
    error ? fail(error) : (setText(''), load())
  }
  async function del(n) {
    const { error } = await supabase.rpc('admin_note_delete', { nid: n.id })
    error ? fail(error) : load()
  }
  return (
    <div className="adm-notes">
      <span className="adm-sub">Staff notes <span className="muted tiny">only staff can see these</span></span>
      {rows?.map((n) => (
        <div key={n.id} className="adm-note"><div><p>{n.note}</p><span className="muted tiny">{n.by_name} · {ago(n.created_at)}</span></div>{n.mine && <button type="button" className="icon-btn" title="Delete note" aria-label="Delete note" onClick={() => del(n)}><Icon name="x" size={13} /></button>}</div>
      ))}
      <form onSubmit={add} className="adm-note-form">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Add a note for other staff" aria-label="Add a staff note" />
        <button className="ghost small" disabled={!text.trim()}>Add</button>
      </form>
    </div>
  )
}

function GroupHistory({ gid }) {
  const [rows, setRows] = useState(null)
  useEffect(() => { supabase.rpc('admin_group_audit', { gid, lim: 100 }).then(({ data, error }) => (error ? (fail(error), setRows([])) : setRows(data || []))) }, [gid])
  if (!rows) return <div className="muted tiny">Loading…</div>
  if (!rows.length) return <div className="muted small adm-empty">No moderation history in this group yet.</div>
  return <ul className="adm-members">{rows.map((r, i) => <li key={i}><span className="ellipsis">{r.actor_name || 'Someone'} · {r.action}{r.target_name ? ` · ${r.target_name}` : ''}{r.detail ? ` · ${r.detail}` : ''} <span className="muted tiny">{ago(r.created_at)}</span></span></li>)}</ul>
}

export function GroupManage({ g, onChanged }) {
  const [d, setD] = useState(null)
  const [chans, setChans] = useState(null)
  const [show, setShow] = useState('overview')
  const load = useCallback(() => {
    supabase.rpc('admin_group_detail', { gid: g.id }).then(({ data, error }) => (error ? fail(error) : setD(data)))
    supabase.rpc('admin_group_channels', { gid: g.id }).then(({ data }) => setChans(data || []))
  }, [g.id])
  useEffect(() => { load() }, [load])
  async function run(fn, ok) { const { error } = await fn(); if (error) return fail(error); notify(ok); load(); onChanged?.() }
  async function rename() {
    const name = await promptDialog({ title: 'Rename group', body: 'Use this when a name breaks the rules.', value: d.name, maxLength: 40, confirmLabel: 'Rename' })
    if (!name) return
    const why = await promptDialog({ title: 'Reason for the log', value: '', maxLength: 300, confirmLabel: 'Save' })
    if (!why) return
    run(() => supabase.rpc('admin_rename_group', { gid: g.id, new_name: name, why }), 'Renamed.')
  }
  async function branding() {
    const why = await promptDialog({ title: 'Reset picture, banner and texts?', body: 'Removes the group picture, banner, description, rules and welcome message. Members and messages stay.', value: '', maxLength: 300, confirmLabel: 'Reset' })
    if (!why) return
    run(() => supabase.rpc('admin_reset_group_branding', { gid: g.id, why }), 'Branding cleared.')
  }
  async function invites() {
    const why = await promptDialog({ title: 'Reset the invite link?', body: 'The old link stops working straight away.', value: '', maxLength: 300, confirmLabel: 'Reset link' })
    if (!why) return
    run(() => supabase.rpc('admin_reset_invites', { gid: g.id, why }), 'Invite link reset.')
  }
  async function transfer() {
    const who = await promptDialog({ title: 'Transfer ownership', body: 'Paste the user ID of the new owner (copy it from the People tab). They must already be in the group.', value: '', maxLength: 60, confirmLabel: 'Continue' })
    if (!who) return
    const why = await promptDialog({ title: 'Reason for the log', value: '', maxLength: 300, confirmLabel: 'Transfer' })
    if (!why) return
    run(() => supabase.rpc('admin_transfer_group', { gid: g.id, new_owner: who.trim(), why }), 'Ownership transferred.')
  }
  async function delChannel(c) {
    const why = await promptDialog({ title: `Delete #${c.name}?`, body: 'Its messages are removed for good. A group always keeps at least one channel.', value: '', maxLength: 300, confirmLabel: 'Delete channel' })
    if (!why) return
    run(() => supabase.rpc('admin_delete_channel', { cid: c.id, why }), 'Channel deleted.')
  }
  if (!d) return <div className="adm-detail muted tiny">Loading…</div>
  const items = [['Members', d.members], ['Channels', d.channels], ['Messages', d.messages], ['Roles', d.roles], ['Webhooks', d.webhooks], ['Bots', d.bots]]
  return (
    <div className="adm-detail">
      {items.map(([l, v]) => <div key={l}><strong>{Number(v).toLocaleString()}</strong><span>{l}</span></div>)}
      <p className="muted tiny">Owner {d.owner ? `@${d.owner.username}` : 'unknown'} · created {new Date(d.created_at).toLocaleDateString()}{d.description ? ` · ${d.description.slice(0, 120)}` : ''}</p>
      <div className="adm-actions">
        <button type="button" className="ghost small" onClick={rename}>Rename</button>
        <button type="button" className="ghost small" onClick={invites}>Reset invite link</button>
        <button type="button" className="ghost small" onClick={transfer}>Transfer ownership</button>
        <button type="button" className="ghost small danger" onClick={branding}>Clear picture and texts</button>
      </div>
      <div className="adm-subtabs">
        {[['overview', 'Channels'], ['members', 'Members'], ['history', 'History'], ['notes', 'Notes']].map(([k, l]) => <button key={k} type="button" aria-pressed={show === k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{l}</button>)}
      </div>
      {show === 'overview' && (
        <ul className="adm-members">
          {chans?.map((c) => <li key={c.id}><span className="ellipsis">#{c.name} <span className="muted tiny">{c.kind}</span></span><button className="icon-btn danger" title="Delete channel" aria-label={`Delete ${c.name}`} onClick={() => delChannel(c)}><Icon name="trash" size={14} /></button></li>)}
        </ul>
      )}
      {show === 'history' && <GroupHistory gid={g.id} />}
      {show === 'members' && <GroupMembers gid={g.id} onChanged={() => { load(); onChanged?.() }} />}
      {show === 'notes' && <Notes kind="group" id={g.id} />}
    </div>
  )
}

function Groups() {
  const [open, setOpen] = useState(null)
  const [q, setQ] = useState('')
  const [rows, setRows] = useState(null)
  const load = useCallback(async (text) => {
    const { data, error } = await supabase.rpc('admin_find_groups', { q: text.trim() })
    error ? (fail(error), setRows([])) : setRows(data || [])
  }, [])
  useEffect(() => { const t = setTimeout(() => load(q), 250); return () => clearTimeout(t) }, [q, load])
  async function del(g) {
    const why = await promptDialog({ title: `Delete "${g.name}"?`, body: 'All its channels and messages are removed for good. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Delete group' })
    if (!why) return
    const { error } = await supabase.rpc('admin_delete_group', { gid: g.id, why })
    error ? fail(error) : (notify('Group deleted.'), load(q))
  }
  async function freeze(g, on) {
    let why = null
    if (on) { why = await promptDialog({ title: `Freeze "${g.name}"?`, body: 'Nobody but staff can post until you unfreeze it. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Freeze' }); if (!why) return }
    const { error } = await supabase.rpc('admin_set_group_frozen', { gid: g.id, on_: on, why })
    error ? fail(error) : (notify(on ? 'Group frozen.' : 'Group unfrozen.'), load(q))
  }
  return (
    <>
      <div className="adm-bar"><div className="adm-search"><Icon name="search" size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search groups by name or ID" aria-label="Search groups" /></div></div>
      {rows?.length === 0 && <div className="muted small adm-empty">No groups found.</div>}
      {rows?.map((g) => (
        <article className="adm-card split" key={g.id}>
          <div className="adm-main">
            <header><strong>{g.name}</strong><span className="adm-cat">{g.members} {g.members === 1 ? 'member' : 'members'}</span><span className="muted tiny">{g.channels} channels{Number(g.bots) > 0 ? `, ${g.bots} ${Number(g.bots) === 1 ? 'bot' : 'bots'}` : ''}</span>{g.frozen_at && <span className="adm-warn">Frozen</span>}</header>
            <p className="muted tiny">@{g.founder || 'unknown'} · {new Date(g.created_at).toLocaleDateString()} · <button className="inline-link" onClick={() => navigator.clipboard?.writeText(g.id).then(() => notify('Group ID copied.'))}>copy ID</button></p>
          </div>
          <footer>
            <button className="ghost small" onClick={() => setOpen(open === g.id ? null : g.id)} aria-expanded={open === g.id}><Icon name="settings" size={13} /> Manage</button>
            {g.frozen_at ? <button className="ghost small" onClick={() => freeze(g, false)}>Unfreeze</button> : <button className="ghost small" onClick={() => freeze(g, true)}><Icon name="lock" size={13} /> Freeze</button>}
            <button className="icon-btn danger" title="Delete group" aria-label="Delete group" onClick={() => del(g)}><Icon name="trash" size={14} /></button>
          </footer>
          {open === g.id && <GroupManage g={g} onChanged={() => load(q)} />}
        </article>
      ))}
    </>
  )
}

function Toggle({ on, onChange, title, body, danger }) {
  return (
    <div className="adm-row">
      <div><strong>{title}</strong><p className="muted small">{body}</p></div>
      <button type="button" role="switch" aria-checked={on} aria-label={title} className={'adm-switch' + (on ? ' on' : '') + (danger && on ? ' danger' : '')} onClick={() => onChange(!on)}><i /></button>
    </div>
  )
}

export function Settings() {
  const [cfg, setCfg] = useState(null)
  const [live, setLive] = useState(null) // what is published right now
  const [text, setText] = useState('')
  const [level, setLevel] = useState('info')
  const [alsoDm, setAlsoDm] = useState(false)
  const [hours, setHours] = useState(null) // null = until removed
  const [busy, setBusy] = useState(false)
  const [upTitle, setUpTitle] = useState('')
  const [upBody, setUpBody] = useState('')
  const load = () => supabase.from('site_settings').select('key, value').then(({ data, error }) => (error ? fail(error) : setCfg(Object.fromEntries((data || []).map((r) => [r.key, r.value])))))
  useEffect(() => {
    load()
    supabase.from('site_notice').select('*').eq('id', 1).maybeSingle().then(({ data }) => {
      if (!data) return
      const ended = data.expires_at && new Date(data.expires_at) < new Date()
      setLive(data.body && !ended ? data : null); setText(data.body || ''); setLevel(data.level || 'info')
    })
  }, [])
  async function set(k, v, ask) {
    if (ask && !(await confirmDialog({ title: ask.title, body: ask.body, confirmLabel: ask.ok, danger: true }))) return
    const { error } = await supabase.rpc('admin_set_setting', { k, v })
    error ? fail(error) : (notify('Saved.'), setCfg((c) => ({ ...c, [k]: v })))
  }
  async function publish() {
    const body = text.trim()
    if (!body) return
    if (alsoDm && !(await confirmDialog({ title: 'Send this to everyone as a message?', body: 'Every person on Nook gets a direct message from the official Nook account with this text. It cannot be taken back.', confirmLabel: 'Publish and send', danger: true }))) return
    setBusy(true)
    let res = await supabase.rpc('admin_set_notice', { text_in: body, lvl: level, hours })
    if (res.error && /Could not find|schema cache/i.test(res.error.message) && hours == null) res = await supabase.rpc('admin_set_notice', { text_in: body, lvl: level }) // before update_v85.sql
    const { error } = res
    if (error) {
      setBusy(false)
      return /Could not find|schema cache/i.test(error.message) ? fail({ message: 'Run update_v85.sql in Supabase to use an end time.' }) : fail(error)
    }
    let sent = null
    if (alsoDm) {
      const r = await supabase.rpc('admin_nook_broadcast', { body })
      if (r.error) fail(r.error); else sent = r.data
    }
    setBusy(false)
    setLive({ body, level, updated_at: new Date().toISOString(), expires_at: hours ? new Date(Date.now() + hours * 3600000).toISOString() : null })
    setAlsoDm(false)
    window.dispatchEvent(new Event('nook:notice'))
    notify(sent != null ? `Published and sent to ${Number(sent).toLocaleString()} people.` : 'Announcement published.')
  }
  async function remove() {
    if (!(await confirmDialog({ title: 'Remove the announcement?', body: 'The banner disappears for everyone. Messages already sent from Nook stay where they are.', confirmLabel: 'Remove' }))) return
    const { error } = await supabase.rpc('admin_set_notice', { text_in: '', lvl: level })
    error ? fail(error) : (notify('Announcement removed.'), setLive(null), setText(''), window.dispatchEvent(new Event('nook:notice')))
  }
  async function publishUpdate() {
    if (!(await confirmDialog({ title: 'Publish this update note?', body: 'Everyone gets it as a message from Nook the next time they open the app. It cannot be taken back.', confirmLabel: 'Publish' }))) return
    const { error } = await supabase.rpc('admin_publish_update', { note_title: upTitle.trim(), note_body: upBody.trim() })
    if (error) return fail(error)
    notify('Update note published.')
    setUpTitle(''); setUpBody('')
  }
  if (!cfg) return <div className="muted small adm-empty">Loading…</div>
  const changed = !live || live.body !== text.trim() || live.level !== level || (live.expires_at ? hours == null : hours != null)
  return (
    <div className="adm-settings">
      <section className="adm-card">
        <h3>Access</h3>
        <p className="muted small">Quick switches for when something goes wrong. They take effect straight away and are written to the log.</p>
        <Toggle title="Allow new sign-ups" body="Turn off to pause new accounts, for example during a raid. People who already have an account are not affected." on={cfg.signups_open !== false}
          onChange={(v) => set('signups_open', v, v ? null : { title: 'Pause sign-ups?', body: 'Nobody new can create an account until you turn this back on.', ok: 'Pause sign-ups' })} />
        <Toggle title="Read-only mode" body="Only staff can post. Use it during maintenance. Everyone can still read and call." on={cfg.read_only === true} danger
          onChange={(v) => set('read_only', v, v ? { title: 'Turn on read-only mode?', body: 'Nobody except staff can send messages until you turn it off.', ok: 'Turn on' } : null)} />
        <Toggle title="Allow new groups" body="Turn off to stop people making new groups, for example while cleaning up spam groups. Existing groups keep working." on={cfg.groups_open !== false}
          onChange={(v) => set('groups_open', v, v ? null : { title: 'Pause new groups?', body: 'Nobody except staff can create a group until you turn this back on.', ok: 'Pause' })} />
        <Toggle title="Allow new bots" body="Turn off to stop new bot accounts being made. Bots that already exist keep running." on={cfg.bots_open !== false}
          onChange={(v) => set('bots_open', v, v ? null : { title: 'Pause new bots?', body: 'Nobody except staff can create a bot until you turn this back on.', ok: 'Pause' })} />
      </section>
      <section className="adm-card">
        <h3>Announcement <span className={'adm-state' + (live ? ' on' : '')}>{live ? (live.expires_at ? `Live until ${new Date(live.expires_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'Live') : 'Not showing'}</span></h3>
        <p className="muted small">A banner at the top of Nook for everyone. People can dismiss it, and it comes back only when you publish a new one.</p>
        <div className="adm-chips" role="radiogroup" aria-label="Announcement style">
          {NOTICE_STYLES.map((o) => <button key={o.id} type="button" role="radio" aria-checked={level === o.id} data-tip={o.hint} className={`choice small ${level === o.id ? 'on' : ''}`} onClick={() => setLevel(o.id)}><Icon name={o.icon} size={13} /> {o.label}</button>)}
        </div>
        <div className="adm-sub">Show it for</div>
        <div className="adm-chips" role="radiogroup" aria-label="How long the announcement shows">
          {[[null, 'Until I remove it'], [1, '1 hour'], [6, '6 hours'], [24, '1 day'], [168, '1 week']].map(([h, l]) => <button key={l} type="button" role="radio" aria-checked={hours === h} className={`choice small ${hours === h ? 'on' : ''}`} onClick={() => setHours(h)}>{l}</button>)}
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={3} placeholder="Planned maintenance tonight at 10pm. Nook will be read-only for about 20 minutes." aria-label="Announcement text" />
        <div className="adm-count muted tiny">{text.length}/300</div>
        {text.trim() && <div className="adm-preview"><span className="adm-sub">How it looks</span><NoticeBanner level={level} body={text.trim()} /></div>}
        <label className="adm-check" data-tip="Also sends the same text to every person as a direct message from the official Nook account. Use it for big news only.">
          <input type="checkbox" checked={alsoDm} onChange={(e) => setAlsoDm(e.target.checked)} />
          <span>Also send it as a message from Nook to everyone</span>
        </label>
        <footer>
          <button className="primary small" onClick={publish} disabled={!text.trim() || !changed && !alsoDm || busy}>{live ? 'Update announcement' : 'Publish'}</button>
          <button className="ghost small" onClick={remove} disabled={!live}>Remove</button>
        </footer>
      </section>
      <section className="adm-card">
        <h3>Update note</h3>
        <p className="muted small">Tell people what is new. It is sent once to each person as a message from Nook the next time they open the app, so it never interrupts anyone.</p>
        <input value={upTitle} onChange={(e) => setUpTitle(e.target.value)} maxLength={80} placeholder="Title, like Edit things where they live" aria-label="Update title" />
        <textarea value={upBody} onChange={(e) => setUpBody(e.target.value)} maxLength={1500} rows={4} placeholder={'- One thing per line\n- Keep it short and friendly'} aria-label="Update note" />
        <footer><button className="primary small" onClick={publishUpdate} disabled={!upTitle.trim() || !upBody.trim()}>Publish update note</button></footer>
      </section>
      <section className="adm-card">
        <h3>Good to know</h3>
        <ul className="adm-notes muted small">
          <li>The Staff badge can only be given from the SQL editor.</li>
          <li>Staff tools need a two-factor sign-in.</li>
          <li>You can message one person as Nook from People, and every change here is in the Log.</li>
        </ul>
      </section>
    </div>
  )
}

function Reports({ onBadge }) {
  const [open, setOpen] = useState(true)
  const [rows, setRows] = useState(null)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_reports', { only_open: open, lim: 100 })
    if (error) { fail(error); return setRows([]) }
    setRows(data || [])
  }, [open])
  useEffect(() => { setRows(null); load() }, [load])

  async function resolve(r, done) {
    let note = null
    if (done) { note = await promptDialog({ title: 'Resolve this report', body: 'Optional note for the log (what you did).', value: '', maxLength: 300, confirmLabel: 'Resolve' }); if (note === null) return }
    const { error } = await supabase.rpc('admin_resolve_report', { rid: r.id, done, note_text: note || null })
    error ? fail(error) : (notify(done ? 'Resolved.' : 'Reopened.'), load(), onBadge())
  }
  async function del(r) {
    if (!(await confirmDialog({ title: 'Delete this message?', body: 'It is removed for everyone and cannot come back.', confirmLabel: 'Delete', danger: true }))) return
    const { error } = await supabase.rpc('admin_delete_message', { mid: r.message_id, why: `report ${r.id}` })
    error ? fail(error) : (notify('Message deleted.'), load())
  }
  async function suspend(r) {
    const why = await promptDialog({ title: `Suspend ${r.reported_name || 'this person'}?`, body: 'They can still sign in but cannot send messages. Add a reason.', value: '', maxLength: 300, confirmLabel: 'Suspend' })
    if (!why) return
    const { error } = await supabase.rpc('admin_set_ban', { uid: r.reported_id, ban: true, why })
    error ? fail(error) : (notify('Suspended.'), load())
  }

  return (
    <>
      <div className="adm-bar">
        <div className="seg" role="tablist"><button className={open ? 'on' : ''} onClick={() => setOpen(true)}>Open</button><button className={!open ? 'on' : ''} onClick={() => setOpen(false)}>All</button></div>
        <span className="row tight">
          <button className="ghost small" disabled={!rows?.length} onClick={() => exportCsv(rows)}><Icon name="download" size={13} /> Export</button>
          <button className="icon-btn" title="Refresh" aria-label="Refresh" onClick={load}><Icon name="refresh" size={15} /></button>
        </span>
      </div>
      {rows === null && <div className="muted small adm-empty">Loading…</div>}
      {rows?.length === 0 && <div className="muted small adm-empty">{open ? 'No open reports. Nice and quiet.' : 'No reports yet.'}</div>}
      {rows?.map((r) => (
        <article className={`adm-card ${r.resolved ? 'done' : ''}`} key={r.id}>
          <header>
            <span className="adm-cat">{CATS[r.category] || 'Report'}</span>
            <span className="adm-who"><strong>{r.reporter_name || 'Someone'}</strong> <span className="muted">reported</span> <strong>{r.reported_name || 'a person'}</strong></span>
            <span className="muted tiny adm-time">{ago(r.created_at)}</span>
            {r.resolved && <span className="adm-ok"><Icon name="check" size={12} /> Resolved</span>}
            {r.reported_banned && <span className="adm-warn">Suspended</span>}
          </header>
          {r.snapshot && <blockquote>{r.snapshot}</blockquote>}
          {r.reason && r.reason !== r.snapshot && <p className="muted small">“{r.reason}”</p>}
          {r.note && <p className="muted tiny">Note: {r.note}</p>}
          <footer>
            {!r.resolved ? <button className="primary small" onClick={() => resolve(r, true)}><Icon name="check" size={13} /> Resolve</button> : <button className="ghost small" onClick={() => resolve(r, false)}>Reopen</button>}
            {r.message_id && <button className="ghost small danger" onClick={() => del(r)} title="Delete the reported message"><Icon name="trash" size={13} /> Delete</button>}
            {r.reported_id && !r.reported_banned && <button className="ghost small danger" onClick={() => suspend(r)}><Icon name="ban" size={13} /> Suspend</button>}
          </footer>
        </article>
      ))}
    </>
  )
}

function BadgeEditor({ u, onDone }) {
  const [sel, setSel] = useState((u.badges || []).filter((b) => GIVEN.includes(b)))
  const toggle = (b) => setSel((x) => (x.includes(b) ? x.filter((y) => y !== b) : [...x, b]))
  async function save() {
    const { error } = await supabase.rpc('admin_set_badges', { uid: u.id, new_badges: sel })
    error ? fail(error) : (notify('Badges saved.'), onDone())
  }
  return (
    <div className="adm-badges">
      <div className="adm-chips">{GIVEN.map((b) => <button type="button" key={b} className={`choice small ${sel.includes(b) ? 'on' : ''}`} onClick={() => toggle(b)} aria-pressed={sel.includes(b)}>{BADGES[b].label}</button>)}</div>
      <div className="row"><button className="primary small" onClick={save}>Save badges</button></div>
    </div>
  )
}

function Detail({ u, owner, onDone }) {
  const id = u.id
  const [d, setD] = useState(null)
  const [groups, setGroups] = useState(null)
  const [posts, setPosts] = useState(null)
  const [rep, setRep] = useState(null)
  useEffect(() => { supabase.rpc('admin_user_detail', { uid: id }).then(({ data, error }) => (error ? fail(error) : setD(data))) }, [id])
  useEffect(() => { supabase.rpc('admin_user_groups', { uid: id }).then(({ data }) => setGroups(data || [])) }, [id])
  const loadPosts = useCallback(() => { supabase.rpc('admin_user_messages', { uid: id, lim: 15 }).then(({ data, error }) => setPosts(error ? [] : data || [])) }, [id])
  useEffect(() => { loadPosts(); supabase.rpc('admin_user_reports', { uid: id }).then(({ data }) => setRep(data || null)) }, [id, loadPosts])
  async function delPost(m) {
    if (!(await confirmDialog({ title: 'Delete this message?', body: 'It is removed for everyone. This is saved in the log.', confirmLabel: 'Delete', danger: true }))) return
    const { error } = await supabase.rpc('admin_delete_message', { mid: m.id, why: 'staff review' })
    error ? fail(error) : (notify('Message deleted.'), loadPosts())
  }
  async function purgeIn(g) {
    const why = await promptDialog({ title: `Delete @${u.username}'s messages in ${g.name}?`, body: 'Removes up to their last 500 messages in this group. This cannot be undone. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Delete messages' })
    if (!why) return
    const { data, error } = await supabase.rpc('admin_purge_user_in_group', { uid: id, gid: g.group_id, why })
    error ? fail(error) : (notify(`Deleted ${data} message${Number(data) === 1 ? '' : 's'}.`), loadPosts())
  }
  const locked = u.badges?.includes('staff') && !owner // staff accounts can only be changed by the owner
  async function run(fn, ok) { const { data, error } = await fn(); if (error) return fail(error); notify(typeof ok === 'function' ? ok(data) : ok); onDone?.() }
  async function signOut() {
    if (!(await confirmDialog({ title: `Sign @${u.username} out everywhere?`, body: 'Every device they are signed in on is signed out. They can sign in again.', confirmLabel: 'Sign out everywhere' }))) return
    run(() => supabase.rpc('admin_sign_out_user', { uid: id }), (n) => `Signed out of ${n} ${Number(n) === 1 ? 'device' : 'devices'}.`)
  }
  async function purge(hours) {
    const why = await promptDialog({ title: `Delete @${u.username}'s messages from the last ${hours >= 24 ? `${hours / 24} day${hours > 24 ? 's' : ''}` : `${hours} hour`}?`, body: 'This cannot be undone. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Delete messages' })
    if (!why) return
    run(() => supabase.rpc('admin_purge_user_messages', { uid: id, hours, why }), (n) => `Deleted ${n} message${Number(n) === 1 ? '' : 's'}.`)
  }
  async function clearProfile() {
    const why = await promptDialog({ title: `Reset @${u.username}'s profile?`, body: 'Removes their picture, banner and bio and resets their display name. They can set new ones.', value: '', maxLength: 300, confirmLabel: 'Reset profile' })
    if (!why) return
    run(() => supabase.rpc('admin_clear_profile', { uid: id, why }), 'Profile reset.')
  }
  async function resetName() {
    const why = await promptDialog({ title: `Reset @${u.username}'s username?`, body: 'Gives them a neutral username and display name. They can pick a new one.', value: '', maxLength: 300, confirmLabel: 'Reset username' })
    if (!why) return
    run(() => supabase.rpc('admin_reset_username', { uid: id, why }), (n) => `Username is now @${n}.`)
  }
  async function nookMessage() {
    const body = await promptDialog({ title: `Message @${u.username} as Nook`, body: 'They get a direct message from the official Nook account and cannot reply. Keep it short and kind. It is saved in the log.', value: '', multiline: true, maxLength: 1000, required: true, placeholder: 'Please keep the chat friendly. Thanks!', confirmLabel: 'Send' })
    if (!body) return
    run(() => supabase.rpc('admin_nook_message', { uid: id, body }), 'Sent as Nook.')
  }
  if (!d) return <div className="adm-detail muted tiny">Loading…</div>
  const items = [['Groups', d.groups], ['Messages', d.messages], ['This week', d.messages_7d], ['Bots owned', d.bots], ['Reports against', d.reports_against], ['Reports made', d.reports_made]]
  return (
    <div className="adm-detail">
      {items.map(([l, v]) => <div key={l}><strong>{Number(v).toLocaleString()}</strong><span>{l}</span></div>)}
      <p className="muted tiny">{d.last_message ? `Last message ${ago(d.last_message)}` : 'Has not posted yet'}</p>
      {groups?.length > 0 && <div className="adm-groups"><span className="adm-sub">In these groups</span>{groups.map((g) => <span key={g.group_id} className="adm-cat">{g.name}{g.role === 'founder' ? ' (owner)' : ''}</span>)}</div>}
      {!u.is_bot && (
        <div className="adm-actions">
          {locked ? <span className="muted tiny">Only the owner can change a staff account.</span> : (
            <>
              <button type="button" className="ghost small" data-tip="Sends them a direct message from the official Nook account. Good for a warning or a heads up." onClick={nookMessage}><Icon name="message" size={13} /> Message as Nook</button>
              <button type="button" className="ghost small" data-tip="Signs them out of every device. They can sign straight back in." onClick={signOut}><Icon name="logout" size={13} /> Sign out everywhere</button>
              <select className="adm-select" aria-label="Delete recent messages" value="" onChange={(e) => e.target.value && purge(Number(e.target.value))}>
                <option value="">Delete recent messages…</option><option value="1">Last hour</option><option value="24">Last 24 hours</option><option value="168">Last 7 days</option><option value="720">Last 30 days</option>
              </select>
              <button type="button" className="ghost small danger" onClick={clearProfile}><Icon name="trash" size={13} /> Reset profile</button>
              <button type="button" className="ghost small danger" onClick={resetName}>Reset username</button>
            </>
          )}
        </div>
      )}
      {rep && <p className="muted tiny">{rep.open_against} open of {rep.against} {rep.against === 1 ? 'report' : 'reports'} against them, {rep.by} made by them, {rep.groups_owned} {rep.groups_owned === 1 ? 'group' : 'groups'} owned.</p>}
      {!u.is_bot && !locked && groups?.length > 0 && (
        <select className="adm-select" aria-label="Delete their messages in a group" value="" onChange={(e) => { const g = groups.find((x) => x.group_id === e.target.value); if (g) purgeIn(g) }}>
          <option value="">Delete their messages in a group…</option>{groups.map((g) => <option key={g.group_id} value={g.group_id}>{g.name}</option>)}
        </select>
      )}
      {posts?.length > 0 && (
        <div className="adm-posts"><span className="adm-sub">Recent posts in groups</span>
          <ul className="adm-members">{posts.map((m) => (
            <li key={m.id}><span className="ellipsis" title={m.content}>{m.content || 'Attachment'} <span className="muted tiny">{m.group_name} #{m.channel_name} · {ago(m.created_at)}</span></span>
              {!locked && <button className="icon-btn danger" title="Delete message" aria-label="Delete message" onClick={() => delPost(m)}><Icon name="trash" size={14} /></button>}</li>
          ))}</ul>
        </div>
      )}
      <Notes kind="user" id={id} />
    </div>
  )
}

function MessageSearch() {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState(false)
  async function go(e) {
    e?.preventDefault()
    if (q.trim().length < 3) return notify('Type at least 3 characters.')
    setBusy(true)
    const { data, error } = await supabase.rpc('admin_search_messages', { q })
    setBusy(false)
    error ? fail(error) : setRows(data || [])
  }
  async function del(m) {
    if (!(await confirmDialog({ title: 'Delete this message?', body: 'It is removed for everyone. This is saved in the log.', confirmLabel: 'Delete', danger: true }))) return
    const { error } = await supabase.rpc('admin_delete_message', { mid: m.id, why: 'staff search' })
    error ? fail(error) : (notify('Message deleted.'), setRows((r) => r.filter((x) => x.id !== m.id)))
  }
  return (
    <>
      <form className="adm-bar" onSubmit={go}>
        <div className="adm-search"><Icon name="search" size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search group messages (3+ characters)" aria-label="Search messages" /></div>
        <button className="primary small" disabled={busy}>Search</button>
      </form>
      <p className="muted tiny">Searches group channels only. Direct messages are private. Every search is saved in the activity log.</p>
      {rows?.length === 0 && <div className="muted small adm-empty">No messages match.</div>}
      {rows?.map((m) => (
        <article className="adm-card" key={m.id}>
          <header><strong>{m.author_name}</strong><span className="muted small">{m.group_name} #{m.channel_name}</span><span className="muted tiny">{ago(m.created_at)}</span></header>
          <p className="adm-quote">{m.content}</p>
          <footer><button className="ghost small danger" onClick={() => del(m)}><Icon name="trash" size={13} /> Delete</button></footer>
        </article>
      ))}
    </>
  )
}

function Restricted() {
  const [rows, setRows] = useState(null)
  const load = useCallback(() => { supabase.rpc('admin_restricted_users').then(({ data, error }) => (error ? (fail(error), setRows([])) : setRows(data || []))) }, [])
  useEffect(() => { load() }, [load])
  async function lift(u) {
    const banned = !!u.banned_at
    if (!(await confirmDialog({ title: `${banned ? 'Lift the suspension for' : 'End the time-out for'} @${u.username}?`, confirmLabel: 'Lift' }))) return
    const { error } = banned ? await supabase.rpc('admin_set_ban', { uid: u.id, ban: false, why: null }) : await supabase.rpc('admin_set_mute', { uid: u.id, minutes: 0, why: null })
    error ? fail(error) : (notify('Restriction lifted.'), load())
  }
  if (!rows) return <div className="muted tiny">Loading…</div>
  if (!rows.length) return <div className="muted small adm-empty">Nobody is suspended or timed out.</div>
  return rows.map((u) => (
    <article className="adm-card split" key={u.id}>
      <div className="adm-main"><header><strong>{u.display_name || u.username}</strong><span className="muted small">@{u.username}</span>{u.banned_at ? <span className="adm-warn">Suspended</span> : <span className="adm-warn">Timed out until {new Date(u.muted_until).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>}</header>
        {u.ban_reason && <p className="muted tiny">{u.ban_reason}</p>}</div>
      <footer><button className="ghost small" onClick={() => lift(u)}>Lift</button></footer>
    </article>
  ))
}

function Users({ owner }) {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState(null)
  const [edit, setEdit] = useState(null)
  const [open, setOpen] = useState(null)
  const search = useCallback(async (text) => {
    if (text.trim().length < 2) {
      const { data, error } = await supabase.rpc('admin_recent_signups', { n: 20 })
      return error ? fail(error) : setRows(data || [])
    }
    const { data, error } = await supabase.rpc('admin_find_users', { q: text.trim() })
    error ? fail(error) : setRows(data || [])
  }, [])
  useEffect(() => { const t = setTimeout(() => search(q), 250); return () => clearTimeout(t) }, [q, search])

  async function ban(u, on) {
    let why = null
    if (on) { why = await promptDialog({ title: `Suspend @${u.username}?`, body: 'They can still sign in but cannot send messages. Add a reason.', value: '', maxLength: 300, confirmLabel: 'Suspend' }); if (!why) return }
    else if (!(await confirmDialog({ title: `Lift the suspension for @${u.username}?`, confirmLabel: 'Lift' }))) return
    const { error } = await supabase.rpc('admin_set_ban', { uid: u.id, ban: on, why })
    error ? fail(error) : (notify(on ? 'Suspended.' : 'Suspension lifted.'), search(q))
  }

  async function mute(u, minutes) {
    let why = null
    if (minutes) { why = await promptDialog({ title: `Time out @${u.username} for ${minutes >= 1440 ? `${minutes / 1440} day${minutes >= 2880 ? 's' : ''}` : minutes >= 60 ? `${minutes / 60} hour${minutes >= 120 ? 's' : ''}` : `${minutes} minutes`}?`, body: 'They can read but not post. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Time out' }); if (!why) return }
    const { error } = await supabase.rpc('admin_set_mute', { uid: u.id, minutes, why })
    error ? fail(error) : (notify(minutes ? 'Timed out.' : 'Time-out lifted.'), search(q))
  }
  return (
    <>
      <div className="adm-bar"><div className="adm-search"><Icon name="search" size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by username, name or user ID" aria-label="Search people" autoFocus /></div></div>
      {q.trim().length < 2 && rows?.length > 0 && <span className="adm-sub">Newest accounts</span>}
      {rows?.length === 0 && <div className="muted small adm-empty">Nobody found.</div>}
      {rows?.map((u) => (
        <article className="adm-card split" key={u.id}>
          <div className="adm-main">
            <header>
              <strong>{u.display_name || u.username}</strong><span className="muted small">@{u.username}</span>
              {u.is_bot && <span className="bot-pill"><Icon name="bot" size={11} /> BOT</span>}
              {u.badges?.includes('staff') && <span className="adm-cat">Staff</span>}
              {u.banned_at && <span className="adm-warn">Suspended</span>}
              {u.muted_until && new Date(u.muted_until) > new Date() && <span className="adm-warn">Timed out until {new Date(u.muted_until).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>}
              {u.reports_against > 0 && <span className="adm-cat">{u.reports_against} {u.reports_against === 1 ? 'report' : 'reports'}</span>}
            </header>
            <p className="muted tiny">Joined {new Date(u.created_at).toLocaleDateString()} · <button className="inline-link" onClick={() => navigator.clipboard?.writeText(u.id).then(() => notify('User ID copied.'))}>copy ID</button>{u.ban_reason ? ` · ${u.ban_reason}` : ''}</p>
          </div>
          <footer>
            {u.badges?.includes('staff') && !owner ? <span className="muted tiny">Staff account. Only the owner can suspend or time it out.</span> : <>
            {u.banned_at ? <button className="ghost small" onClick={() => ban(u, false)}>Lift suspension</button> : <button className="ghost small danger" onClick={() => ban(u, true)}><Icon name="ban" size={13} /> Suspend</button>}
            {u.muted_until && new Date(u.muted_until) > new Date()
              ? <button className="ghost small" onClick={() => mute(u, 0)}>Lift time-out</button>
              : <select className="adm-select" aria-label={`Time out @${u.username}`} value="" onChange={(e) => e.target.value && mute(u, Number(e.target.value))}>
                  <option value="">Time out…</option><option value="10">10 minutes</option><option value="60">1 hour</option><option value="1440">1 day</option><option value="10080">1 week</option>
                </select>}
            </>}
            <button className="ghost small" onClick={() => setOpen(open === u.id ? null : u.id)} aria-expanded={open === u.id}><Icon name="chart" size={13} /> Details</button>
            <button className="ghost small" onClick={() => setEdit(edit === u.id ? null : u.id)} aria-expanded={edit === u.id}><Icon name="star" size={13} /> Badges</button>
          </footer>
          {open === u.id && <Detail u={u} owner={owner} onDone={() => search(q)} />}
          {edit === u.id && <BadgeEditor u={u} onDone={() => { setEdit(null); search(q) }} />}
        </article>
      ))}
    </>
  )
}

export function BotManage({ b, onChanged }) {
  const [d, setD] = useState(null)
  const load = useCallback(() => supabase.rpc('admin_bot_detail', { bid: b.id }).then(({ data, error }) => (error ? fail(error) : setD(data))), [b.id])
  useEffect(() => { load() }, [load])
  async function act(spec, call, ok) {
    const why = await promptDialog({ value: '', maxLength: 300, required: true, ...spec })
    if (!why) return
    const { error } = await call(why)
    if (error) return fail(error)
    notify(ok); load(); onChanged?.()
  }
  if (!d) return <div className="adm-detail muted tiny">Loading…</div>
  const stats = [['Messages sent', d.messages, 'How many messages this bot has posted in total.'], ['Groups', d.groups.length, 'Groups the bot is currently a member of.'], ['Commands', d.commands.length, 'Slash commands the bot has registered for people to use.']]
  return (
    <div className="adm-detail">
      {stats.map(([l, v, tip]) => <div key={l} data-tip={tip} tabIndex={0}><strong>{Number(v).toLocaleString()}</strong><span>{l}</span></div>)}
      <p className="muted tiny">Owner {d.owner ? `@${d.owner.username}` : 'unknown'} · made {new Date(d.created_at).toLocaleDateString()}{d.description ? ` · ${d.description.slice(0, 120)}` : ''}{d.dashboard ? ` · dashboard ${d.dashboard}` : ''}</p>
      {d.groups.length > 0 && (
        <div className="adm-sublist">
          <span className="adm-sub">Groups it is in</span>
          <ul className="adm-members">
            {d.groups.map((g) => (
              <li key={g.id}><span className="ellipsis">{g.name}</span>
                <button type="button" className="ghost small" data-tip="Removes the bot from this group only. Its owner can add it back with the code." onClick={() => act({ title: `Remove ${b.display_name || b.username} from ${g.name}?`, body: 'The bot leaves this group right away. Add a reason for the log.', confirmLabel: 'Remove bot' }, (why) => supabase.rpc('admin_bot_leave_group', { bid: b.id, gid: g.id, why }), 'Bot removed from the group.')}>Remove</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {d.commands.length > 0 && <div className="adm-chips">{d.commands.map((c) => <span key={c} className="adm-cat">/{c}</span>)}</div>}
      <div className="adm-actions">
        <button type="button" className="ghost small" data-tip="Deletes every slash command this bot registered. It can register them again the next time it starts." onClick={() => act({ title: 'Clear its commands?', body: 'Use this for commands with misleading names or text. Add a reason for the log.', confirmLabel: 'Clear commands' }, (why) => supabase.rpc('admin_bot_clear', { bid: b.id, what: 'commands', why }), 'Commands cleared.')}>Clear commands</button>
        <button type="button" className="ghost small" data-tip="Removes the bot's picture and dashboard link. Its name and description stay." onClick={() => act({ title: 'Clear its picture and dashboard link?', body: 'Use this when the picture or link breaks the rules. Add a reason for the log.', confirmLabel: 'Clear' }, (why) => supabase.rpc('admin_bot_clear', { bid: b.id, what: 'profile', why }), 'Picture and dashboard link cleared.')}>Clear picture and link</button>
        <button type="button" className="ghost small danger" data-tip="Deletes the bot and every message it ever sent. This cannot be undone." onClick={() => act({ title: `Delete ${b.display_name || b.username}?`, body: 'The bot and all of its messages are deleted for good. Add a reason for the log.', confirmLabel: 'Delete bot' }, (why) => supabase.rpc('admin_bot_delete', { bid: b.id, why }), 'Bot deleted.')}><Icon name="trash" size={13} /> Delete bot</button>
      </div>
      <Notes kind="user" id={b.id} />
    </div>
  )
}

function Bots() {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(null)
  const load = useCallback(async (text) => {
    const { data, error } = await supabase.rpc('admin_bots', { q: text.trim() })
    error ? (fail(error), setRows([])) : setRows(data || [])
  }, [])
  useEffect(() => { const t = setTimeout(() => load(q), 250); return () => clearTimeout(t) }, [q, load])
  async function ban(b, on) {
    let why = null
    if (on) { why = await promptDialog({ title: `Suspend @${b.username}?`, body: 'The bot can no longer post. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Suspend' }); if (!why) return }
    const { error } = await supabase.rpc('admin_set_ban', { uid: b.id, ban: on, why })
    error ? fail(error) : (notify(on ? 'Bot suspended.' : 'Suspension lifted.'), load(q))
  }
  async function revoke(b) {
    const why = await promptDialog({ title: `Revoke the token for @${b.username}?`, body: 'The bot is cut off at once. Its owner must make a new token in the developer portal. Add a reason for the log.', value: '', maxLength: 300, confirmLabel: 'Revoke token' })
    if (!why) return
    const { error } = await supabase.rpc('admin_revoke_bot_token', { bid: b.id, why })
    error ? fail(error) : (notify('Token revoked.'), load(q))
  }
  const online = (b) => b.last_seen && Date.now() - new Date(b.last_seen).getTime() < 75000
  return (
    <>
      <div className="adm-bar"><div className="adm-search"><Icon name="search" size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bots by name or owner" aria-label="Search bots" /></div></div>
      {rows?.length === 0 && <div className="muted small adm-empty">No bots found.</div>}
      {rows?.map((b) => (
        <article className="adm-card split" key={b.id}>
          <div className="adm-main">
            <header>
              <strong>{b.display_name || b.username}</strong><span className="muted small">@{b.username}</span>
              <span className={online(b) ? 'adm-ok' : 'adm-cat'}>{online(b) ? 'Online' : 'Offline'}</span>
              {b.banned_at && <span className="adm-warn">Suspended</span>}
            </header>
            <p className="muted tiny">Owner @{b.owner_name || 'unknown'} · {b.groups} {Number(b.groups) === 1 ? 'group' : 'groups'} · {b.commands} {Number(b.commands) === 1 ? 'command' : 'commands'}{b.last_seen ? ` · seen ${ago(b.last_seen)}` : ' · never connected'}</p>
          </div>
          <footer>
            <button className="ghost small" aria-expanded={open === b.id} data-tip="See what this bot does, which groups it is in, and take action on it." onClick={() => setOpen(open === b.id ? null : b.id)}><Icon name="settings" size={13} /> Manage</button>
            <button className="ghost small" data-tip="Cuts the bot off straight away by replacing its secret token. Its owner has to make a new one in the developer portal." onClick={() => revoke(b)}><Icon name="key" size={13} /> Revoke token</button>
            {b.banned_at ? <button className="ghost small" data-tip="Lets the bot post again." onClick={() => ban(b, false)}>Lift suspension</button> : <button className="ghost small danger" data-tip="Stops the bot posting and signing in, but keeps it and its messages. You can lift this later." onClick={() => ban(b, true)}><Icon name="ban" size={13} /> Suspend</button>}
          </footer>
          {open === b.id && <BotManage b={b} onChanged={() => load(q)} />}
        </article>
      ))}
    </>
  )
}

function fmtBytes(n) {
  const b = Number(n) || 0
  if (b > 1e9) return `${(b / 1e9).toFixed(1)} GB`
  if (b > 1e6) return `${(b / 1e6).toFixed(1)} MB`
  return `${Math.max(1, Math.round(b / 1e3))} KB`
}

const weekday = (day) => new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' })
function Spark({ title, rows, k }) {
  return <ChartBars title={title} values={rows.map((r) => r[k])} labels={rows.map((r) => weekday(r.day))} note={`${rows.reduce((a, r) => a + Number(r[k]), 0).toLocaleString()} in 7 days`} />
}

export function AdminHealth() {
  const [h, setH] = useState(null)
  useEffect(() => { supabase.rpc('admin_health').then(({ data, error }) => (error ? (fail(error), setH({ days: [], busy_now: [], biggest_tables: [] })) : setH(data))) }, [])
  if (!h) return <div className="muted small adm-empty">Loading…</div>
  const num = (v) => (v == null ? '–' : Number(v).toLocaleString())
  return (
    <>
      <div className="adm-stats">
        <div className="adm-stat"><strong>{num(h.active_1h)}</strong><span>active in the last hour</span></div>
        <div className={`adm-stat${Number(h.errors_24h) > 0 ? ' hot' : ''}`}><strong>{num(h.errors_24h)}</strong><span>app errors today</span></div>
        <div className={`adm-stat${Number(h.open_reports) > 0 ? ' hot' : ''}`}><strong>{num(h.open_reports)}</strong><span>open reports</span></div>
        <div className="adm-stat"><strong>{h.db_bytes ? fmtBytes(h.db_bytes) : '–'}</strong><span>database size</span></div>
      </div>
      <div className="adm-sparks">
        <Spark title="Messages" rows={h.days || []} k="messages" />
        <Spark title="New people" rows={h.days || []} k="signups" />
        <Spark title="Bot commands" rows={h.days || []} k="commands" />
      </div>
      <div className="adm-card">
        <strong>Busiest right now</strong>
        <p className="muted tiny">What people did most in the last hour (a sudden spike in one action can mean spam).</p>
        {(h.busy_now || []).length === 0 ? <div className="muted small">Quiet.</div> : (h.busy_now || []).map((b) => (
          <div key={b.action} className="adm-line"><span>{b.action}</span><span className="muted">{num(b.times)} by {num(b.people)}</span></div>
        ))}
      </div>
      <div className="adm-card">
        <strong>Biggest tables</strong>
        <p className="muted tiny">Where storage is going. The free database is 500 MB; media files count separately.</p>
        {(h.biggest_tables || []).map((t) => <div key={t.table} className="adm-line"><span>{t.table}</span><span className="muted">{fmtBytes(t.bytes)}</span></div>)}
      </div>
    </>
  )
}

function Errors() {
  const [rows, setRows] = useState(null)
  const load = () => supabase.rpc('admin_client_errors', { lim: 100 }).then(({ data, error }) => (error ? (fail(error), setRows([])) : setRows(data || [])))
  useEffect(() => { load() }, [])
  const clear = async () => { const { error } = await supabase.rpc('admin_clear_client_errors'); if (error) fail(error); else setRows([]) }
  if (!rows) return <div className="muted small adm-empty">Loading…</div>
  return (
    <>
      <div className="row between"><span className="muted small">Crashes people hit in the app, newest first. Kept for 30 days.</span>{rows.length > 0 && <button className="ghost small" onClick={clear}>Clear all</button>}</div>
      {rows.length === 0 && <div className="muted small adm-empty">No errors reported.</div>}
      {rows.map((r, i) => (
        <details key={i} className="adm-card">
          <summary><strong>{r.message}</strong> <span className="muted tiny">{r.times} {Number(r.times) === 1 ? 'time' : 'times'} · {r.users} {Number(r.users) === 1 ? 'person' : 'people'} · {new Date(r.last_seen).toLocaleString()}</span></summary>
          <div className="muted tiny">{r.page}</div>
          {r.stack && <pre className="tiny" style={{ whiteSpace: 'pre-wrap', overflow: 'auto', maxHeight: 180 }}>{r.stack}</pre>}
        </details>
      ))}
    </>
  )
}

function Log() {
  const [rows, setRows] = useState(null)
  const [f, setF] = useState('')
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('admin_log').select('*').order('created_at', { ascending: false }).limit(200)
      if (error) { fail(error); return setRows([]) }
      const ids = [...new Set((data || []).map((r) => r.staff).filter(Boolean))]
      const { data: ps } = ids.length ? await supabase.from('profiles').select('id, username').in('id', ids) : { data: [] }
      const by = Object.fromEntries((ps || []).map((p) => [p.id, p.username]))
      setRows((data || []).map((r) => ({ ...r, who: by[r.staff] || 'staff' })))
    })()
  }, [])
  if (!rows) return <div className="muted small adm-empty">Loading…</div>
  if (!rows.length) return <div className="muted small adm-empty">Nothing has been logged yet.</div>
  const shown = rows.filter((r) => !f.trim() || `${r.who} ${r.action} ${r.detail || ''}`.toLowerCase().includes(f.trim().toLowerCase()))
  const exportCsv = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`
    const csv = ['When,Staff,Action,Target,Detail', ...shown.map((r) => [r.created_at, r.who, r.action, r.target, r.detail].map(q).join(','))].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `nook-staff-log-${new Date().toISOString().slice(0, 10)}.csv`
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <><div className="adm-bar"><div className="adm-search"><Icon name="search" size={14} /><input value={f} onChange={(e) => setF(e.target.value)} placeholder="Filter the log (name, action, detail)" aria-label="Filter the log" /></div><button type="button" className="ghost small" onClick={exportCsv} title="Download what is shown as a CSV file"><Icon name="download" size={14} /> Export</button></div>{shown.length === 0 ? <div className="muted small adm-empty">Nothing matches.</div> : <div className="adm-log">{shown.map((r) => <div key={r.id}><span className="muted tiny">{ago(r.created_at)}</span><span><strong>@{r.who}</strong> {r.action.replace(/_/g, ' ')}{r.detail ? <span className="muted"> · {r.detail}</span> : null}</span></div>)}</div>}</>
}

export function StaffTab({ owner }) {
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState(null)
  const load = useCallback(() => supabase.rpc('admin_staff_list').then(({ data, error }) => (error ? (fail(error), setList([])) : setList(data || []))), [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!owner || q.trim().length < 2) { setFound(null); return undefined }
    const t = setTimeout(async () => { const { data } = await supabase.rpc('admin_find_users', { q: q.trim() }); setFound((data || []).filter((u) => !u.is_bot && !u.badges?.includes('staff'))) }, 250)
    return () => clearTimeout(t)
  }, [q, owner])
  async function set(u, on) {
    const name = u.display_name || u.username
    if (!(await confirmDialog({ title: on ? `Make ${name} staff?` : `Remove staff from ${name}?`, body: on ? 'They will be able to open this panel, handle reports, delete messages and suspend accounts. They still need two-factor sign-in.' : 'They lose access to this panel straight away.', confirmLabel: on ? 'Make staff' : 'Remove staff', danger: !on }))) return
    const { error } = await supabase.rpc('admin_set_staff', { uid: u.id, on_: on })
    if (error) return fail(error)
    notify(on ? 'They are staff now.' : 'Staff access removed.')
    setQ(''); load()
  }
  return (
    <>
      <p className="muted small adm-note">{owner ? 'You are the owner, so you are the only one who can add or remove staff, and you can suspend or time out staff accounts.' : 'Only the owner can add or remove staff.'}</p>
      {list?.map((u) => (
        <article className="adm-card split" key={u.id}>
          <div className="adm-main"><header><strong>{u.display_name || u.username}</strong><span className="muted small">@{u.username}</span>{u.is_owner && <span className="adm-cat">Owner</span>}{u.banned_at && <span className="adm-warn">Suspended</span>}</header>
            {u.since && <p className="muted tiny">Staff since {new Date(u.since).toLocaleDateString()}</p>}</div>
          {owner && !u.is_owner && <footer><button className="ghost small danger" onClick={() => set(u, false)}>Remove staff</button></footer>}
        </article>
      ))}
      {owner && (
        <>
          <h4 className="adm-sub-title">Add staff</h4>
          <div className="adm-bar"><div className="adm-search"><Icon name="search" size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by username, name or user ID" aria-label="Find someone to make staff" /></div></div>
          {found?.length === 0 && <div className="muted small adm-empty">Nobody found.</div>}
          {found?.map((u) => (
            <article className="adm-card split" key={u.id}>
              <div className="adm-main"><header><strong>{u.display_name || u.username}</strong><span className="muted small">@{u.username}</span></header></div>
              <footer><button className="primary small" onClick={() => set(u, true)}>Make staff</button></footer>
            </article>
          ))}
        </>
      )}
    </>
  )
}

export default function AdminPanel({ onClose }) {
  const [tab, setTab] = useState('overview')
  const [bump, setBump] = useState(0)
  const [aal, setAal] = useState(null)
  const [owner, setOwner] = useState(false)
  useEffect(() => { supabase.rpc('admin_whoami').then(({ data }) => setOwner(Boolean(data?.owner)), () => {}) }, [])
  useEffect(() => { supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setAal(data?.currentLevel || 'aal1'), () => setAal('aal1')) }, [])
  const tabs = [['overview', 'Overview', 'chart'], ['reports', 'Reports', 'flag'], ['users', 'People', 'users'], ['restricted', 'Restricted', 'ban'], ['search', 'Message search', 'search'], ['staff', 'Staff', 'shield'], ['groups', 'Groups', 'grid'], ['bots', 'Bots', 'sparkle'], ['settings', 'Settings', 'settings'], ['health', 'Health', 'chart'], ['log', 'Activity log', 'clock'], ['errors', 'Errors', 'alert']]
  return (
    <Modal title="Staff panel" onClose={onClose} wide>
      <div className="adm">
        {aal && aal !== 'aal2' ? (
          <div className="adm-card"><strong>Two-factor needed</strong><p className="muted small">Staff tools need a two-factor sign-in. Turn it on in Settings, Privacy and safety, then sign out and back in with your code.</p></div>
        ) : (
          <div className="adm-shell">
            <nav className="adm-nav" role="tablist" aria-label="Staff sections">
              {tabs.map(([id, l, ic]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}><Icon name={ic} size={16} /><span>{l}</span></button>)}
              <p className="muted tiny adm-foot"><Icon name="shield" size={12} /> Every action is logged with your name.</p>
            </nav>
            <div className="adm-body" key={tab}>
              <h3 className="adm-title">{tabs.find((t) => t[0] === tab)?.[1]}</h3>
              {tab === 'overview' && <Overview key={bump} go={setTab} />}
              {tab === 'reports' && <Reports onBadge={() => setBump((n) => n + 1)} />}
              {tab === 'users' && <Users owner={owner} />}
              {tab === 'restricted' && <Restricted />}
              {tab === 'search' && <MessageSearch />}
              {tab === 'staff' && <StaffTab owner={owner} />}
              {tab === 'groups' && <Groups />}
              {tab === 'bots' && <Bots />}
              {tab === 'settings' && <Settings />}
              {tab === 'log' && <Log />}
              {tab === 'health' && <AdminHealth />}
              {tab === 'errors' && <Errors />}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
