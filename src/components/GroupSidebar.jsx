import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import ChanIcon from './ChanIcon.jsx'
import Icon from './Icon.jsx'
import { confirmDialog, notify } from '../dialog.jsx'
import { openContext } from '../contextmenu.jsx'
import { isMissingDb } from '../dbErrors.js'
import { moduleIcon } from './AppModule.jsx'
import { appItems } from '../useGroupApps.js'

// The channel list of a group. The founder can drag channels and categories around, and create, rename
// and delete them right here. Everyone else just sees the list.

const KINDS = [['text', 'Text channel', 'hash', 'Everyone can chat.'], ['announcement', 'Announcement channel', 'megaphone', 'One-way: everyone reads, only people with the Announcements power post.'], ['forum', 'Forum', 'list', 'Members start posts, each its own conversation.']]
const clean = (v) => v.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 30)

// Channels and placed app parts share the same positions, so either can sit anywhere in a category.
function build(detail, items) {
  const chans = detail.channels.filter((ch) => !ch.parent_id).map((c) => ({ ...c, kind_: 'ch' }))
  const placed = items.filter((a) => a.position >= 0).map((a) => ({ ...a, kind_: 'app' }))
  const all = [...chans, ...placed].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  const known = new Set(detail.categories.map((c) => c.id))
  return {
    cats: detail.categories.map((c) => ({ ...c, items: all.filter((x) => x.category_id === c.id) })),
    loose: all.filter((x) => !x.category_id || !known.has(x.category_id)),
    tray: items.filter((a) => a.position < 0).map((a) => ({ ...a, kind_: 'app' })),
  }
}

function Count({ n }) {
  if (!n) return null
  return <span className="count">{n > 99 ? '99+' : n}</span>
}

function InlineName({ initial = '', placeholder, onSubmit, onCancel, format = (v) => v, max = 30, icon, extra }) {
  const [v, setV] = useState(initial)
  const ref = useRef(null)
  const done = useRef(false)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  const finish = (ok) => {
    if (done.current) return
    done.current = true
    if (ok && v.trim() && v.trim() !== initial) onSubmit(v.trim())
    else onCancel()
  }
  return (
    <div className="inline-edit">
      {icon && <Icon name={icon} size={15} />}
      <input
        ref={ref}
        value={v}
        maxLength={max}
        placeholder={placeholder}
        onChange={(e) => setV(format(e.target.value))}
        onKeyDown={(e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false) }}
        onBlur={() => finish(true)}
        aria-label={placeholder}
      />
      {extra}
    </div>
  )
}

