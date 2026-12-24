import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { confirmDialog, notify } from '../dialog.jsx'
import { openContext } from '../contextmenu.jsx'
import { Modal } from './Modals.jsx'
import Avatar from './Avatar.jsx'
import Mascot from './Mascot.jsx'
import Icon from './Icon.jsx'
import { isMissingDb } from '../dbErrors.js'

const missing = (e) => (isMissingDb(e.message) ? 'Run update_v59.sql in Supabase first.' : e.message)

export function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' })
}

function NewPost({ forum, onClose, onCreated }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  async function create(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const { data, error } = await supabase.rpc('create_forum_post', { forum: forum.id, ptitle: title, body })
    setBusy(false)
    if (error) return notify(missing(error), 'error')
    onCreated(data)
  }
  return (
    <Modal title="New post" onClose={onClose}>
      <form className="form" onSubmit={create}>
        <label>Title<input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="What do you want to talk about?" autoFocus /></label>
        <label>Message<textarea value={body} maxLength={4000} rows={6} onChange={(e) => setBody(e.target.value)} placeholder="Start the conversation" /></label>
        <div className="row tight">
          <button className="primary" disabled={busy || title.trim().length < 3 || !body.trim()}>{busy ? 'Posting…' : 'Post'}</button>
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  )
}

/* A forum channel: a list of posts, each its own little conversation. */
export default function Forum({ channel, me, canModerate, onOpen, onMenu }) {
  const [posts, setPosts] = useState(null)
  const [composing, setComposing] = useState(false)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('forum_posts', { forum: channel.id })
    if (error) { notify(missing(error), 'error'); setPosts([]); return }
    setPosts(data || [])
  }, [channel.id])
  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 30000)
    return () => clearInterval(t)
  }, [load])

  async function setPost(p, patch) {
    const { error } = await supabase.rpc('set_forum_post', { pid: p.id, pin: patch.pin ?? null, lock: patch.lock ?? null })
    error ? notify(missing(error), 'error') : load()
  }
  async function remove(p) {
    if (!(await confirmDialog({ title: 'Delete this post?', body: 'The post and all its replies will be removed.', confirmLabel: 'Delete', danger: true }))) return
    const { error } = await supabase.rpc('delete_forum_post', { pid: p.id })
    error ? notify(missing(error), 'error') : load()
  }
  const menu = (e, p) => {
    const mine = p.created_by === me.id
    openContext(e, [
      { label: 'Open post', icon: 'message', onClick: () => onOpen(p.id) },
      canModerate && { label: p.pinned ? 'Unpin post' : 'Pin post', icon: 'pin', onClick: () => setPost(p, { pin: !p.pinned }) },
      (canModerate || mine) && { label: p.locked ? 'Unlock replies' : 'Lock replies', icon: p.locked ? 'unlock' : 'lock', onClick: () => setPost(p, { lock: !p.locked }) },
      (canModerate || mine) && 'sep',
      (canModerate || mine) && { label: 'Delete post', icon: 'trash', danger: true, onClick: () => remove(p) },
    ])
  }

  return (
    <section className="forum">
      <header className="forum-head">
        <button type="button" className="icon-btn only-mobile" onClick={onMenu} aria-label="Open the menu"><Icon name="menu" size={18} /></button>
        <div className="forum-title"><Icon name="list" size={18} /><strong>{channel.name}</strong>{channel.topic && <span className="muted small ellipsis">{channel.topic}</span>}</div>
        <button type="button" className="primary small" onClick={() => setComposing(true)}><Icon name="plus" size={14} /> New post</button>
      </header>
      <div className="forum-body">
        {posts === null && <p className="muted small">Loading posts…</p>}
        {posts?.length === 0 && (
          <div className="forum-empty"><Mascot mood="thinking" size={88} animated /><strong>No posts yet</strong><span className="muted small">Start one and everyone in the group can reply.</span><button type="button" className="primary" onClick={() => setComposing(true)}>Start a post</button></div>
        )}
        <ul className="forum-list">
          {(posts || []).map((p) => (
            <li key={p.id}>
              <button type="button" className="forum-card" onClick={() => onOpen(p.id)} onContextMenu={(e) => menu(e, p)}>
                <Avatar profile={{ id: p.created_by, username: p.username, display_name: p.display_name, avatar_url: p.avatar_url }} size={36} />
                <span className="forum-main">
                  <span className="forum-line"><strong className="ellipsis">{p.title}</strong>{p.pinned && <span className="chip tiny-chip"><Icon name="pin" size={11} /> Pinned</span>}{p.locked && <span className="chip tiny-chip"><Icon name="lock" size={11} /> Locked</span>}</span>
                  <span className="muted small forum-preview">{p.preview}</span>
                  <span className="muted tiny">{p.display_name || p.username} · {ago(p.created_at)}</span>
                </span>
                <span className="forum-meta"><span className="forum-replies"><Icon name="message" size={13} /> {p.replies}</span><span className="muted tiny">{ago(p.last_at)}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {composing && <NewPost forum={channel} onClose={() => setComposing(false)} onCreated={(id) => { setComposing(false); load(); if (id) onOpen(id) }} />}
    </section>
  )
}
