import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { supabase } from '../supabase.js'
import { notify, confirmDialog } from '../dialog.jsx'
import { Modal } from './Modals.jsx'
import Icon from './Icon.jsx'
import { testData, watched } from '../appTestApi.js'
import { TOOLKIT_GUIDE } from '../toolkitGuide.js'
import { CATEGORIES, categoryLabel, LIMITS, STATUS, MODULE_TYPES, moduleLabel, problems, renderReply, PERMISSIONS, permLabel } from '../apps.js'
import { scanApp, noteFrom, tipFor, removeDeadTags, LEVELS } from '../appScan.js'
import { openContext } from '../contextmenu.jsx'
import { reportApp } from '../appReport.js'
import { isMissingDb } from '../dbErrors.js'
import CodeFrame from './CodeFrame.jsx'
import { STARTER_CODE, TICKETS_CODE } from '../appSdk.js'

const fail = (e) => notify(isMissingDb(e.message) ? 'Run update_v91.sql in Supabase first.' : e.message, 'error')
const poke = () => window.dispatchEvent(new Event('nook:apps'))

export function AppIcon({ app, size = 44 }) {
  const initial = (app.name || '?').trim().charAt(0).toUpperCase()
  return (
    <span className="app-ico" style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>
      {app.icon_url ? <img src={app.icon_url} alt="" width={size} height={size} loading="lazy" decoding="async" draggable="false" /> : initial}
    </span>
  )
}

const when = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
const ACTIONS = { pending: 'Submitted', approved: 'Approved', rejected: 'Sent back', suspended: 'Suspended', draft: 'Withdrawn' }

export function PermissionList({ ids }) {
  const asks = PERMISSIONS.filter((p) => (ids || []).includes(p[0]))
  return (
    <div className="app-perms">
      <b className="small">What it can do</b>
      {!asks.length ? <span className="muted small">Nothing beyond showing its own parts and answering its commands.</span> : (
        <ul>{asks.map(([id, label, hint]) => <li key={id}><Icon name="shield" size={14} /><span><b>{label}</b><span className="muted small">{hint}</span></span></li>)}</ul>
      )}
    </div>
  )
}

// Runs the automatic checks; waits for a pause in typing when `delay` is set.
function useScan(app, delay = 0) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!app) return undefined
    let live = true
    const t = setTimeout(() => scanApp(app).then((r) => live && setResult(r), () => {}), delay)
    return () => { live = false; clearTimeout(t) }
  }, [app, delay])
  return result
}

