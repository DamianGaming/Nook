import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { notify, confirmDialog, dialogOpen } from '../dialog.jsx'
import Icon from './Icon.jsx'
import CodeFrame from './CodeFrame.jsx'
import { openContext } from '../contextmenu.jsx'
import { moduleLabel, MODULE_TYPES, permLabel } from '../apps.js'

const fail = (e) => notify(e.message, 'error')
const STATUSES = [['open', 'Open'], ['planned', 'Planned'], ['done', 'Done'], ['declined', 'Declined']]
export const moduleIcon = (t) => (MODULE_TYPES.find((m) => m[0] === t) || [0, 0, 'grid'])[2]

function AddItem({ placeholder, bodyLabel, onAdd }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [open, setOpen] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (!title.trim()) return
    await onAdd(title.trim(), body.trim())
    setTitle(''); setBody(''); setOpen(false)
  }
  if (!open) return <button className="ghost small" onClick={() => setOpen(true)}><Icon name="plus" size={14} /> {placeholder}</button>
  return (
    <form className="app-add" onSubmit={submit}>
      <input autoFocus value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Title" />
      <textarea rows={2} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} placeholder={bodyLabel} aria-label={bodyLabel} />
      <div className="row tight"><button className="primary small" type="submit" disabled={!title.trim()}>Add</button><button className="ghost small" type="button" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  )
}

function Board({ data, act, add }) {
  const cols = data.def.columns || []
  return (
    <div className="app-board">
      {cols.map((c) => {
        const items = data.items.filter((i) => i.col === c)
        return (
          <section className="app-col" key={c} aria-label={c}>
            <header><b>{c}</b><span className="muted tiny">{items.length}</span></header>
            {items.map((i) => (
              <article className="app-cardi" key={i.id} onContextMenu={(e) => openContext(e, [
                ...cols.filter((x) => x !== i.col).map((x) => ({ label: `Move to ${x}`, icon: 'chevright', onClick: () => act(() => supabase.rpc('app_item_move', { iid: i.id, c: x })) })),
                { label: 'Copy title', icon: 'copy', onClick: () => navigator.clipboard?.writeText(i.title).then(() => notify('Copied.'), () => {}) },
                (i.by === data.me || data.manage) && 'sep',
                (i.by === data.me || data.manage) && { label: 'Delete', icon: 'trash', danger: true, onClick: () => act(() => supabase.rpc('app_item_delete', { iid: i.id }), `Delete "${i.title}"?`) },
              ])}>
                <b>{i.title}</b>
                {i.body && <p className="muted small">{i.body}</p>}
                <footer>
                  <span className="muted tiny ellipsis">{i.by_name}</span>
                  <select value={i.col} aria-label={`Move ${i.title}`} onChange={(e) => act(() => supabase.rpc('app_item_move', { iid: i.id, c: e.target.value }))}>{cols.map((x) => <option key={x}>{x}</option>)}</select>
                  {(i.by === data.me || data.manage) && <button className="icon-btn" title="Delete" aria-label={`Delete ${i.title}`} onClick={() => act(() => supabase.rpc('app_item_delete', { iid: i.id }), `Delete "${i.title}"?`)}><Icon name="trash" size={13} /></button>}
                </footer>
              </article>
            ))}
            {c === cols[0] && <AddItem placeholder="Add a card" bodyLabel="Details (optional)" onAdd={(t, b) => add(t, b, c)} />}
          </section>
        )
      })}
    </div>
  )
}