export default function GroupSidebar({ group, detail, channelId, unread, mentions = {}, isFounder, onPick, onChanged, onChannelSettings, apps = [], places = [], openApp, onOpenApp, onAppInfo, onAppReport, canManageApps, onAppsChanged }) {
  const [override, setOverride] = useState(null)
  const [dragging, setDragging] = useState(null) // { type, id }
  const [hover, setHover] = useState(null)       // { kind, id, pos }
  const [editing, setEditing] = useState(null)   // { type, id }
  const [adding, setAdding] = useState(null)     // { type: 'cat' } | { type: 'ch', catId }
  const [collapsed, setCollapsed] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('nook-collapsed') || '[]')) } catch { return new Set() }
  })
  const drag = useRef(null)

  useEffect(() => { setOverride(null) }, [detail, places, apps])
  const items = useMemo(() => appItems(apps, places), [apps, places])
  const layout = useMemo(() => override || build(detail, items), [override, detail, items])

  const toggle = (id) => {
    setCollapsed((cur) => {
      const next = new Set(cur)
      next.has(id) ? next.delete(id) : next.add(id)
      try { localStorage.setItem('nook-collapsed', JSON.stringify([...next])) } catch { /* private mode */ }
      return next
    })
  }

  async function commit(next, appsOnly) {
    setOverride(next)
    const cats = next.cats.map((c, i) => ({ id: c.id, position: i }))
    const rows = [
      ...next.loose.map((x, i) => ({ x, category_id: null, position: i })),
      ...next.cats.flatMap((cat) => cat.items.map((x, i) => ({ x, category_id: cat.id, position: i }))),
    ]
    const chans = rows.filter((r) => r.x.kind_ === 'ch').map((r) => ({ id: r.x.id, category_id: r.category_id, position: r.position }))
    const spots = [
      ...rows.filter((r) => r.x.kind_ === 'app').map((r) => ({ app_id: r.x.app.id, module: r.x.part.key, category_id: r.category_id, position: r.position })),
      ...next.tray.map((x) => ({ app_id: x.app.id, module: x.part.key, category_id: null, position: -1 })),
    ]
    let error = null
    if (!appsOnly) ({ error } = await supabase.rpc('reorder_layout', { gid: group.id, cats, chans }))
    if (!error && spots.length) ({ error } = await supabase.rpc('app_place_layout', { gid: group.id, items: spots }))
    if (error) { notify(isMissingDb(error.message) ? 'Run update_v94.sql in Supabase to move apps around.' : error.message, 'error'); setOverride(null); return }
    onAppsChanged?.()
    onChanged()
  }

  // Moves a channel or an app part into a category (null = above the categories), before another item or at the end.
  // dest "tray" sends an app part back to the Apps section.
  function moveItem(id, dest, beforeId) {
    const all = [...layout.loose, ...layout.cats.flatMap((c) => c.items), ...layout.tray]
    const item = all.find((c) => c.id === id)
    if (!item || id === beforeId || (dest === 'tray' && item.kind_ !== 'app')) return
    const strip = (list) => list.filter((c) => c.id !== id)
    const put = (list) => {
      const i = beforeId ? list.findIndex((c) => c.id === beforeId) : -1
      const out = [...list]
      out.splice(i < 0 ? out.length : i, 0, { ...item, category_id: dest === 'tray' ? null : dest })
      return out
    }
    commit({
      loose: dest === null ? put(strip(layout.loose)) : strip(layout.loose),
      cats: layout.cats.map((c) => ({ ...c, items: c.id === dest ? put(strip(c.items)) : strip(c.items) })),
      tray: dest === 'tray' ? put(strip(layout.tray)) : strip(layout.tray),
    }, item.kind_ === 'app' && dest === 'tray')
  }

  function moveCategory(catId, beforeId) {
    if (catId === beforeId) return
    const cat = layout.cats.find((c) => c.id === catId)
    const rest = layout.cats.filter((c) => c.id !== catId)
    const i = beforeId ? rest.findIndex((c) => c.id === beforeId) : -1
    rest.splice(i < 0 ? rest.length : i, 0, cat)
    commit({ ...layout, cats: rest })
  }

  const end = () => { drag.current = null; setDragging(null); setHover(null) }
  const half = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    return e.clientY < r.top + r.height / 2 ? 'before' : 'after'
  }
  const startDrag = (type, id) => (e) => {
    if (!isFounder) return
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
    drag.current = { type, id }
    // Let the browser take its drag image first, then fade the original.
    requestAnimationFrame(() => setDragging({ type, id }))
  }

  const movable = () => drag.current?.type === 'ch' || drag.current?.type === 'app'
  const rowDrop = (id, catId, list) => ({
    onDragOver: (e) => {
      if (!movable() || drag.current.id === id) return
      e.preventDefault()
      e.stopPropagation()
      const pos = half(e)
      if (hover?.id !== id || hover.pos !== pos) setHover({ kind: 'ch', id, pos })
    },
    onDrop: (e) => {
      if (!movable()) return
      e.preventDefault()
      e.stopPropagation()
      const pos = half(e)
      const idx = list.findIndex((x) => x.id === id)
      const before = pos === 'before' ? id : list[idx + 1]?.id || null
      const moving = drag.current.id
      end()
      moveItem(moving, catId, before)
    },
  })

  /* ---- app parts ---- */
  const appMenu = (x) => {
    const moveTo = [
      { label: 'Top of the list', onClick: () => moveItem(x.id, null, null), disabled: x.position >= 0 && !x.category_id },
      ...layout.cats.map((k) => ({ label: k.name, onClick: () => moveItem(x.id, k.id, null), disabled: x.category_id === k.id })),
      { label: 'Apps section', onClick: () => moveItem(x.id, 'tray', null), disabled: x.position < 0 },
    ]
    return [
      { label: 'Open', icon: moduleIcon(x.part.type), onClick: () => onOpenApp(x.app, x.part) },
      { label: 'About this app', icon: 'info', onClick: () => onAppInfo?.(x.app) },
      isFounder && { label: 'Move to', icon: 'chevright', children: moveTo },
      'sep',
      { label: 'Report app', icon: 'flag', onClick: () => onAppReport?.(x.app) },
      canManageApps && { label: `Remove ${x.app.name} from group`, icon: 'trash', danger: true, onClick: async () => {
        if (!(await confirmDialog({ title: `Remove ${x.app.name}?`, body: 'All of its parts and commands stop working here. Messages it already sent stay.', confirmLabel: 'Remove', danger: true }))) return
        const { error } = await supabase.rpc('app_uninstall', { gid: group.id, aid: x.app.id })
        error ? notify(error.message, 'error') : onAppsChanged?.()
      } },
    ]
  }
  const appRow = (x, catId, list) => {
    const h = hover?.kind === 'ch' && hover.id === x.id ? hover.pos : ''
    return (
      <div key={x.id} className={`ch-row ${dragging?.id === x.id ? 'lifted' : ''} ${h ? `drop-${h}` : ''}`} draggable={isFounder} onDragStart={startDrag('app', x.id)} onDragEnd={end}
        onContextMenu={(e) => openContext(e, appMenu(x))} {...rowDrop(x.id, catId, list)}>
        <button className={`row-btn ch ${openApp === x.id ? 'on' : ''}`} onClick={() => onOpenApp(x.app, x.part)} title={`${x.part.title} · ${x.app.name}`}>
          <Icon name={moduleIcon(x.part.type)} size={16} /> <span className="ellipsis">{x.part.title}</span>
        </button>
        <span className="row-tools">
          <button className="icon-btn" title="App options" aria-label={`Options for ${x.part.title}`} aria-haspopup="menu" onClick={(e) => openContext(e, appMenu(x))}><Icon name="more" size={13} /></button>
        </span>
      </div>
    )
  }
  const row = (x, catId, list) => (x.kind_ === 'app' ? appRow(x, catId, list) : channelRow(x, catId, list))

  /* ---- channels ---- */
  const channelRow = (c, catId, list) => {
    if (editing?.type === 'ch' && editing.id === c.id) {
      return (
        <InlineName key={c.id} icon="hash" initial={c.name} placeholder="channel-name" format={clean}
          onCancel={() => setEditing(null)}
          onSubmit={async (name) => {
            setEditing(null)
            const { error } = await supabase.from('channels').update({ name }).eq('id', c.id)
            error ? notify(error.message, 'error') : onChanged()
          }} />
      )
    }
    const h = hover?.kind === 'ch' && hover.id === c.id ? hover.pos : ''
    return (
      <div
        key={c.id}
        className={`ch-row ${dragging?.id === c.id ? 'lifted' : ''} ${h ? `drop-${h}` : ''}`}
        draggable={isFounder}
        onDragStart={startDrag('ch', c.id)}
        onDragEnd={end}
        onContextMenu={(e) => openContext(e, [
          { label: 'Open channel', icon: 'hash', onClick: () => onPick(c.id) },
          { label: 'Copy channel name', icon: 'copy', onClick: () => navigator.clipboard?.writeText(c.name).then(() => notify('Copied.'), () => {}) },
          { label: 'Copy channel ID', icon: 'copy', onClick: () => navigator.clipboard?.writeText(c.id).then(() => notify('Channel ID copied.'), () => {}) },
          isFounder && 'sep',
          isFounder && layout.cats.some((k) => k.id !== c.category_id) && { label: 'Move to', icon: 'chevright', children: layout.cats.filter((k) => k.id !== c.category_id).map((k) => ({ label: k.name, onClick: () => moveItem(c.id, k.id, null) })) },
          isFounder && c.category_id && { label: 'Remove from category', icon: 'x', onClick: () => moveItem(c.id, null, null) },
          isFounder && { label: 'Channel settings', icon: 'sliders', onClick: () => onChannelSettings?.(c) },
          isFounder && { label: 'Rename channel', icon: 'pencil', onClick: () => setEditing({ type: 'ch', id: c.id }) },
          isFounder && { label: 'Delete channel', icon: 'trash', danger: true, onClick: async () => {
            if (!(await confirmDialog({ title: `Delete #${c.name}?`, body: 'Its messages will be removed too.', confirmLabel: 'Delete', danger: true }))) return
            const { error } = await supabase.from('channels').delete().eq('id', c.id)
            error ? notify(error.message, 'error') : onChanged()
          } },
        ])}
        {...rowDrop(c.id, catId, list)}
      >
        <button
          className={`row-btn ch ${channelId === c.id ? 'on' : ''} ${unread[c.id] && channelId !== c.id ? 'unread' : ''} ${mentions[c.id] && channelId !== c.id ? 'mention' : ''}`}
          onClick={() => onPick(c.id)}
          onDoubleClick={() => isFounder && setEditing({ type: 'ch', id: c.id })}
        >
          <ChanIcon c={c} /> <span className="ellipsis">{c.name}</span>
          {channelId !== c.id && <Count n={unread[c.id]} />}
        </button>
        {isFounder && (
          <span className="row-tools">
            <button className="icon-btn" title="Channel settings" aria-label={`Settings for ${c.name}`} onClick={() => onChannelSettings?.(c)}><Icon name="sliders" size={13} /></button>
            <button className="icon-btn" title="Rename" aria-label={`Rename ${c.name}`} onClick={() => setEditing({ type: 'ch', id: c.id })}><Icon name="pencil" size={13} /></button>
            <button className="icon-btn danger" title="Delete" aria-label={`Delete ${c.name}`} onClick={async () => {
              if (!(await confirmDialog({ title: `Delete #${c.name}?`, body: 'Its messages will be removed too.', confirmLabel: 'Delete', danger: true }))) return
              const { error } = await supabase.from('channels').delete().eq('id', c.id)
              error ? notify(error.message, 'error') : onChanged()
            }}><Icon name="trash" size={13} /></button>
          </span>
        )}
      </div>
    )
  }

  const addChannelRow = (catId) =>
    adding?.type === 'ch' && adding.catId === catId ? (
      <InlineName key="add-ch" icon={KINDS.find((k) => k[0] === (adding.kind || 'text'))[2]} placeholder={adding.kind === 'forum' ? 'new-forum' : 'new-channel'} format={clean} onCancel={() => setAdding(null)}
        extra={<span className="kind-pick" role="radiogroup" aria-label="Channel type">{KINDS.map(([k, label, ic, hint]) => (
          <button key={k} type="button" role="radio" aria-checked={(adding.kind || 'text') === k} title={`${label}: ${hint}`} aria-label={label} className={(adding.kind || 'text') === k ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setAdding({ ...adding, kind: k })}><Icon name={ic} size={14} /></button>
        ))}</span>}
        onSubmit={async (name) => {
          const kind = adding.kind || 'text'
          setAdding(null)
          const list = catId ? layout.cats.find((c) => c.id === catId)?.items || [] : layout.loose
          const row = { group_id: group.id, category_id: catId, name, position: list.length }
          let { error } = await supabase.from('channels').insert(kind === 'text' ? row : { ...row, kind })
          if (error && kind !== 'text') error = { message: isMissingDb(error.message) ? 'Run update_v59.sql in Supabase to use announcement and forum channels.' : error.message }
          error ? notify(error.message, 'error') : onChanged()
        }} />
    ) : null

  /* ---- the "no category" section is also a drop target (drop on empty space to move a channel out) ---- */
  const looseZone = {
    onDragOver: (e) => { if (movable()) { e.preventDefault(); if (hover?.kind !== 'loose') setHover({ kind: 'loose' }) } },
    onDrop: (e) => { if (!movable()) return; e.preventDefault(); const id = drag.current.id; end(); moveItem(id, null, null) },
  }

  return (
    <div className={`side-list group-list ${isFounder ? "editable" : ""} ${dragging ? "is-dragging" : ""}`} onDragEnd={end}
      onContextMenu={(e) => { if (!isFounder || e.target.closest('.row-btn, .cat-label, .ch-row')) return; openContext(e, [{ label: 'Create channel', icon: 'hash', onClick: () => setAdding({ type: 'ch', catId: null }) }, { label: 'Create category', icon: 'plus', onClick: () => setAdding({ type: 'cat' }) }]) }}>
      {layout.loose.length > 0 || isFounder ? (
        <div className={`zone ${hover?.kind === 'loose' ? 'zone-on' : ''}`} {...looseZone}>
          {layout.loose.map((x) => row(x, null, layout.loose))}
          {addChannelRow(null)}
        </div>
      ) : null}

      {layout.cats.map((cat) => {
        const open = !collapsed.has(cat.id)
        const h = hover?.kind === 'cat' && hover.id === cat.id ? hover.pos : ''
        const into = hover?.kind === 'cat-into' && hover.id === cat.id
        return (
          <div
            key={cat.id}
            className={`cat ${dragging?.id === cat.id ? 'lifted' : ''} ${h ? `drop-${h}` : ''} ${into ? 'zone-on' : ''}`}
            onDragOver={(e) => {
              const d = drag.current
              if (!d) return
              if (d.type === 'cat' && d.id !== cat.id) {
                e.preventDefault()
                const pos = half(e)
                if (hover?.id !== cat.id || hover.pos !== pos || hover.kind !== 'cat') setHover({ kind: 'cat', id: cat.id, pos })
              } else if (d.type === 'ch' || d.type === 'app') {
                e.preventDefault()
                if (hover?.id !== cat.id || hover.kind !== 'cat-into') setHover({ kind: 'cat-into', id: cat.id })
              }
            }}
            onDrop={(e) => {
              const d = drag.current
              if (!d) return
              e.preventDefault()
              if (d.type === 'cat') {
                const pos = half(e)
                const idx = layout.cats.findIndex((x) => x.id === cat.id)
                const before = pos === 'before' ? cat.id : layout.cats[idx + 1]?.id || null
                end()
                moveCategory(d.id, before)
              } else {
                end()
                moveItem(d.id, cat.id, null)
              }
            }}
          >
            {editing?.type === 'cat' && editing.id === cat.id ? (
              <InlineName initial={cat.name} placeholder="Category name" onCancel={() => setEditing(null)}
                onSubmit={async (name) => {
                  setEditing(null)
                  const { error } = await supabase.from('categories').update({ name }).eq('id', cat.id)
                  error ? notify(error.message, 'error') : onChanged()
                }} />
            ) : (
              <div className="cat-label" draggable={isFounder} onDragStart={startDrag('cat', cat.id)} onDragEnd={end}
                onContextMenu={(e) => openContext(e, [
                  { label: open ? 'Collapse' : 'Expand', icon: 'chevron', onClick: () => toggle(cat.id) },
                  { label: 'Collapse all categories', icon: 'chevup', onClick: () => setCollapsed(new Set(layout.cats.map((k) => k.id))) },
                  { label: 'Expand all categories', icon: 'chevdown', onClick: () => setCollapsed(new Set()) },
                  { label: 'Copy category name', icon: 'copy', onClick: () => navigator.clipboard?.writeText(cat.name).then(() => notify('Copied.'), () => {}) },
                  isFounder && 'sep',
                  isFounder && { label: 'Add channel', icon: 'plus', onClick: () => { setCollapsed((cs) => { const n = new Set(cs); n.delete(cat.id); return n }); setAdding({ type: 'ch', catId: cat.id }) } },
                  isFounder && { label: 'Rename category', icon: 'pencil', onClick: () => setEditing({ type: 'cat', id: cat.id }) },
                  isFounder && { label: 'Delete category', icon: 'trash', danger: true, onClick: async () => {
                    if (!(await confirmDialog({ title: `Delete category ${cat.name}?`, body: 'Its channels stay, uncategorised.', confirmLabel: 'Delete', danger: true }))) return
                    const { error } = await supabase.from('categories').delete().eq('id', cat.id)
                    error ? notify(error.message, 'error') : onChanged()
                  } },
                ])}>
                <button className="cat-toggle" onClick={() => toggle(cat.id)} onDoubleClick={() => isFounder && setEditing({ type: 'cat', id: cat.id })} aria-expanded={open}>
                  <Icon name="chevron" size={11} className={open ? '' : 'rot'} />
                  <span className="ellipsis">{cat.name}</span>
                </button>
                {isFounder && (
                  <span className="row-tools">
                    <button className="icon-btn" title="Add channel" aria-label={`Add a channel to ${cat.name}`} onClick={() => { setCollapsed((s) => { const n = new Set(s); n.delete(cat.id); return n }); setAdding({ type: 'ch', catId: cat.id }) }}><Icon name="plus" size={13} /></button>
                    <button className="icon-btn" title="Rename" aria-label={`Rename ${cat.name}`} onClick={() => setEditing({ type: 'cat', id: cat.id })}><Icon name="pencil" size={13} /></button>
                    <button className="icon-btn danger" title="Delete" aria-label={`Delete ${cat.name}`} onClick={async () => {
                      if (!(await confirmDialog({ title: `Delete category ${cat.name}?`, body: 'Its channels stay, uncategorised.', confirmLabel: 'Delete', danger: true }))) return
                      const { error } = await supabase.from('categories').delete().eq('id', cat.id)
                      error ? notify(error.message, 'error') : onChanged()
                    }}><Icon name="trash" size={13} /></button>
                  </span>
                )}
              </div>
            )}
            {(open || adding?.catId === cat.id) && (
              <div className="cat-body">
                {cat.items.map((x) => row(x, cat.id, cat.items))}
                {addChannelRow(cat.id)}
                {isFounder && cat.items.length === 0 && !adding && <div className="cat-empty">Drop channels or apps here</div>}
              </div>
            )}
          </div>
        )
      })}

      {(layout.tray.length > 0 || (isFounder && dragging?.type === 'app')) && (
        <div className={`app-parts ${hover?.kind === 'tray' ? 'zone-on' : ''}`}
          onDragOver={(e) => { if (drag.current?.type === 'app') { e.preventDefault(); if (hover?.kind !== 'tray') setHover({ kind: 'tray' }) } }}
          onDrop={(e) => { if (drag.current?.type !== 'app') return; e.preventDefault(); const id = drag.current.id; end(); moveItem(id, 'tray', null) }}>
          <div className="cat-label-plain">Apps</div>
          {layout.tray.map((x) => appRow(x, 'tray', layout.tray))}
        </div>
      )}

      {isFounder && (
        <div className="add-row">
          {adding?.type === 'cat' ? (
            <InlineName placeholder="Category name" onCancel={() => setAdding(null)}
              onSubmit={async (name) => {
                setAdding(null)
                const { error } = await supabase.from('categories').insert({ group_id: group.id, name, position: layout.cats.length })
                error ? notify(error.message, 'error') : onChanged()
              }} />
          ) : (
            <>
              <button className="add-btn" onClick={() => setAdding({ type: 'ch', catId: null })}><Icon name="plus" size={13} /> Channel</button>
              <button className="add-btn" onClick={() => setAdding({ type: 'cat' })}><Icon name="plus" size={13} /> Category</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
