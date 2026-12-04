import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { confirmDialog, notify } from '../dialog.jsx'
import { ACCENTS } from './ColorPicker.jsx'
import Icon from './Icon.jsx'
import { DANGER_PERMS, PERM_GROUPS, PERMS } from '../perms.js'
import { isMissingDb } from '../dbErrors.js'
import { uploadMedia } from '../upload.js'

export const ROLE_PERMS = PERMS

const missing = (e) => (isMissingDb(e.message) ? 'Run update_v40.sql in Supabase first.' : e.message)

/* Loads a group's roles. Returns [roles, reload]. */
export function useRoles(groupId) {
  const [roles, setRoles] = useState([])
  const load = async () => {
    let { data, error } = await supabase.from('group_roles').select('id, name, color, perms, pickable, hoist, icon, position').eq('group_id', groupId).order('position').order('created_at')
    if (error) ({ data, error } = await supabase.from('group_roles').select('id, name, color, perms, pickable, hoist, icon').eq('group_id', groupId).order('created_at')) // before update_v82.sql
    if (error) ({ data, error } = await supabase.from('group_roles').select('id, name, color, perms, pickable, hoist').eq('group_id', groupId).order('created_at')) // before update_v57.sql
    if (error) ({ data } = await supabase.from('group_roles').select('id, name, color, perms, pickable').eq('group_id', groupId).order('created_at')) // before update_v56.sql
    setRoles(data || [])
  }
  useEffect(() => { load() }, [groupId])
  return [roles, load]
}

// Starting points, so a good role takes one click instead of ticking boxes.
export const ROLE_PRESETS = [
  ['Helper', '#4fd1c5', ['invites'], 'Can make invites'],
  ['Moderator', '#ff8fb1', ['messages', 'pin', 'purge', 'history', 'members', 'timeout', 'invites'], 'Keeps chats tidy, times people out, removes people'],
  ['Announcer', '#8fd3ff', ['announce', 'pin', 'events'], 'Posts announcements and runs events'],
  ['Admin', '#f5c542', ['channels', 'messages', 'emoji', 'invites', 'members', 'customize', 'pin', 'purge', 'history', 'timeout', 'events', 'webhooks', 'bots', 'announce', 'forum', 'music', 'audit', 'insights', 'automod'], 'Everything except owning the group'],
  ['Member', '#7c8cff', [], 'Just a colour, no powers'],
]

// A role icon is either one of our drawn icons or a small picture the group uploaded.
export const isPictureIcon = (icon) => typeof icon === 'string' && icon.startsWith('https://')
export function RoleIcon({ icon, size = 14 }) {
  if (isPictureIcon(icon)) return <img className="role-img" src={icon} alt="" width={size} height={size} loading="lazy" decoding="async" draggable="false" />
  return null // roles have no built-in icons; only pictures a group uploads
}

export function RoleDot({ color, size = 10, icon }) {
  if (icon) return <span className="role-ico" style={{ color }} aria-hidden="true"><RoleIcon icon={icon} size={Math.round(size * 1.25)} /></span>
  return <span className="role-dot" style={{ background: color, width: size, height: size }} aria-hidden="true" />
}

/* The powers, in three groups, each with an all/none shortcut. Used for roles and for one person. */
export function PermEditor({ value, onToggle, onSetGroup }) {
  return (
    <div className="perm-groups">
      {PERM_GROUPS.map((g) => {
        const on = g.items.filter((i) => value.includes(i[0])).length
        const all = on === g.items.length
        return (
          <section key={g.id} className="perm-group">
            <header><strong>{g.title}</strong><span className="muted tiny">{on} of {g.items.length}</span>
              {onSetGroup && g.id !== 'admin' && <button type="button" className="link-btn" onClick={() => onSetGroup(g.items.map((i) => i[0]), !all)}>{all ? 'Clear' : 'Select all'}</button>}
            </header>
            {g.items.map(([k, label, hint]) => (
              <label className={`switch-row${DANGER_PERMS.has(k) ? ' danger' : ''}`} key={k}>
                <span>{label}<span className="muted tiny">{hint}</span></span>
                <input type="checkbox" className="switch" checked={value.includes(k)} onChange={() => onToggle(k)} />
              </label>
            ))}
          </section>
        )
      })}
    </div>
  )
}