function Suggestions({ data, act, add }) {
  const [filter, setFilter] = useState('open')
  const list = data.items.filter((i) => (filter === 'all' ? true : i.col === filter)).sort((a, b) => b.votes - a.votes || new Date(b.at) - new Date(a.at))
  return (
    <>
      <div className="app-cats">{[['open', 'Open'], ['planned', 'Planned'], ['done', 'Done'], ['declined', 'Declined'], ['all', 'All']].map(([id, l]) => <button key={id} className={filter === id ? 'on' : ''} onClick={() => setFilter(id)}>{l}</button>)}</div>
      <AddItem placeholder="Make a suggestion" bodyLabel="Tell people more (optional)" onAdd={(t, b) => add(t, b)} />
      {!list.length && <div className="app-empty"><Icon name="like" size={26} /><b>Nothing here yet</b><span className="muted small">Be the first to suggest something.</span></div>}
      {list.map((i) => (
        <article className="app-sug" key={i.id} onContextMenu={(e) => openContext(e, [
          { label: i.voted ? 'Remove your vote' : 'Vote for this', icon: 'chevup', onClick: () => act(() => supabase.rpc('app_item_vote', { iid: i.id })) },
          ...(data.manage ? STATUSES.filter(([id]) => id !== i.col).map(([id, l]) => ({ label: `Mark ${l.toLowerCase()}`, icon: 'check', onClick: () => act(() => supabase.rpc('app_item_move', { iid: i.id, c: id })) })) : []),
          { label: 'Copy title', icon: 'copy', onClick: () => navigator.clipboard?.writeText(i.title).then(() => notify('Copied.'), () => {}) },
          (i.by === data.me || data.manage) && 'sep',
          (i.by === data.me || data.manage) && { label: 'Delete', icon: 'trash', danger: true, onClick: () => act(() => supabase.rpc('app_item_delete', { iid: i.id }), `Delete "${i.title}"?`) },
        ])}>
          <button className={`app-vote ${i.voted ? 'on' : ''}`} aria-pressed={i.voted} aria-label={`${i.voted ? 'Remove your vote from' : 'Vote for'} ${i.title}`} onClick={() => act(() => supabase.rpc('app_item_vote', { iid: i.id }))}>
            <Icon name="chevup" size={14} /><b>{i.votes}</b>
          </button>
          <div className="app-sug-main">
            <div className="row tight"><b>{i.title}</b>{i.col !== 'open' && <span className={`app-status ${i.col === 'done' ? 'approved' : i.col === 'declined' ? 'rejected' : 'pending'}`}>{STATUSES.find((s) => s[0] === i.col)?.[1]}</span>}</div>
            {i.body && <p className="muted small">{i.body}</p>}
            <span className="muted tiny">{i.by_name}</span>
          </div>
          <div className="row tight">
            {data.manage && <select value={i.col} aria-label={`Status of ${i.title}`} onChange={(e) => act(() => supabase.rpc('app_item_move', { iid: i.id, c: e.target.value }))}>{STATUSES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>}
            {(i.by === data.me || data.manage) && <button className="icon-btn" title="Delete" aria-label={`Delete ${i.title}`} onClick={() => act(() => supabase.rpc('app_item_delete', { iid: i.id }), `Delete "${i.title}"?`)}><Icon name="trash" size={14} /></button>}
          </div>
        </article>
      ))}
    </>
  )
}

/* The bridge for a code part. Every call is checked again by the database, including permissions. */
function liveApi({ group, app, part, channelId, asking }) {
  const ids = { gid: group.id, aid: app.id, mkey: part.key }
  const call = async (fn, extra) => { const { data, error } = await supabase.rpc(fn, { ...ids, ...extra }); if (error) throw error; return data }
  const has = (p) => (app.permissions || []).includes(p) && (app.granted || []).includes(p)
  return {
    // Without the permission there is simply no shared data to show; writing still reports the refusal.
    list: async () => (has('storage') ? (await call('app_kv_list')) || {} : {}),
    set: (key, val) => call('app_kv_set', { key, val }),
    del: (key) => call('app_kv_delete', { key }),
    myList: async () => (await call('app_my_list')) || {},
    mySet: (key, val) => call('app_my_set', { key, val }),
    recList: async () => (await call('app_rec_list')) || [],
    recAdd: (kind, data) => call('app_rec_add', { kind, data }),
    recUpdate: (rid, patch) => call('app_rec_update', { rid, data: patch.data ?? null, reply: patch.reply ?? null, internal: patch.internal ?? null }),
    recDelete: (rid) => call('app_rec_delete', { rid }),
    cfgList: async () => (has('storage') ? (await call('app_cfg_list')) || {} : {}),
    cfgSet: (key, val) => call('app_cfg_set', { key, val }),
    members: async () => (await call('app_members')) || [],
    toast: (text) => notify(`${app.name}: ${text}`),
    confirm: (text) => (dialogOpen() ? false : confirmDialog({ title: `${app.name} asks`, body: text, confirmLabel: 'Yes', careful: true })),
    post: async (text) => {
      if (!has('post')) throw new Error('This app has not been given permission to post messages')
      if (!channelId) throw new Error('Open a channel first, then use this app')
      if (asking.current || dialogOpen()) throw new Error('A post is already waiting for an answer')
      // What is shown is exactly what is sent.
      const message = String(text).replace(/@/g, '').trim()
      if (!message) throw new Error('Nothing to post')
      if (message.length > 500) throw new Error('A post can be up to 500 characters')
      asking.current = true
      // Nothing goes out under your name without a click from you.
      const yes = await confirmDialog({ title: `Post as ${app.name}?`, body: `Your name will be shown with this message:\n\n${message}`, confirmLabel: 'Post', careful: true })
      asking.current = false
      if (!yes) throw new Error('Not posted')
      await call('app_post', { channel: channelId, txt: message })
    },
  }
}

/* One part of an installed app (a board, a suggestion box, a page or a code app), shown where the chat is. */
export default function AppScreen({ group, app, part, channelId, onClose, onMenu, onInfo, onAllow, canManage, menuItems }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState('')
  const [who, setWho] = useState(null)
  const [run, setRun] = useState(0)
  const asking = useRef(false)
  const load = useCallback(async () => {
    const { data: d, error } = await supabase.rpc('app_module_load', { gid: group.id, aid: app.id, mkey: part.key })
    if (error) { setFailed(error.message); return }
    setFailed('')
    setData(d)
  }, [group.id, app.id, part.key])
  useEffect(() => {
    if (part.type !== 'code') return
    supabase.auth.getUser().then(({ data: u }) => (u?.user ? supabase.from('profiles').select('id, username, display_name').eq('id', u.user.id).maybeSingle() : { data: null })).then(({ data: p }) => setWho(p))
  }, [part.type])
  useEffect(() => {
    load()
    if (part.type === 'page' || part.type === 'code') return undefined
    const t = setInterval(() => { if (!document.hidden) load() }, 15000)
    return () => clearInterval(t)
  }, [load, part.type])

  async function act(runIt, confirm) {
    if (confirm && !(await confirmDialog({ title: confirm, confirmLabel: 'Delete', danger: true }))) return
    const { error } = await runIt()
    if (error) return fail(error)
    load()
  }
  async function add(title, body, col) {
    const { error } = await supabase.rpc('app_item_add', { gid: group.id, aid: app.id, mkey: part.key, ttl: title, bdy: body, c: col || null })
    if (error) return fail(error)
    load()
  }
  const waiting = (app.permissions || []).filter((p) => !(app.granted || []).includes(p))
  return (
    <section className="chat app-screen" aria-label={part.title}>
      <header className="chat-head">
        <button type="button" className="icon-btn only-mobile" onClick={onMenu} aria-label="Open menu"><Icon name="menu" size={18} /></button>
        <Icon name={moduleIcon(part.type)} size={18} />
        <div className="app-screen-title"><strong className="ellipsis">{part.title}</strong><span className="muted tiny ellipsis">{moduleLabel(part.type)} from {app.name}</span></div>
        <div className="head-actions">
          {part.type === 'code' && <button type="button" className="icon-btn" title="Restart app" aria-label="Restart app" onClick={() => setRun((n) => n + 1)}><Icon name="refresh" size={16} /></button>}
          <button type="button" className="icon-btn" title="About this app" aria-label="About this app" onClick={onInfo}><Icon name="info" size={17} /></button>
          {menuItems && <button type="button" className="icon-btn" title="More" aria-label="More" aria-haspopup="menu" onClick={(e) => openContext(e, menuItems())}><Icon name="more" size={17} /></button>}
          <button type="button" className="icon-btn" title="Close app" aria-label="Close app" onClick={onClose}><Icon name="x" size={17} /></button>
        </div>
      </header>
      {group.frozen_at && <div className="restrict danger" role="alert"><Icon name="lock" size={15} /><span><b>This group is frozen by Nook staff.</b> Apps can be viewed but not changed.</span></div>}
      {waiting.length > 0 && (
        <div className="restrict" role="status"><Icon name="shield" size={15} />
          <span>This app now also asks to: {waiting.map(permLabel).join(', ').toLowerCase()}. {canManage ? '' : 'A group manager can allow it.'}</span>
          {canManage && <button type="button" className="primary small" onClick={onAllow}>Allow</button>}
        </div>
      )}
      <div className={`app-screen-body ${part.type === 'code' ? 'fill' : ''}`}>
        <div className={part.type === 'code' ? 'app-fill' : `app-column ${part.type === 'board' ? 'wide' : ''}`}>
          {failed ? <div className="app-empty"><Icon name="info" size={26} /><b>This app is not available</b><span className="muted small">{failed}</span></div>
            : !data ? <div className="muted small">Loading…</div>
              : part.type === 'code' ? (
                who ? <CodeFrame key={run} code={data.def.code} height="100%" ctx={{ user: { id: who.id, name: who.display_name || who.username }, group: { id: group.id, name: group.name }, isManager: Boolean(data.manage), channel: channelId || null, permissions: (app.permissions || []).filter((p) => (app.granted || []).includes(p)) }} api={liveApi({ group, app, part, channelId, asking })} /> : <div className="muted small">Starting…</div>
              ) : part.type === 'page' ? <div className="app-page">{data.def.content}</div>
                : part.type === 'board' ? <Board data={data} act={act} add={add} /> : <Suggestions data={data} act={act} add={add} />}
        </div>
      </div>
    </section>
  )
}
