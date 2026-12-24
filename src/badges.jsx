import { memo, useEffect, useState } from 'react'
import Icon from './components/Icon.jsx'
import { supabase } from './supabase.js'

// Group badges: a group can offer a badge and members choose to wear it. They are looked up in batches and remembered
// for a minute, so a long chat is one request, not one per message. If the SQL has not been run they simply do not show.
const GROUP_INFO = {}
const gCache = new Map() // user id -> { at, list }
const gWait = new Set()
const gSubs = new Set()
let gTimer = null
export const badgeInfo = (id) => BADGES[id] || GROUP_INFO[id]
export function forgetGroupBadges(uid) { gCache.delete(uid); gSubs.forEach((f) => f()) }
function flushGroupBadges() {
  gTimer = null
  const ids = [...gWait]; gWait.clear()
  if (!ids.length) return
  Promise.resolve(supabase.rpc('group_badges_of', { uids: ids })).then(({ data, error }) => {
    const by = {}
    if (!error) (data || []).forEach((r) => { (by[r.user_id] ||= []).push(r) })
    ids.forEach((id) => gCache.set(id, { at: Date.now(), list: by[id] || [] }))
    gSubs.forEach((f) => f())
  }).catch(() => { ids.forEach((id) => gCache.set(id, { at: Date.now(), list: [] })); gSubs.forEach((f) => f()) })
}
export function useGroupBadges(uid) {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick((n) => n + 1); gSubs.add(f); return () => gSubs.delete(f) }, [])
  if (!uid) return []
  const hit = gCache.get(uid)
  if ((!hit || Date.now() - hit.at > 60000) && !gWait.has(uid)) {
    if (!hit) gCache.set(uid, { at: Date.now(), list: [] })
    gWait.add(uid)
    if (!gTimer) gTimer = setTimeout(flushGroupBadges, 30)
  }
  return hit ? hit.list : []
}

// Badges come in two kinds. "Given" badges are stored on the profile and can only be handed out by you in the
// Supabase SQL editor (see README). "Automatic" badges are worked out from the profile itself.
export const BADGES = {
  staff: { label: 'Nook Staff', desc: 'Official member of the Nook staff', color: '#8b9bff', icon: 'leaf', official: true },
  team: { label: 'Nook Team', desc: 'Helps build and look after Nook', color: '#7c8cff', icon: 'shield' },
  early: { label: 'Early Nooker', desc: 'Here from the very start', color: '#ffb86b', icon: 'sparkle' },
  supporter: { label: 'Supporter', desc: 'Helps keep Nook free', color: '#ff8fb1', icon: 'heart' },
  bughunter: { label: 'Bug Hunter', desc: 'Found and reported a bug', color: '#7be0a0', icon: 'flag' },
  creator: { label: 'Creator', desc: 'Makes things for the community', color: '#c58cff', icon: 'star' },
  sprout: { label: 'Fresh Sprout', desc: 'Joined in the last two weeks', color: '#7be0a0', icon: 'leaf' },
  year: { label: 'One Year In', desc: 'Has been around for a year or more', color: '#4fd1c5', icon: 'clock' },
  allset: { label: 'All Set Up', desc: 'Picture, banner and bio all done', color: '#ffd36b', icon: 'check' },
  mod: { label: 'Moderator', desc: 'Keeps Nook friendly and safe', color: '#6fb7ff', icon: 'shield' },
  partner: { label: 'Partner', desc: 'Works with the Nook team', color: '#f472b6', icon: 'users' },
  tester: { label: 'Tester', desc: 'Tries new things before everyone else', color: '#a3e635', icon: 'settings' },
  translator: { label: 'Translator', desc: 'Helps Nook speak your language', color: '#4fd1c5', icon: 'message' },
  champion: { label: 'Champion', desc: 'Went above and beyond for the community', color: '#ffd36b', icon: 'crown' },
  month: { label: 'One Month In', desc: 'Has been around for a month', color: '#6fb7ff', icon: 'clock' },
  halfyear: { label: 'Six Months In', desc: 'Has been around for half a year', color: '#c58cff', icon: 'clock' },
  linked: { label: 'Well Connected', desc: 'Added a link to their profile', color: '#94a3b8', icon: 'link' },
  styled: { label: 'Stylish', desc: 'Dressed up their profile with a decoration or name style', color: '#ff8fb1', icon: 'sparkle' },
  storyteller: { label: 'Storyteller', desc: 'Wrote a proper bio', color: '#ffb86b', icon: 'pencil' },
  founder: { label: 'Founder', desc: 'Founder of this group', color: '#ffb86b', icon: 'crown' },
}

const DAY = 86400000

export function badgeIds(profile, { founder = false, all = false } = {}) {
  if (!profile) return []
  const ids = [...(profile.badges || []).filter((b) => BADGES[b])]
  if (founder) ids.push('founder')
  const age = Date.now() - new Date(profile.created_at || Date.now()).getTime()
  if (age < 14 * DAY) ids.push('sprout')
  if (age >= 365 * DAY) ids.push('year')
  else if (age >= 180 * DAY) ids.push('halfyear')
  else if (age >= 30 * DAY) ids.push('month')
  if (Array.isArray(profile.socials) && profile.socials.length) ids.push('linked')
  if ((profile.deco && profile.deco !== 'none') || profile.name_color2 || (profile.name_font && profile.name_font !== 'default') || (profile.name_effect && profile.name_effect !== 'none')) ids.push('styled')
  if ((profile.bio || '').length >= 100) ids.push('storyteller')
  if (profile.avatar_url && profile.banner_url && profile.bio) ids.push('allset')
  const seen = [...new Set(ids)]
  const base = seen.sort((a, b) => (RANK.indexOf(a) + 1 || 99) - (RANK.indexOf(b) + 1 || 99))
  return all ? base : applyPrefs(base, profile.badge_prefs)
}