function RoleForm({ group, role, onDone, onCancel, preset }) {
  const [name, setName] = useState(role?.name || preset?.[0] || '')
  const [color, setColor] = useState(role?.color || preset?.[1] || ACCENTS[0])
  const [perms, setPerms] = useState(role?.perms || preset?.[2] || [])
  const [hoist, setHoist] = useState(Boolean(role?.hoist))
  const [icon, setIcon] = useState(role?.icon || '')
  const [pickable, setPickable] = useState(Boolean(role?.pickable))
  const [busy, setBusy] = useState(false)
  const [upBusy, setUpBusy] = useState(false)
  const pic = useRef(null)
  async function uploadIcon(file) {
    if (!file) return
    if (file.size > 256 * 1024) return notify('Role pictures must be under 256 KB.', 'error')
    setUpBusy(true)
    try {
      const { data } = await supabase.auth.getSession()
      const uid = data?.session?.user?.id
      if (!uid) throw new Error('Sign in again to upload.')
      setIcon(await uploadMedia(uid, file, 'role'))
    } catch (e) { notify(e.message || 'Upload failed.', 'error') }
    setUpBusy(false)
  }
  const toggle = (k) => { setPerms((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k])); setPickable(false) }
  const setGroup = (keys, on) => { setPerms((p) => (on ? [...new Set([...p, ...keys])] : p.filter((x) => !keys.includes(x)))); if (on) setPickable(false) }
  async function save() {
    setBusy(true)
    let { data, error } = role
      ? await supabase.rpc('update_role', { rid: role.id, rname: name, rcolor: color, rperms: perms, rpickable: pickable })
      : await supabase.rpc('create_role', { gid: group.id, rname: name, rcolor: color, rperms: perms, rpickable: pickable })
    if (!error) {
      let rid = role?.id
      if (!rid) rid = data || (await supabase.from('group_roles').select('id').eq('group_id', group.id).eq('name', name.trim()).order('created_at', { ascending: false }).limit(1).maybeSingle()).data?.id
      if (rid && hoist !== Boolean(role?.hoist)) ({ error } = await supabase.rpc('set_role_hoist', { rid, show_separately: hoist }))
      if (rid && !error && icon !== (role?.icon || '')) ({ error } = await supabase.rpc('set_role_icon', { rid, new_icon: icon }))
    }
    setBusy(false)
    if (error) return notify(missing(error), 'error')
    onDone()
  }
  return (
    <div className="role-form">
      <label className="field"><span>Name</span><input value={name} maxLength={32} onChange={(e) => setName(e.target.value)} placeholder="For example: Moderator" autoFocus /></label>
      <div className="role-preview" aria-label="Preview"><span className="role-pill" style={{ '--rc': color }}><RoleDot color={color} icon={icon} size={10} />{name.trim() || 'New role'}</span><span className="muted tiny">How it looks on a profile</span></div>
      <div className="field"><span>Icon</span>
        <div className="role-icons" role="radiogroup" aria-label="Role icon">
          <button type="button" role="radio" aria-checked={!icon} aria-label="No icon" className={`role-icon-btn${!icon ? ' on' : ''}`} onClick={() => setIcon('')}><span className="role-dot" style={{ background: color, width: 10, height: 10 }} /></button>
          <input ref={pic} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; uploadIcon(f) }} />
          <button type="button" role="radio" aria-checked={isPictureIcon(icon)} aria-label="Upload your own icon" title="Upload your own icon" disabled={upBusy} className={`role-icon-btn${isPictureIcon(icon) ? ' on' : ''}`} onClick={() => pic.current?.click()}>{isPictureIcon(icon) ? <RoleIcon icon={icon} size={18} /> : <Icon name="upload" size={16} />}</button>
        </div>
      </div>
      <div className="field"><span>Colour</span>
        <div className="role-swatches" role="radiogroup" aria-label="Role colour">
          {ACCENTS.map((c) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`role-swatch${color === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
        </div>
      </div>
      <div className="field"><span>Powers</span>
        <div className="role-presets" role="group" aria-label="Power presets">
          {[['None', []], ...ROLE_PRESETS.filter((p) => p[2].length).map(([n, , pp]) => [n, pp])].map(([n, pp]) => (
            <button key={n} type="button" className={`chip${perms.length === pp.length && pp.every((x) => perms.includes(x)) ? ' on' : ''}`} onClick={() => { setPerms(pp); if (pp.length) setPickable(false) }}>{n}</button>
          ))}
        </div>
      </div>
      <PermEditor value={perms} onToggle={toggle} onSetGroup={setGroup} />
      <label className="switch-row">
        <span>Show in the member list<span className="muted tiny">Lists everyone with this role together, under its name.</span></span>
        <input type="checkbox" className="switch" checked={hoist} onChange={(e) => setHoist(e.target.checked)} />
      </label>
      <label className="switch-row">
        <span>Let people pick this role<span className="muted tiny">Shown in the welcome window so people can choose it themselves. Only for roles with no powers.</span></span>
        <input type="checkbox" className="switch" checked={pickable} disabled={perms.length > 0} onChange={(e) => setPickable(e.target.checked)} />
      </label>
      <div className="row tight">
        <button type="button" className="primary small" onClick={save} disabled={busy || !name.trim()}>{busy ? 'Saving…' : role ? 'Save role' : 'Create role'}</button>
        <button type="button" className="ghost small" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

/* The Roles tab in group settings (the owner, or anyone with Manage roles). */
export default function RolesTab({ group, roles, members, reload, onChanged }) {
  const [editing, setEditing] = useState(null) // role, 'new' or null
  const [find, setFind] = useState('')
  const shown = find.trim() ? roles.filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase())) : roles
  const count = (id) => members.filter((m) => m.role_ids?.includes(id)).length
  // People who hold roles can only change roles below their own highest one. The owner can change them all.
  const [myRank, setMyRank] = useState(null)
  useEffect(() => { supabase.rpc('my_role_rank', { gid: group.id }).then(({ data, error }) => setMyRank(error ? null : data)) }, [group.id, roles.length])
  const locked = (r) => myRank !== null && myRank >= 0 && r.position !== undefined && r.position <= myRank
  async function move(r, dir) {
    const ids = roles.map((x) => x.id)
    const i = ids.indexOf(r.id)
    const j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    const { error } = await supabase.rpc('reorder_roles', { gid: group.id, ids })
    if (error) return notify(/reorder_roles|schema cache/i.test(error.message) ? 'Run update_v82.sql in Supabase to order roles.' : error.message, 'error')
    reload(); onChanged()
  }
  async function remove(r) {
    if (!(await confirmDialog({ title: `Delete ${r.name}?`, body: 'People who have it lose its powers. Nothing else changes.', confirmLabel: 'Delete', danger: true }))) return
    const { error } = await supabase.rpc('delete_role', { rid: r.id })
    if (error) return notify(missing(error), 'error')
    reload(); onChanged()
  }
  return (
    <>
      <div className="section">Roles</div>
      <p className="hint">A role is a colour and a set of powers. Give it to people from the Members tab instead of ticking boxes for each person. Roles are in order, highest first: a person takes their colour and member-list section from their highest role, and people can only change roles below their own.</p>
      {roles.length === 0 && editing !== 'new' && (
        <div className="role-empty">
          <div className="muted small">No roles yet. Start from one of these, then change anything you like.</div>
          <div className="role-start">
            {ROLE_PRESETS.map((p) => (
              <button key={p[0]} type="button" className="role-start-card" onClick={() => setEditing({ preset: p })}>
                <span className="row tight"><RoleDot color={p[1]} size={12} /><strong>{p[0]}</strong></span>
                <span className="muted tiny">{p[3]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {roles.length > 6 && <input className="role-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Find a role (${roles.length})`} aria-label="Find a role" />}
      {roles.length > 6 && shown.length === 0 && <div className="muted small">No role matches that.</div>}
      {shown.map((r) => { const idx = roles.findIndex((x) => x.id === r.id); const lock = locked(r); return (
        <div key={r.id}>
          <div className="row between item role-row">
            <span className="row tight"><RoleDot color={r.color} icon={r.icon} size={12} /><strong>{r.name}</strong>
              <span className="muted tiny">{count(r.id)} {count(r.id) === 1 ? 'person' : 'people'} · {r.perms.length} {r.perms.length === 1 ? 'power' : 'powers'}{r.pickable ? ' · pickable' : ''}{r.hoist ? ' · own section' : ''}</span></span>
            <span className="row tight">
              {roles.length > 1 && !find.trim() && (
                <>
                  <button type="button" className="icon-btn" aria-label={`Move ${r.name} up`} title="Move up" disabled={lock || idx === 0 || locked(roles[idx - 1])} onClick={() => move(r, -1)}><Icon name="chevup" size={14} /></button>
                  <button type="button" className="icon-btn" aria-label={`Move ${r.name} down`} title="Move down" disabled={lock || idx === roles.length - 1} onClick={() => move(r, 1)}><Icon name="chevdown" size={14} /></button>
                </>
              )}
              {lock ? <span className="muted tiny row tight" title="This role is as high as or higher than your highest role"><Icon name="lock" size={13} /> Above you</span> : (
                <>
                  <button type="button" className="ghost small" onClick={() => setEditing(editing?.id === r.id ? null : r)}>Edit</button>
                  <button type="button" className="icon-btn danger" aria-label={`Delete role ${r.name}`} onClick={() => remove(r)}><Icon name="x" size={14} /></button>
                </>
              )}
            </span>
          </div>
          {editing?.id === r.id && !editing.preset && <RoleForm group={group} role={r} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); reload(); onChanged() }} />}
        </div>
      ) })}
      {editing?.preset
        ? <RoleForm group={group} preset={editing.preset} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); reload(); onChanged() }} />
        : editing === 'new'
        ? <RoleForm group={group} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); reload(); onChanged() }} />
        : <div className="row"><button type="button" className="ghost" onClick={() => setEditing('new')} disabled={roles.length >= 250}><Icon name="plus" size={15} /> New role</button></div>}
    </>
  )
}

