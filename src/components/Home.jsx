import { useMemo } from 'react'
import Avatar, { GroupIcon } from './Avatar.jsx'
import Icon from './Icon.jsx'
import Mascot from './Mascot.jsx'
import GettingStarted from './GettingStarted.jsx'
import { CHANGELOG } from '../changelog.js'
import { usePresenceVersion, statusOf } from '../presence.jsx'

/* The home screen: where you left off, who is around, and what is new. */
export default function Home({ profile, groups, dms, friends, unread, onOpen, onModal, steps }) {
  const pv = usePresenceVersion()
  const name = profile.display_name || profile.username
  const hour = new Date().getHours()
  const hello = hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const pendingIn = friends.filter((f) => f.status === 'pending' && f.incoming).length
  const online = useMemo(() => friends.filter((f) => f.status === 'accepted' && statusOf(f.other.id) !== 'offline'), [friends, pv])
  const recent = dms.slice(0, 4)
  const unreadChats = recent.filter((d) => unread[d.id] > 0)
  const news = CHANGELOG[0]
  return (
    <div className="home-page">
      <div className="home-hero">
        <Mascot mood="wave" size={96} animated />
        <div>
          <h2>{hello}, {name}</h2>
          <p className="muted">{unreadChats.length ? `You have unread messages in ${unreadChats.length} ${unreadChats.length === 1 ? 'chat' : 'chats'}.` : 'You are all caught up.'}</p>
        </div>
      </div>
      <div className="home-actions">
        <button className="primary" onClick={() => onModal('friends')}><Icon name="users" size={15} /> Friends{pendingIn > 0 ? ` (${pendingIn})` : ''}</button>
        <button className="ghost" onClick={() => onModal('group')}><Icon name="plus" size={15} /> Create or join a group</button>
        <button className="ghost" onClick={() => onModal({ settings: 'profile' })}><Icon name="pencil" size={15} /> Edit profile</button>
      </div>
      <GettingStarted steps={steps} />
      <div className="home-grid">
        {recent.length > 0 && (
          <section className="home-card" aria-label="Jump back in">
            <h3>Jump back in</h3>
            <div className="home-list">
              {recent.map((d) => (
                <button key={d.id} type="button" className="home-row" onClick={() => onOpen({ type: 'dm', id: d.id })}>
                  {d.other ? <Avatar profile={d.other} size={32} status /> : <span className="home-ico"><Icon name="users" size={16} /></span>}
                  <span className="ellipsis">{d.other ? (d.other.display_name || d.other.username) : 'Group chat'}</span>
                  {unread[d.id] > 0 && <span className="count">{unread[d.id] > 99 ? '99+' : unread[d.id]}</span>}
                </button>
              ))}
            </div>
          </section>
        )}
        {groups.length > 0 && (
          <section className="home-card" aria-label="Your groups">
            <h3>Your groups</h3>
            <div className="home-list">
              {groups.slice(0, 5).map((g) => (
                <button key={g.id} type="button" className="home-row" onClick={() => onOpen({ type: 'group', id: g.id })}>
                  <GroupIcon group={g} size={32} /><span className="ellipsis">{g.name}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        <section className="home-card" aria-label="Friends online">
          <h3>Friends online <span className="muted tiny">{online.length}</span></h3>
          {online.length ? (
            <div className="home-list">
              {online.slice(0, 6).map((f) => (
                <button key={f.id} type="button" className="home-row" onClick={() => onModal({ profile: f.other })}>
                  <Avatar profile={f.other} size={32} status /><span className="ellipsis">{f.other.display_name || f.other.username}</span>
                </button>
              ))}
            </div>
          ) : <p className="muted small home-empty">Nobody is around right now. Friends show up here when they are online.</p>}
        </section>
        {news && (
          <section className="home-card" aria-label="What is new">
            <h3>What is new <span className="muted tiny">{news.date}</span></h3>
            <strong className="home-news">{news.title}</strong>
            <ul className="home-bullets">{news.items.slice(0, 3).map((t) => <li key={t} className="muted small">{t}</li>)}</ul>
          </section>
        )}
      </div>
      <p className="muted tiny home-tip"><Icon name="search" size={12} /> Tip: press Ctrl+K to jump to any chat or channel.</p>
    </div>
  )
}