/* What the automatic checks found. `own` is the wording for the person building the app. */
function AutoCheck({ result, onNote, own, onShow, isNew }) {
  const [all, setAll] = useState(false)
  if (!result) return <div className="auto-check"><span className="muted tiny">Checking the app…</span></div>
  const { findings, level } = result
  const list = all ? findings : findings.slice(0, 5)
  return (
    <div className={`auto-check ${level}`}>
      <div className="auto-head">
        <Icon name={level === 'clear' ? 'check' : 'alert'} size={16} />
        <div><b className="small">Automatic check</b><span className="muted tiny">{own ? (result.blockers.length ? 'Fix the items marked "Blocks submit" to send it for review.' : level === 'clear' ? 'Nothing worrying found.' : 'Staff see these too. Fix what you can before submitting.') : result.summary}</span></div>
      </div>
      {list.length > 0 && (
        <ul>
          {list.map((f) => (
            <li key={`${f.part}|${f.title}`}>
              <span className={`auto-sev ${f.level}`}>{own && f.level === 'critical' ? 'Blocks submit' : LEVELS[f.level]}</span>
              <div>
                <b>{f.title}{isNew?.(f) && <span className="auto-new">New</span>}</b>
                <span className="muted tiny">{f.part}{f.line ? `, line ${f.line}` : ''}{f.count > 1 ? `, ${f.count} times` : ''}{f.detail ? `. ${f.detail}` : ''}</span>
                {own && tipFor(f.title) && <span className="small">{tipFor(f.title)}</span>}
                {onShow && f.line > 0 && <button type="button" className="linklike tiny" onClick={() => onShow(f.part, f.line)}>Show line</button>}
                {f.snippet && <code>{f.snippet}</code>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {(findings.length > 5 || (onNote && (level === 'critical' || level === 'high'))) && (
        <div className="row tight">
          {findings.length > 5 && <button type="button" className="ghost small" onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show all ${findings.length}`}</button>}
          {onNote && (level === 'critical' || level === 'high') && <button type="button" className="ghost small" onClick={onNote}>Add findings to the note</button>}
        </div>
      )}
    </div>
  )
}

function History({ rows }) {
  if (!rows) return <span className="muted tiny">Loading…</span>
  if (!rows.length) return <span className="muted tiny">No history yet.</span>
  return <ul className="app-history">{rows.map((r, i) => <li key={i}><b>{ACTIONS[r.action] || r.action}</b><span className="muted tiny">{when(r.at)}{r.actor_name ? ` · ${r.actor_name}` : ''}</span>{r.note && <span className="small">{r.note}</span>}</li>)}</ul>
}

/* ───────── Browse ───────── */
function Browse({ group, manageable, onInstalled }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [sort, setSort] = useState('popular')
  const [list, setList] = useState(null)
  const [open, setOpen] = useState(null)
  const [target, setTarget] = useState(group?.id || manageable?.[0]?.id || '')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => {
      supabase.rpc('app_library', { q: q || null, cat: cat || null, sort }).then(({ data, error }) => { if (error) { fail(error); setList([]) } else setList(data || []) })
    }, q ? 250 : 0)
    return () => clearTimeout(t)
  }, [q, cat, sort])

  const [asks, setAsks] = useState({})
  useEffect(() => {
    if (!open || asks[open.id]) return
    supabase.rpc('app_perms', { ids: [open.id] }).then(({ data }) => setAsks((x) => ({ ...x, [open.id]: data?.[0]?.permissions || [] })))
  }, [open, asks])

  async function install(app) {
    if (!target) return notify('Pick a group first.', 'error')
    const need = asks[app.id] || []
    const gname = group?.name || manageable?.find((g) => g.id === target)?.name || 'this group'
    if (need.length && !(await confirmDialog({ title: `Add ${app.name} to ${gname}?`, body: `It will be able to: ${need.map(permLabel).join(', ').toLowerCase()}. Only add apps you trust: a dishonest one could try to send out what it can see or what you type into it.`, confirmLabel: 'Add app' }))) return
    setBusy(true)
    const { error } = await supabase.rpc('app_install', { gid: target, aid: app.id })
    setBusy(false)
    if (error) return fail(error)
    notify(`${app.name} was added.`)
    poke(); onInstalled?.()
  }

  if (open) {
    const a = open
    return (
      <div className="app-detail">
        <button className="ghost small" onClick={() => setOpen(null)}><Icon name="chevleft" size={14} /> All apps</button>
        <header className="app-detail-head">
          <AppIcon app={a} size={64} />
          <div className="app-detail-title"><h3>{a.name}</h3><p className="muted small">{a.tagline}</p>
            <div className="row tight"><span className="app-tag">{categoryLabel(a.category)}</span><span className="muted tiny">{a.installs} {a.installs === 1 ? 'group' : 'groups'} · by {a.owner_name}</span></div></div>
        </header>
        <p className="app-desc">{a.description}</p>
        {asks[a.id] && <PermissionList ids={asks[a.id]} />}
        {(a.modules || []).length > 0 && <><div className="section">Adds to your group</div>
          <ul className="app-cmds">{a.modules.map((m, i) => <li key={i}><b>{m.title}</b><span className="muted small">{moduleLabel(m.type)}</span></li>)}</ul></>}
        {(a.commands || []).length > 0 && <><div className="section">Commands</div>
          <ul className="app-cmds">{a.commands.map((c) => <li key={c.name}><b>/{c.name}</b><span className="muted small">{c.description}</span></li>)}</ul></>}
        {(a.website || a.support) && <div className="row">{a.website && <a className="ghost small link-btn" href={a.website} target="_blank" rel="noreferrer noopener">Website</a>}{a.support && <a className="ghost small link-btn" href={a.support} target="_blank" rel="noreferrer noopener">Support</a>}</div>}
        <div className="app-install">
          {group ? <span className="muted small">Adding to {group.name}</span> : manageable?.length ? (
            <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Group to add the app to">{manageable.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
          ) : <span className="muted small">You need to manage a group to add apps.</span>}
          <button className="ghost small" onClick={() => reportApp(a)}><Icon name="flag" size={14} /> Report</button>
          <button className="primary" disabled={busy || !target || !asks[a.id]} onClick={() => install(a)}>Add to group</button>
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="app-tools">
        <input type="search" placeholder="Search apps" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search apps" />
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="popular">Most added</option><option value="new">Newest</option></select>
      </div>
      <div className="app-cats" role="tablist">
        <button className={!cat ? 'on' : ''} onClick={() => setCat('')}>All</button>
        {CATEGORIES.map(([id, label]) => <button key={id} className={cat === id ? 'on' : ''} onClick={() => setCat(id)}>{label}</button>)}
      </div>
      {!list ? <div className="muted small">Loading…</div> : !list.length ? (
        <div className="app-empty"><Icon name="grid" size={28} /><b>{q || cat ? 'No apps match that' : 'No apps yet'}</b><span className="muted small">{q || cat ? 'Try another search or category.' : 'Apps appear here once staff approve them. Be the first: build one from the My apps tab.'}</span></div>
      ) : (
        <div className="app-grid">
          {list.map((a) => (
            <button key={a.id} className="app-card" onClick={() => setOpen(a)} onContextMenu={(e) => openContext(e, [
              { label: 'View details', icon: 'info', onClick: () => setOpen(a) },
              { label: 'Copy app name', icon: 'copy', onClick: () => navigator.clipboard?.writeText(a.name).then(() => notify('Copied.'), () => {}) },
              'sep',
              { label: 'Report app', icon: 'flag', onClick: () => reportApp(a) },
            ])}>
              <AppIcon app={a} />
              <span className="app-card-main"><b className="ellipsis">{a.name}</b><span className="muted small app-clamp">{a.tagline}</span>
                <span className="muted tiny">{categoryLabel(a.category)} · {a.installs} {a.installs === 1 ? 'group' : 'groups'}</span>
                {(a.modules || []).length > 0 && <span className="app-parts-tags">{a.modules.map((m, i) => <span className="app-tag" key={i}>{moduleLabel(m.type)}</span>)}</span>}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}

// Stand-ins used when testing: nothing leaves this window.
const testExtras = (mem, say) => ({
  myList: async () => ({ ...(mem.mine || {}) }),
  mySet: async (k, v) => { mem.mine = { ...(mem.mine || {}) }; if (v === null) delete mem.mine[k]; else mem.mine[k] = v },
  members: async () => [{ id: 'test', name: 'Alex' }, { id: 'test2', name: 'Sam' }, { id: 'test3', name: 'Priya' }],
  toast: (t) => say(`Notice: ${t}`),
  confirm: (t) => confirmDialog({ title: 'The app asks', body: t, confirmLabel: 'Yes' }),
})

/* ───────── Code part editor with a test frame ───────── */
function CodeEditor({ code, onChange, perms, index, onSeen }) {
  const [test, setTest] = useState(false)
  const mem = useMemo(() => ({ data: {}, posts: [] }), [])
  const [log, setLog] = useState([])
  const [role, setRole] = useState('manager')
  const who = role === 'manager' ? { id: 'test', name: 'Alex', manager: true } : { id: 'test2', name: 'Sam', manager: false }
  // Kept with the code it was seen in, so editing the code starts the watch again.
  const [seen, setSeen] = useState({ code, list: [] })
  const report = useCallback((kind, text) => setSeen((s) => {
    const list = s.code === code ? s.list : []
    return list.some((p) => p.text === text) || list.length >= 8 ? (s.code === code ? s : { code, list }) : { code, list: [...list, { kind, text }] }
  }), [code])
  const problems = seen.code === code ? seen.list : []
  const leaked = problems.some((p) => p.kind === 'private')
  useEffect(() => { onSeen?.(index, leaked) }, [leaked, index]) // eslint-disable-line react-hooks/exhaustive-deps
  const api = useMemo(() => watched({
    ...testData(mem, who),
    list: async () => ({ ...mem.data }),
    set: async (k, v) => { mem.data[k] = v },
    del: async (k) => { delete mem.data[k] },
    post: async (t) => { setLog((l) => [...l.slice(-4), `Would post: ${who.name}: ${String(t).replace(/@/g, '').slice(0, 500)}`]) },
    ...testExtras(mem, (line) => setLog((l) => [...l.slice(-4), line])),
  }, perms, report), [mem, role, perms, report])
  return (
    <div className="app-code">
      <textarea className="code-area" spellCheck={false} rows={12} value={code} maxLength={LIMITS.code[1]} onChange={(e) => onChange(e.target.value)} placeholder="HTML, CSS and JavaScript in one file" aria-label="App code" data-part={index} />
      <div className="row between">
        <span className="hint">{code.length.toLocaleString()} / {LIMITS.code[1].toLocaleString()} characters</span>
        <div className="row tight">
          {removeDeadTags(code) !== code && <button className="ghost small" onClick={() => onChange(removeDeadTags(code))}>Remove tags that cannot work</button>}
          {!code.trim() && <button className="ghost small" onClick={() => onChange(STARTER_CODE)}>Use an example</button>}
          {!code.trim() && <button className="ghost small" onClick={() => onChange(TICKETS_CODE)}>Tickets example</button>}
          <button className="ghost small" onClick={() => setTest((t) => !t)}>{test ? 'Stop testing' : 'Test it'}</button>
        </div>
      </div>
      {test && (
        <div className="app-test">
          <span className="muted tiny">Test run. Storage is kept in this window only and nothing is posted.</span>
          <div className="row tight" role="group" aria-label="Test as">
            {[['manager', 'As a manager'], ['member', 'As a member']].map(([id, label]) => <button key={id} className={role === id ? 'primary small' : 'ghost small'} aria-pressed={role === id} onClick={() => setRole(id)}>{label}</button>)}
          </div>
          <CodeFrame key={`${role}${code}`} code={code} poll={false} height={300} ctx={{ user: { id: who.id, name: who.name }, group: { id: 'test', name: 'Test group' }, isManager: who.manager, channel: 'test' }} api={api} onProblem={(t) => report('error', t)} />
          {problems.length > 0
            ? <div className="adm-warn" role="status"><b className="small">Seen while testing</b>{problems.map((p) => <span key={p.text} className="small app-desc">{p.text}</span>)}</div>
            : <span className="muted tiny">No problems seen so far. Press every button to check them all.</span>}
          {log.map((l, i) => <span key={i} className="muted tiny">{l}</span>)}
        </div>
      )}
    </div>
  )
}

/* ───────── Build an app ───────── */
const blank = { name: '', tagline: '', description: '', category: 'utility', icon_url: '', banner_url: '', website: '', support: '', commands: [], modules: [] }

function Editor({ app, onDone }) {
  const [f, setF] = useState(() => ({ ...blank, ...Object.fromEntries(Object.entries(app || {}).filter(([k]) => k in blank).map(([k, v]) => [k, v ?? ''])), commands: app?.commands || [], modules: app?.modules || [] }))
  const [busy, setBusy] = useState(false)
  // Unsaved work is kept on this device, so a closed tab or a crash loses nothing.
  const draftKey = `nook.appdraft.${app?.id || 'new'}`
  const [kept, setKept] = useState(() => { try { return JSON.parse(localStorage.getItem(draftKey)) } catch { return null } })
  const first = useRef(JSON.stringify(f))
  useEffect(() => {
    if (JSON.stringify(f) === first.current) return undefined
    const t = setTimeout(() => { try { localStorage.setItem(draftKey, JSON.stringify(f)) } catch { /* storage is full or off */ } }, 500)
    return () => clearTimeout(t)
  }, [f, draftKey])
  const forget = () => { try { localStorage.removeItem(draftKey) } catch { /* nothing to remove */ } setKept(null) }
  const [leaks, setLeaks] = useState({})
  const onSeen = useCallback((i, leaked) => setLeaks((x) => (Boolean(x[i]) === leaked ? x : { ...x, [i]: leaked })), [])
  const leaked = f.modules.some((m, i) => m.type === 'code' && leaks[i])
  function showLine(part, line) {
    const i = f.modules.findIndex((m) => m.type === 'code' && (m.title || 'Untitled part') === part)
    const box = document.querySelector(`textarea[data-part="${i}"]`)
    if (!box) return
    const lines = box.value.split('\n')
    const start = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0)
    box.focus()
    box.setSelectionRange(start, start + (lines[line - 1] || '').length)
    box.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(box).lineHeight || '18'))
    box.scrollIntoView({ block: 'center' })
  }
  const [perms, setPerms] = useState(app?.permissions || ['storage', 'post'])
  const probs = useMemo(() => problems(f), [f])
  const hasCode = f.modules.some((m) => m.type === 'code')
  const draft = useMemo(() => ({ ...f, permissions: hasCode ? perms : [] }), [f, perms, hasCode])
  const preview = useScan(draft, 600)
  // What the code uses is ticked for the author; what it no longer uses is only pointed out.
  const [auto, setAuto] = useState([])
  useEffect(() => {
    const add = (hasCode && preview?.used || []).filter((p) => !perms.includes(p) && !auto.includes(p))
    if (!add.length) return
    setAuto((x) => [...x, ...add])
    setPerms((x) => [...x, ...add])
  }, [preview]) // eslint-disable-line react-hooks/exhaustive-deps
  const unused = hasCode && preview ? perms.filter((p) => !preview.used.includes(p)) : []
  const blockers = preview?.blockers || []
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const setMod = (i, patch) => setF((x) => ({ ...x, modules: x.modules.map((m, j) => (j === i ? { ...m, ...patch } : m)) }))
  const addMod = (type) => setF((x) => ({ ...x, modules: [...x.modules, type === 'board' ? { type, title: '', columns: ['To do', 'Doing', 'Done'] } : type === 'page' ? { type, title: '', content: '' } : { type, title: '' }] }))
  const setCmd = (i, k, v) => setF((x) => ({ ...x, commands: x.commands.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }))

  async function save(andSubmit) {
    setBusy(true)
    // Checked again at the moment of sending, so a quick click cannot beat the check.
    if (andSubmit) {
      const now = await scanApp(draft).catch(() => null)
      if (!now) { setBusy(false); return notify('The automatic check could not run. Reload and try again.', 'error') }
      if (leaked) { setBusy(false); return notify('Not submitted: the test run saw private information going into shared storage.', 'error') }
      if (now.blockers.length) { setBusy(false); return notify(`Not submitted: ${now.blockers[0].title.toLowerCase()}.`, 'error') }
    }
    const { data: id, error } = await supabase.rpc('app_save', { aid: app?.id || null, f })
    if (error) { setBusy(false); return fail(error) }
    const { error: e3 } = await supabase.rpc('app_set_permissions', { aid: id, perms: hasCode ? perms : [] })
    if (e3) { setBusy(false); return fail(isMissingDb(e3.message) ? { message: 'Run update_v94.sql in Supabase first.' } : e3) }
    if (andSubmit) {
      const { data: list, error: e2 } = await supabase.rpc('app_submit', { aid: id })
      setBusy(false)
      if (e2) return fail(e2)
      if (list?.length) return notify(list[0], 'error')
      notify('Submitted. Staff will review it.')
    } else { setBusy(false); notify('Saved.') }
    forget()
    onDone()
  }
  return (
    <div className="app-edit">
      <button className="ghost small" onClick={onDone}><Icon name="chevleft" size={14} /> My apps</button>
      {kept && <div className="app-flags calm"><span className="small">You have unsaved changes from last time.</span><div className="row tight"><button className="primary small" onClick={() => { setF({ ...blank, ...kept }); setKept(null) }}>Restore them</button><button className="ghost small" onClick={forget}>Discard</button></div></div>}
      <div className="section">About your app</div>
      <label>Name<input value={f.name} maxLength={LIMITS.name[1]} onChange={set('name')} placeholder="Server Helper" /></label>
      <label>Tagline<input value={f.tagline} maxLength={LIMITS.tagline[1]} onChange={set('tagline')} placeholder="Answers the questions every server gets" /></label>
      <label>Description<textarea rows={4} value={f.description} maxLength={LIMITS.description[1]} onChange={set('description')} placeholder="Say what it does and who it is for." /><span className="hint">{f.description.trim().length} / {LIMITS.description[1]} (at least {LIMITS.description[0]})</span></label>
      <label>Category<select value={f.category} onChange={set('category')}>{CATEGORIES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
      <div className="row two">
        <label>Icon link (optional)<input value={f.icon_url} onChange={set('icon_url')} placeholder="https://…" inputMode="url" /></label>
        <label>Banner link (optional)<input value={f.banner_url} onChange={set('banner_url')} placeholder="https://…" inputMode="url" /></label>
      </div>
      <div className="row two">
        <label>Website (optional)<input value={f.website} onChange={set('website')} placeholder="https://…" inputMode="url" /></label>
        <label>Support link (optional)<input value={f.support} onChange={set('support')} placeholder="https://…" inputMode="url" /></label>
      </div>

      <div className="section">Parts</div>
      <p className="hint">These live inside the group and open from its sidebar. Add up to {LIMITS.modules}. An app can have parts, commands, or both.</p>
      {f.modules.map((m, i) => (
        <div className="app-cmd" key={i}>
          <div className="row tight">
            <span className="app-tag">{moduleLabel(m.type)}</span>
            <input value={m.title} maxLength={LIMITS.modTitle[1]} onChange={(e) => setMod(i, { title: e.target.value })} placeholder={m.type === 'board' ? 'Tasks' : m.type === 'page' ? 'Handbook' : 'Ideas'} aria-label="Part title" />
            <button className="icon-btn" title="Remove" aria-label="Remove this part" onClick={() => setF((x) => ({ ...x, modules: x.modules.filter((_, j) => j !== i) }))}><Icon name="x" size={14} /></button>
          </div>
          {m.type === 'board' && (
            <label>Columns (one per line, {LIMITS.columns[0]} to {LIMITS.columns[1]})<textarea rows={3} value={(m.columns || []).join('\n')} onChange={(e) => setMod(i, { columns: e.target.value.split('\n').slice(0, 8) })} aria-label="Board columns" /></label>
          )}
          {m.type === 'code' && <CodeEditor code={m.code || ''} onChange={(code) => setMod(i, { code })} perms={perms} index={i} onSeen={onSeen} />}
          {m.type === 'page' && <textarea rows={4} value={m.content || ''} maxLength={LIMITS.page[1]} onChange={(e) => setMod(i, { content: e.target.value })} placeholder="What the page says" aria-label="Page text" />}
          {m.type === 'suggestions' && <span className="muted small">Members post ideas and vote. People who manage the group mark them planned, done or declined.</span>}
        </div>
      ))}
      {f.modules.length < LIMITS.modules && <div className="row">{MODULE_TYPES.map(([id, label, icon, hint]) => <button key={id} className="ghost small" title={hint} onClick={() => addMod(id)}><Icon name={icon} size={14} /> Add {label.toLowerCase()}</button>)}</div>}

      {hasCode && (
        <>
          <div className="section">Permissions</div>
          <p className="hint">Ask only for what your code uses. People see this list before they add your app.</p>
          {PERMISSIONS.map(([id, label, hint]) => (
            <label className="app-perm-pick" key={id}>
              <input type="checkbox" checked={perms.includes(id)} onChange={(e) => setPerms((x) => (e.target.checked ? [...x, id] : x.filter((p) => p !== id)))} />
              <span><b>{label}</b><span className="muted small">{hint}</span></span>
            </label>
          ))}
          {auto.length > 0 && <p className="hint">Ticked for you because your code uses it: {auto.map(permLabel).join(', ').toLowerCase()}.</p>}
          {unused.length > 0 && <div className="row between"><span className="hint grow">Not used by your code: {unused.map(permLabel).join(', ').toLowerCase()}.</span><button className="ghost small" onClick={() => setPerms((x) => x.filter((p) => !unused.includes(p)))}>Remove unused</button></div>}
        </>
      )}

      <div className="section">Commands</div>
      <p className="hint">People type a command in a channel and the app replies. Use {'{user}'} for the person's name, {'{args}'} for what they typed after the command, and {'{group}'} or {'{channel}'}.</p>
      {f.commands.map((c, i) => (
        <div className="app-cmd" key={i}>
          <div className="row tight">
            <span className="app-slash">/</span>
            <input value={c.name} maxLength={LIMITS.cmdName[1]} onChange={(e) => setCmd(i, 'name', e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))} placeholder="rules" aria-label="Command name" />
            <input value={c.description} maxLength={LIMITS.cmdDesc[1]} onChange={(e) => setCmd(i, 'description', e.target.value)} placeholder="What it does" aria-label="Command description" />
            <button className="icon-btn" title="Remove command" aria-label="Remove command" onClick={() => setF((x) => ({ ...x, commands: x.commands.filter((_, j) => j !== i) }))}><Icon name="x" size={14} /></button>
          </div>
          <textarea rows={2} value={c.reply} maxLength={LIMITS.reply} onChange={(e) => setCmd(i, 'reply', e.target.value)} placeholder="What the app says back" aria-label="Reply" />
          {c.reply.trim() && <div className="app-preview"><span className="muted tiny">Preview</span><div className="app-preview-msg"><b>{f.name || 'Your app'}</b> {renderReply(c.reply, { args: 'your words' })}</div></div>}
        </div>
      ))}
      {f.commands.length < LIMITS.commands && <button className="ghost small" onClick={() => setF((x) => ({ ...x, commands: [...x.commands, { name: '', description: '', reply: '' }] }))}><Icon name="plus" size={14} /> Add a command</button>}

      {(hasCode || f.commands.length > 0) && <AutoCheck result={preview} own onShow={showLine} />}
      <div className="app-check" aria-live="polite">
        {probs.length || blockers.length || leaked ? <><b>Before you can submit</b><ul>{probs.map((p) => <li key={p}>{p}</li>)}{blockers.map((b) => <li key={`${b.part}|${b.title}`}>{b.part}: {b.title.toLowerCase()}.</li>)}{leaked && <li>The test run saw private information going into shared storage.</li>}</ul></> : <span className="app-ok"><Icon name="check" size={14} /> Meets every requirement.</span>}
      </div>
      <div className="row between">
        <button className="ghost" disabled={busy} onClick={() => save(false)}>Save draft</button>
        <button className="primary" disabled={busy || probs.length > 0 || blockers.length > 0 || leaked} onClick={() => save(true)}>Submit for review</button>
      </div>
    </div>
  )
}

/* ───────── My apps ───────── */
function Mine() {
  const [list, setList] = useState(null)
  const [edit, setEdit] = useState(null) // null | 'new' | app
  const [hist, setHist] = useState({})
  async function showHistory(a) {
    if (hist[a.id] !== undefined) return setHist((h) => { const { [a.id]: _gone, ...rest } = h; return rest })
    setHist((h) => ({ ...h, [a.id]: null }))
    const { data, error } = await supabase.rpc('app_my_history', { aid: a.id })
    if (error) fail(error)
    setHist((h) => ({ ...h, [a.id]: data || [] }))
  }
  const load = useCallback(() => { supabase.rpc('my_apps').then(({ data, error }) => { if (error) { fail(error); setList([]) } else setList(data || []) }) }, [])
  useEffect(() => { load() }, [load])
  async function act(a, kind) {
    if (kind === 'delete' && !(await confirmDialog({ title: `Delete ${a.name}?`, body: 'It is removed from every group that uses it.', confirmLabel: 'Delete', danger: true }))) return
    if (kind === 'withdraw' && !(await confirmDialog({ title: `Withdraw ${a.name}?`, body: 'It stops working in every group until it is approved again.', confirmLabel: 'Withdraw' }))) return
    const { error } = await supabase.rpc(kind === 'delete' ? 'app_delete' : 'app_withdraw', { aid: a.id })
    if (error) return fail(error)
    poke(); load()
  }
  if (edit) return <Editor app={edit === 'new' ? null : edit} onDone={() => { setEdit(null); load() }} />
  if (!list) return <div className="muted small">Loading…</div>
  return (
    <>
      <div className="row between"><p className="hint grow">Build an app, submit it, and once staff approve it any group can add it.</p><button className="primary" onClick={() => setEdit('new')}><Icon name="plus" size={14} /> New app</button></div>
      {!list.length && <div className="app-empty"><Icon name="code" size={28} /><b>You have not built an app yet</b><span className="muted small">Read the docs for what an app needs, then start one.</span></div>}
      {list.map((a) => (
        <article className="app-mine" key={a.id} onContextMenu={(e) => openContext(e, [
          (a.status === 'draft' || a.status === 'rejected') && { label: 'Edit', icon: 'pencil', onClick: () => setEdit(a) },
          (a.status === 'pending' || a.status === 'approved') && { label: 'Withdraw', icon: 'x', onClick: () => act(a, 'withdraw') },
          { label: 'Review history', icon: 'clock', onClick: () => showHistory(a) },
          'sep',
          { label: 'Delete app', icon: 'trash', danger: true, onClick: () => act(a, 'delete') },
        ])}>
          <AppIcon app={a} size={40} />
          <div className="app-mine-main">
            <div className="row tight"><b className="ellipsis">{a.name || 'Untitled app'}</b><span className={`app-status ${a.status}`}>{STATUS[a.status][0]}</span></div>
            <span className="muted tiny">{STATUS[a.status][1]}{a.status === 'approved' ? ` Added to ${a.installs} ${a.installs === 1 ? 'group' : 'groups'}.` : ''}</span>
            {a.review_note && <p className="app-note"><b>Staff note:</b> {a.review_note}</p>}
            {hist[a.id] !== undefined && <History rows={hist[a.id]} />}
          </div>
          <div className="row tight">
            {(a.status === 'draft' || a.status === 'rejected') && <button className="ghost small" onClick={() => setEdit(a)}>Edit</button>}
            {(a.status === 'pending' || a.status === 'approved') && <button className="ghost small" onClick={() => act(a, 'withdraw')}>Withdraw</button>}
            <button className="icon-btn" title="Review history" aria-label="Review history" aria-expanded={hist[a.id] !== undefined} onClick={() => showHistory(a)}><Icon name="clock" size={15} /></button>
            <button className="icon-btn" title="Delete app" aria-label="Delete app" onClick={() => act(a, 'delete')}><Icon name="trash" size={15} /></button>
          </div>
        </article>
      ))}
    </>
  )
}

/* ───────── Docs ───────── */
export function AppDocs() {
  return (
    <div className="app-docs">
      <h3>Building an app</h3>
      <p>An app adds things to a group. It can bring commands, pages, boards, suggestion boxes and code you write yourself, in any mix. Commands reply in the channel under the app's own name. A page is a page of text, like a handbook. A board is a set of columns with cards that members add and move, like tasks or a to-do list. A suggestion box lets members post ideas and vote, and people who manage the group mark them planned, done or declined.</p>
      <h4>How it works</h4>
      <ol>
        <li>Open My apps and choose New app. Fill in the details and add one or more commands.</li>
        <li>The checklist at the bottom shows what is still missing. Submit for review when it is clear.</li>
        <li>Staff check it against the requirements below. You see the result, and a note if it needs changes, in My apps.</li>
        <li>Once approved it appears in the library. Founders and people who can customise a group add it from the library or from the group's settings.</li>
      </ol>
      <h4>Code apps</h4>
      <p>A code part is one file of HTML, CSS and JavaScript. It opens in a frame inside Nook and gets a toolkit called <code>nook</code>. Use "Test it" in the editor to try it before you submit.</p>
      <ul>
        <li><code>nook.ready(callback)</code> runs once the app knows who is using it. <code>nook.user</code> has <code>id</code> and <code>name</code>, <code>nook.group</code> has <code>id</code> and <code>name</code>, and <code>nook.isManager</code> says whether they can manage the group. Use it to decide what to show. It is not security.</li>
        <li><b>Private things</b> (tickets, applications, appeals, reports) go in <code>nook.records</code>. <code>add(kind, data)</code> and <code>list(kind)</code>: a member gets only their own, a manager gets all. <code>update(id, data)</code> is for the person who made it, <code>reply(id, reply)</code> and <code>note(id, internal)</code> are for managers, and members never receive notes. <code>remove(id)</code> deletes. Needs "Keep private records".</li>
        <li><b>Settings</b>: <code>nook.settings.get</code>, <code>set</code>, <code>delete</code> and <code>list</code>. Everyone reads them; only managers can change them. Needs "Save group data".</li>
        <li><code>nook.storage.get(key)</code>, <code>set(key, value)</code>, <code>delete(key)</code> and <code>list()</code> keep data for the whole group. Everyone in the group can read and change every key, so never keep anything private here. Values are JSON up to 20,000 characters, 500 keys per part. Each returns a promise.</li>
        <li><code>nook.on('storage', callback)</code> runs with all the data when someone else changes it (checked every few seconds).</li>
        <li><code>nook.my.get(key)</code>, <code>set(key, value)</code>, <code>delete(key)</code> and <code>list()</code> keep private data for each person. Needs "Save personal data".</li>
        <li><code>nook.members()</code> gives the display names of people in the group. Needs "See member names".</li>
        <li><code>nook.toast(text)</code> shows a short notice and <code>nook.confirm(text)</code> asks a yes or no question. <code>alert()</code> shows a notice too. The browser's own <code>confirm()</code> and <code>prompt()</code> do nothing, so use <code>nook.confirm</code> or a form.</li>
        <li>Forms work: handle <code>submit</code> in your code. A form is never sent anywhere. Links only scroll within the app.</li>
        <li><code>localStorage</code> works but is forgotten when the app closes. Use <code>nook.storage</code> or <code>nook.my</code> to keep things.</li>
        <li>Tick the permissions your code needs in the editor. <code>nook.permissions</code> lists what this group has allowed. If you add one later, a group manager has to allow it.</li>
        <li><code>nook.post(text)</code> posts a message into the channel the person has open, up to 500 characters. The person is asked to confirm first, and it shows under your app's name with their name in front. People can post at most 10 a minute.</li>
      </ul>
      <p>The frame is locked down. Apps that create frames, embeds or peer connections are refused. It cannot make network requests, load outside scripts or images (use inline data: images), open windows, download files, send forms anywhere or see anything about the person's account. Every submission is checked automatically and then read by staff. The editor shows you the same check, so fix what it finds before you submit. Password boxes, redirects, preconnects, rewriting the page, tracking or mining services, private information in shared storage and settings guarded only by nook.isManager cannot be submitted.</p>
      <button className="ghost small" onClick={() => navigator.clipboard.writeText(TOOLKIT_GUIDE).then(() => notify('Toolkit guide copied.'), () => notify('Could not copy.', 'error'))}><Icon name="copy" size={14} /> Copy toolkit guide for an AI assistant</button>
      <p>"Test it" watches the app as it runs and lists errors, refused calls and anything private going into shared storage. Unsaved work is kept on your device. When five different people who use an app report it, it is paused until staff have looked.</p>
      <h4>Requirements</h4>
      <ul>
        <li>Name {LIMITS.name[0]} to {LIMITS.name[1]} characters. It cannot include Nook, official, staff, admin or support, and cannot copy another app or person.</li>
        <li>Tagline {LIMITS.tagline[0]} to {LIMITS.tagline[1]} characters. The description is {LIMITS.description[0]} to {LIMITS.description[1]} characters and says plainly what the app does.</li>
        <li>At least one command or part. Up to {LIMITS.commands} commands and up to {LIMITS.modules} parts.</li>
        <li>Code parts hold {LIMITS.code[0].toLocaleString()} to {LIMITS.code[1].toLocaleString()} characters. Nothing may try to collect personal data, mine, or hide what it does.</li>
        <li>Parts have a title of {LIMITS.modTitle[0]} to {LIMITS.modTitle[1]} characters. Boards have {LIMITS.columns[0]} to {LIMITS.columns[1]} columns. Pages hold {LIMITS.page[0]} to {LIMITS.page[1]} characters, no pings, https links only.</li>
        <li>Commands: names are {LIMITS.cmdName[0]} to {LIMITS.cmdName[1]} lowercase letters, numbers, - or _. Names Nook already uses (such as /poll or /embed) are taken.</li>
        <li>Each command has a description of {LIMITS.cmdDesc[0]} to {LIMITS.cmdDesc[1]} characters and a reply of up to {LIMITS.reply} characters.</li>
        <li>Replies cannot ping everyone, and links must use https.</li>
        <li>An app must do what its description says. No spam, scams, harassment, adult content, impersonation, or links to sites that ask for passwords or payment.</li>
        <li>Be honest about who runs it. Give a support link if people may need help.</li>
      </ul>
      <h4>Placeholders</h4>
      <ul>
        <li><code>{'{user}'}</code> the name of the person who ran the command</li>
        <li><code>{'{args}'}</code> what they typed after the command (the @ sign is removed)</li>
        <li><code>{'{group}'}</code> and <code>{'{channel}'}</code> the group and channel it was used in</li>
      </ul>
      <h4>Changing an app</h4>
      <p>An approved app cannot be edited while it is live. Withdraw it, change it, and submit it again. While it is withdrawn it stops working in every group. Staff can suspend an app that breaks the rules.</p>
    </div>
  )
}

/* ───────── The window ───────── */
export default function AppLibrary({ group, initial = 'browse', onClose }) {
  const [tab, setTab] = useState(initial)
  const [manageable, setManageable] = useState(null)
  useEffect(() => {
    if (group) return
    let live = true
    supabase.rpc('app_my_groups').then(({ data }) => { if (live) setManageable(data || []) })
    return () => { live = false }
  }, [group])
  return (
    <Modal title={group ? `Apps for ${group.name}` : 'App Library'} onClose={onClose} wide>
      <div className="tabs app-tabs" role="tablist">
        {[['browse', 'Browse'], ['mine', 'My apps'], ['docs', 'Build an app']].map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}
      </div>
      <div className="app-body">
        {tab === 'browse' && <Browse group={group} manageable={manageable} />}
        {tab === 'mine' && <Mine />}
        {tab === 'docs' && <AppDocs />}
      </div>
    </Modal>
  )
}

/* The panel in group settings: what is installed, and a way to add more. */
export function GroupApps({ group }) {
  const [list, setList] = useState(null)
  const [lib, setLib] = useState(false)
  const [info, setInfo] = useState(null)
  async function allow(a) {
    const { error } = await supabase.rpc('app_allow', { gid: group.id, aid: a.id })
    if (error) return fail(error)
    poke()
  }
  const load = useCallback(() => { supabase.rpc('group_apps', { gid: group.id }).then(({ data, error }) => { if (error) { fail(error); setList([]) } else setList(data || []) }) }, [group.id])
  useEffect(() => { load(); window.addEventListener('nook:apps', load); return () => window.removeEventListener('nook:apps', load) }, [load])
  async function remove(a) {
    if (!(await confirmDialog({ title: `Remove ${a.name}?`, body: 'Its commands stop working here. Messages it already sent stay.', confirmLabel: 'Remove', danger: true }))) return
    const { error } = await supabase.rpc('app_uninstall', { gid: group.id, aid: a.id })
    if (error) return fail(error)
    poke()
  }
  if (!list) return <div className="muted small">Loading…</div>
  return (
    <>
      <div className="row between"><div className="section">Apps</div><button className="primary small" onClick={() => setLib(true)}><Icon name="plus" size={14} /> Add apps</button></div>
      <p className="hint">App parts open from the group sidebar, and commands work by typing / in a channel. Drag a part into any category to move it.</p>
      {!list.length && <div className="app-empty"><Icon name="grid" size={28} /><b>No apps yet</b><span className="muted small">Browse the library for rules, server info, games and more.</span></div>}
      {list.map((a) => (
        <article className="app-mine" key={a.id}>
          <AppIcon app={a} size={40} />
          <div className="app-mine-main"><b className="ellipsis">{a.name}</b><span className="muted tiny">{[...(a.modules || []).map((m) => m.title), ...(a.commands || []).map((c) => `/${c.name}`)].join('  ·  ')}</span>
            {(a.permissions || []).length > 0 && <span className="muted tiny">Can: {a.permissions.filter((p) => (a.granted || []).includes(p)).map(permLabel).join(', ').toLowerCase() || 'nothing yet'}</span>}
          </div>
          {(a.permissions || []).some((p) => !(a.granted || []).includes(p)) && <button className="primary small" onClick={() => allow(a)} title={`Also allow: ${a.permissions.filter((p) => !(a.granted || []).includes(p)).map(permLabel).join(', ')}`}>Allow new permissions</button>}
          <button className="icon-btn" title="About this app" aria-label={`About ${a.name}`} onClick={() => setInfo(a)}><Icon name="info" size={16} /></button>
          <button className="ghost small danger" onClick={() => remove(a)}>Remove</button>
        </article>
      ))}
      {lib && <AppLibrary group={group} onClose={() => { setLib(false); load() }} />}
      {info && <AppInfo app={info} onClose={() => setInfo(null)} />}
    </>
  )
}

/* The staff review queue. */
const CHECKS = [
  ['does', 'It does what the description says'],
  ['perms', 'It asks only for what it uses'],
  ['code', 'I read the code, commands and pages'],
  ['safe', 'No scams, data collecting, impersonation or harmful content'],
]
const REASONS = ['The description does not explain what the app does.', 'It asks for permissions it does not use.', 'It does not work when tested.', 'It asks people for passwords, codes or payment details.', 'The content is not suitable for Nook.']

function partsText(x) {
  return new Map([...(x?.modules || []).map((m) => [`Part "${m.title}"`, JSON.stringify(m)]), ...(x?.commands || []).map((c) => [`Command /${c.name}`, JSON.stringify(c)])])
}
function changes(a, old) {
  if (!old) return null
  const now = partsText(a); const before = partsText(old); const out = []
  if (old.name !== a.name) out.push(`Name was "${old.name}"`)
  if (old.description !== a.description) out.push('Description changed')
  for (const [k, v] of now) { if (!before.has(k)) out.push(`${k} is new`); else if (before.get(k) !== v) out.push(`${k} changed`) }
  for (const k of before.keys()) if (!now.has(k)) out.push(`${k} was removed`)
  for (const p of a.permissions || []) if (!(old.permissions || []).includes(p)) out.push(`Now also asks to: ${permLabel(p).toLowerCase()}`)
  return out
}

function TestParts({ modules }) {
  const mem = useMemo(() => ({ data: {} }), [])
  const [log, setLog] = useState([])
  const say = useCallback((line) => setLog((l) => [...l.slice(-5), line]), [])
  const api = useMemo(() => watched({
    ...testData(mem, { id: 'test', name: 'Alex', manager: true }),
    list: async () => ({ ...mem.data }), set: async (k, v) => { mem.data[k] = v }, del: async (k) => { delete mem.data[k] },
    post: async (t) => say(`Would post: ${String(t).slice(0, 500)}`), ...testExtras(mem, say),
  }, null, (_kind, text) => say(`Warning: ${text}`)), [mem, say])
  return (
    <div className="app-test">
      <span className="muted tiny">Sandbox run with made-up data. Nothing is saved or posted.</span>
      {modules.filter((m) => m.type === 'code').map((m, i) => <div key={i} className="app-test-one"><b className="small">{m.title}</b><CodeFrame code={m.code} poll={false} height={300} ctx={{ user: { id: 'test', name: 'Alex' }, group: { id: 'test', name: 'Test group' }, isManager: true, channel: 'test' }} api={api} onProblem={(t) => say(`${m.title}: ${t}`)} /></div>)}
      {log.map((l, i) => <span key={i} className="muted tiny">{l}</span>)}
    </div>
  )
}

function ReviewCard({ a, onDone }) {
  const [note, setNote] = useState('')
  const [ticked, setTicked] = useState([])
  const [busy, setBusy] = useState(false)
  const [test, setTest] = useState(false)
  const [history, setHistory] = useState(undefined)
  const own = useScan(a.scan ? null : a)
  const scan = a.scan || own
  const hasCode = (a.modules || []).some((m) => m.type === 'code')
  useEffect(() => {
    let live = true
    supabase.rpc('admin_app_history', { aid: a.id }).then(({ data, error }) => { if (live) setHistory(error ? [] : data || []) })
    return () => { live = false }
  }, [a.id])
  const diff = useMemo(() => changes(a, (history || []).find((h) => h.action === 'approved')?.snapshot), [a, history])

  // Scans the last approved version too, so what this update introduced stands out.
  const before = useMemo(() => (history || []).find((h) => h.action === 'approved')?.snapshot || null, [history])
  const old = useScan(before)
  const known = useMemo(() => new Set((old?.findings || []).map((x) => `${x.part}|${x.title}`)), [old])
  async function decide(decision) {
    const text = note.trim()
    if (decision !== 'approve' && !text) return notify('Write a note so the owner knows why.', 'error')
    if (decision === 'approve' && scan?.level === 'critical' && !(await confirmDialog({ title: 'Approve despite serious findings?', body: `The automatic check found: ${scan.findings.filter((f) => f.level === 'critical').map((f) => f.title.toLowerCase()).join(', ')}.`, confirmLabel: 'Approve anyway', danger: true, careful: true }))) return
    setBusy(true)
    const { error } = decision === 'approve'
      ? await supabase.rpc('admin_app_approve', { aid: a.id, seen: a.submitted_at, note: text || null })
      : await supabase.rpc('admin_app_review', { aid: a.id, decision, note: text })
    setBusy(false)
    if (error) return fail(error)
    notify(decision === 'approve' ? 'Approved.' : decision === 'reject' ? 'Sent back with your note.' : 'Suspended.')
    onDone()
  }

  return (
    <article className="adm-card app-review">
      <header className="row tight"><AppIcon app={a} size={32} /><strong>{a.name}</strong><span className="muted small">by {a.owner_name} (@{a.owner_username})</span><span className="app-tag">{categoryLabel(a.category)}</span></header>
      <p className="small">{a.tagline}</p>
      <p className="muted small app-desc">{a.description}</p>
      <PermissionList ids={a.permissions} />
      {a.problems?.length > 0 && <p className="adm-warn">Fails checks: {a.problems.join(' ')}</p>}
      <AutoCheck result={scan} isNew={old && ((x) => !known.has(`${x.part}|${x.title}`))} onNote={a.status !== 'rejected' ? () => setNote((n) => [n, noteFrom(scan)].filter(Boolean).join(' ').slice(0, 500)) : null} />
      {diff && <div className="app-flags calm"><b className="small">Since the last approval</b>{diff.length ? <ul>{diff.map((d) => <li key={d}>{d}</li>)}</ul> : <span className="muted small">Nothing changed.</span>}</div>}
      {(a.modules || []).map((m, i) => (
        <details className="app-part-view" key={i}>
          <summary><b>{m.title}</b> <span className="muted small">{moduleLabel(m.type)}</span></summary>
          {m.type === 'code' ? <pre className="app-source" tabIndex={0}>{m.code}</pre> : m.type === 'page' ? <p className="small app-desc">{m.content}</p> : m.type === 'board' ? <p className="small muted">Columns: {(m.columns || []).join(', ')}</p> : <p className="small muted">A suggestion box.</p>}
        </details>
      ))}
      {(a.commands || []).length > 0 && <ul className="app-cmds">{a.commands.map((c) => <li key={c.name}><b>/{c.name}</b><span className="muted small">{c.description}</span><span className="app-reply">{c.reply}</span></li>)}</ul>}
      {(a.website || a.support) && <p className="tiny muted app-desc">{a.website && <>Website: {a.website} </>}{a.support && <>Support: {a.support}</>}</p>}
      {hasCode && <button type="button" className="ghost small" onClick={() => setTest((t) => !t)}>{test ? 'Stop test' : 'Test in sandbox'}</button>}
      {test && <TestParts modules={a.modules} />}
      <details className="app-part-view"><summary><b>Review history</b></summary><History rows={history} /></details>
      {a.status !== 'approved' && a.status !== 'rejected' && (
        <fieldset className="app-checks"><legend className="small">Check before approving</legend>
          {CHECKS.map(([id, label]) => <label key={id}><input type="checkbox" checked={ticked.includes(id)} onChange={(e) => setTicked((t) => (e.target.checked ? [...t, id] : t.filter((x) => x !== id)))} /> {label}</label>)}
        </fieldset>
      )}
      {a.status !== 'rejected' && (
        <>
          {a.status === 'pending' && <select value="" aria-label="Use a common reason" onChange={(e) => e.target.value && setNote((n) => (n ? `${n} ${e.target.value}` : e.target.value).slice(0, 500))}><option value="">Add a common reason…</option>{REASONS.map((r) => <option key={r} value={r}>{r}</option>)}</select>}
          <textarea rows={2} maxLength={500} placeholder="Note for the owner (needed to send back or suspend)" aria-label="Note for the owner" value={note} onChange={(e) => setNote(e.target.value)} />
        </>
      )}
      <div className="row tight">
        {(a.status === 'pending' || a.status === 'suspended') && <button className="primary small" disabled={busy || a.problems?.length > 0 || ticked.length < CHECKS.length || !scan} onClick={() => decide('approve')}>Approve</button>}
        {a.status === 'pending' && <button className="ghost small" disabled={busy} onClick={() => decide('reject')}>Send back</button>}
        {a.status === 'approved' && <button className="ghost small danger" disabled={busy} onClick={() => decide('suspend')}>Suspend</button>}
      </div>
    </article>
  )
}

function Reports({ rows, onDone }) {
  async function close(r) {
    const { error } = await supabase.rpc('admin_app_report_close', { rid: r.id })
    if (error) return fail(error)
    onDone()
  }
  if (!rows.length) return <div className="muted small adm-empty">No open reports.</div>
  return rows.map((r) => (
    <article className="adm-card" key={r.id}>
      <header className="row tight"><strong>{r.app_name}</strong><span className="muted tiny">{r.reporter_name} · {when(r.at)}</span></header>
      <p className="small app-desc">{r.reason}</p>
      <div className="row tight"><button className="ghost small" onClick={() => close(r)}>Mark as dealt with</button></div>
    </article>
  ))
}

export function AdminApps() {
  const [st, setSt] = useState('pending')
  const [rows, setRows] = useState(null)
  const [reports, setReports] = useState([])
  const load = useCallback(() => {
    supabase.rpc('admin_app_reports').then(({ data, error }) => setReports(error ? [] : data || []))
    if (st === 'reports') return
    setRows(null)
    supabase.rpc('admin_app_queue', { st }).then(async ({ data, error }) => {
      if (error) { fail(error); return setRows([]) }
      // Check everything waiting, and put what needs the most care at the top.
      const list = await Promise.all((data || []).map(async (a) => ({ ...a, scan: await scanApp(a).catch(() => null) })))
      setRows(list.sort((x, y) => (y.scan?.score || 0) - (x.scan?.score || 0)))
    })
  }, [st])
  useEffect(() => { load() }, [load])
  return (
    <>
      <div className="app-cats">{[['pending', 'In review'], ['approved', 'Approved'], ['rejected', 'Sent back'], ['suspended', 'Suspended'], ['reports', `Reports${reports.length ? ` (${reports.length})` : ''}`]].map(([id, l]) => <button key={id} className={st === id ? 'on' : ''} onClick={() => setSt(id)}>{l}</button>)}</div>
      {st === 'reports' ? <Reports rows={reports} onDone={load} />
        : !rows ? <div className="muted tiny">Loading…</div> : !rows.length ? <div className="muted small adm-empty">Nothing here.</div> : rows.map((a) => <ReviewCard key={`${a.id}-${a.submitted_at}`} a={a} onDone={load} />)}
    </>
  )
}

/* What an app is, who made it, what it may do, and a way to report it. */
export function AppInfo({ app, onClose }) {
  const asks = app.permissions || []
  return (
    <Modal title={app.name} onClose={onClose}>
      <div className="app-info">
        <div className="row tight"><AppIcon app={app} size={48} /><div className="app-mine-main"><b>{app.name}</b><span className="muted tiny">by {app.owner_name || 'unknown'}</span></div></div>
        <p className="app-desc small">{app.description || app.tagline}</p>
        <PermissionList ids={asks} />
        <div className="modal-foot"><button type="button" className="ghost danger" onClick={() => reportApp(app)}>Report app</button><button type="button" className="primary" onClick={onClose}>Done</button></div>
      </div>
    </Modal>
  )
}