/* Role toggles for one member, shown under their name in the Members tab. */
export function MemberRoles({ group, member, roles, onDone }) {
  const [busy, setBusy] = useState(false)
  const has = member.role_ids || []
  async function toggle(id) {
    setBusy(true)
    const next = has.includes(id) ? has.filter((x) => x !== id) : [...has, id]
    const { error } = await supabase.rpc('set_member_roles', { gid: group.id, uid: member.user_id, rids: next })
    setBusy(false)
    if (error) return notify(missing(error), 'error')
    onDone()
  }
  const [find, setFind] = useState('')
  if (roles.length === 0) return <div className="muted tiny">No roles yet. Make one in the Roles tab.</div>
  const shown = find.trim() ? roles.filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase())) : roles
  return (
    <>
    {roles.length > 12 && <input className="role-find small" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a role" aria-label="Find a role" />}
    <div className={`role-chips${roles.length > 12 ? ' many' : ''}`} role="group" aria-label="Roles">
      {shown.map((r) => (
        <button key={r.id} type="button" disabled={busy} className={`role-chip${has.includes(r.id) ? ' on' : ''}`} aria-pressed={has.includes(r.id)} onClick={() => toggle(r.id)}>
          <RoleDot color={r.color} icon={r.icon} /> {r.name}
        </button>
      ))}
    </div>
    </>
  )
}