// A person's own choices: the ones they put first come first, anything new follows in the usual order, hidden ones are left out.
export function applyPrefs(ids, prefs) {
  const order = Array.isArray(prefs?.order) ? prefs.order : []
  const hidden = new Set(Array.isArray(prefs?.hidden) ? prefs.hidden : [])
  const first = order.filter((id) => ids.includes(id))
  return [...first, ...ids.filter((id) => !first.includes(id))].filter((id) => !hidden.has(id))
}

// Most important first: official badges, then given badges, then the ones that are worked out automatically.
const RANK = ['staff', 'team', 'mod', 'partner', 'champion', 'founder', 'creator', 'supporter', 'bughunter', 'tester', 'translator', 'early']

// A row of small badges next to the name, with no pill around them. Each badge is a coloured dot with its icon; the name and
// description appear on hover or focus.
export const BadgeRow = memo(function BadgeRow({ profile, founder, size = 16, max = 4, labels = false }) {
  const all = badgeIds(profile, { founder })
  if (!all.length) return null
  const shown = all.slice(0, max)
  const hidden = all.slice(max)
  return (
    <span className={`bpill ${labels ? 'big' : ''}`} style={{ '--bs': `${size}px` }} role="group" aria-label="Badges">
      {shown.map((id) => {
        const b = badgeInfo(id)
        return (
          <span key={id} tabIndex={labels ? 0 : undefined} className={`bchip ${b.official ? 'official' : ''}`} style={{ '--bc': b.color }} title={`${b.label}: ${b.desc}`} role="img" aria-label={`${b.label}: ${b.desc}`}>
            <Icon name={b.icon} size={Math.round(size * 0.66)} />
          </span>
        )
      })}
      {hidden.length > 0 && (
        <span className="bchip more" title={hidden.map((id) => badgeInfo(id).label).join(', ')} role="img" aria-label={`${hidden.length} more badges`}>+{hidden.length}</span>
      )}
    </span>
  )
})

// Group badges: their own row, apart from the account badges. A picture the group uploaded, or a plain people glyph.
export function GroupBadgeChip({ g, size = 24, active, onClick, disabled, name = true }) {
  const inner = (
    <>
      <span className="bchip gbchip" style={{ '--bc': g.color || '#7c8cff', '--bs': `${size}px` }}>
        {g.icon ? <img src={g.icon} alt="" width={size} height={size} loading="lazy" decoding="async" /> : <Icon name="users" size={Math.round(size * 0.62)} />}
      </span>
      {name && <span className="gb-name"><strong className="ellipsis">{g.label}</strong><span className="ellipsis">{g.group_name}</span></span>}
    </>
  )
  const title = `${g.label}, from ${g.group_name}`
  if (onClick) return <button type="button" className={'gb-chip' + (active ? ' on' : '')} aria-pressed={!!active} disabled={disabled} title={title} onClick={onClick}>{inner}</button>
  return <span className={'gb-chip' + (name ? '' : ' compact')} tabIndex={0} data-tip={title} aria-label={title}>{inner}</span>
}
// A small "tag" next to a name, like a server tag on Discord: the group's picture and its short label. The group is named on hover.
export function GroupTag({ g }) {
  return (
    <span className="gtag" style={{ '--bc': g.color || '#7c8cff' }} data-tip={`${g.label}, from ${g.group_name}`} aria-label={`${g.label}, from ${g.group_name}`} tabIndex={0}>
      <span className="gtag-ico">{g.icon ? <img src={g.icon} alt="" width="14" height="14" loading="lazy" decoding="async" /> : <Icon name="users" size={10} />}</span>
      <span className="gtag-text">{g.label}</span>
    </span>
  )
}
// The first group badge a person wears, as a tag. Used next to names in chat and on the profile card.
export function GroupTagInline({ uid }) {
  const gb = useGroupBadges(uid)
  return gb.length ? <GroupTag g={gb[0]} /> : null
}
// On the profile card: every group badge as a tidy row (picture, label, and which group it is from).
export function GroupBadgeRow({ profile }) {
  const gb = useGroupBadges(profile?.id)
  if (!gb.length) return null
  return (
    <ul className="gb-list" aria-label="Group badges">
      {gb.map((g) => (
        <li key={g.group_id} className="gb-li" style={{ '--bc': g.color || '#7c8cff' }}>
          <span className="gb-ico">{g.icon ? <img src={g.icon} alt="" width="28" height="28" loading="lazy" decoding="async" /> : <Icon name="users" size={16} />}</span>
          <span className="gb-name"><strong className="ellipsis">{g.label}</strong><span className="ellipsis">{g.group_name}</span></span>
        </li>
      ))}
    </ul>
  )
}
