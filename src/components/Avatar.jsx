const PALETTE = [
  ['#7c8cff', '#c58cff'],
  ['#ff8fb1', '#ffb86b'],
  ['#4fd1c5', '#7c8cff'],
  ['#ffb86b', '#ff6b8a'],
  ['#7be0a0', '#4fd1c5'],
  ['#c58cff', '#ff8fb1'],
]

function pair(str) {
  let h = 0
  for (const c of str || '?') h = (h * 31 + c.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}

import { memo } from 'react'
import { hexOr } from '../cosmetics.jsx'
import { usePresenceOf, usePlatformsOf, mainPlatform, PLATFORM } from '../presence.jsx'
import Icon from './Icon.jsx'
import { Deco } from '../decorations.jsx'

import { STATUS_COLOR as STATUS } from '../status.js'

function AvatarBase({ profile, size = 36, status = false }) {
  const bw = size >= 72 ? 4 : size >= 40 ? 3 : 2 // ring around the status dot, so it reads on any picture or decoration
  const ds = Math.max(9, Math.round(size * 0.28))
  const presence = usePresenceOf(status ? profile?.id : null)
  const live = status && profile?.id && !profile.is_system ? presence : null // the official Nook account never shows a status
  const platforms = usePlatformsOf(status && profile?.id ? profile.id : null)
  const list = platforms ? platforms.split(',') : []
  const plat = live && live !== 'offline' && size >= 30 ? PLATFORM[mainPlatform(list)] : null
  const dotSize = plat ? Math.max(14, size * 0.38) : ds
  // On big avatars a decoration is the star: the status then shows next to the name instead of over the art.
  // With a decoration the status is a ring around the picture instead of a dot over the art, so the two never fight for the corner.
  const hasDeco = Boolean(profile?.deco && profile.deco !== 'none' && size >= 28)
  const showDot = live && !hasDeco
  const ring = hasDeco && live && live !== 'offline' && live !== 'invisible' ? live : null
  const name = profile?.display_name || profile?.username || '?'
  const [a, b] = pair(profile?.username || name)
  const from = profile?.accent_color || a
  const img = profile?.is_system ? '/icon-192.png' : profile?.avatar_url // the official Nook account always wears the Nook icon
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      <span className={`avatar-face ${img ? 'has-img' : ''}${ring ? ' ringed' : ''}`} style={{ ...(img ? { fontSize: size * 0.42 } : { background: `linear-gradient(135deg, ${from}, ${b})`, fontSize: size * 0.42 }), ...(ring ? { '--ring': STATUS[ring], '--rw': `${size >= 64 ? 3 : 2}px` } : null) }}>
        {img ? (
          <img src={img} alt="" draggable="false" loading="lazy" decoding="async" />
        ) : (
          name.trim()[0]?.toUpperCase()
        )}
      </span>
      {hasDeco && <Deco value={profile.deco} animate={size >= 36} />}
      {showDot && plat ? (
        <span className={`status-dot plat s-${live}`} role="img" aria-label={`${live}, on ${list.map((p) => PLATFORM[p].label).join(' and ')}`} title={`${live[0].toUpperCase()}${live.slice(1)} on ${list.map((p) => PLATFORM[p].label.toLowerCase()).join(' and ')}`} style={{ background: STATUS[live], width: dotSize, height: dotSize, borderWidth: bw, '--bw': `${bw}px` }}>
          <Icon name={plat.icon} size={Math.max(8, Math.round(size * 0.22))} />
        </span>
      ) : showDot ? (
        <span className={`status-dot s-${live}`} title={live} style={{ background: STATUS[live], width: ds, height: ds, borderWidth: bw, '--bw': `${bw}px` }} />
      ) : null}
    </span>
  )
}

const Avatar = memo(AvatarBase)
export default Avatar

export const GroupIcon = memo(function GroupIcon({ group, size = 40 }) {
  const name = group?.name || '?'
  const [a, b] = pair(name)
  return (
    <span className={`group-icon ${group?.icon_url ? 'has-img' : ''}`} style={group?.icon_url ? { width: size, height: size, fontSize: size * 0.42 } : { width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, ${a}, ${b})` }}>
      {group?.icon_url ? <img src={group.icon_url} alt="" draggable="false" loading="lazy" decoding="async" /> : name.trim()[0]?.toUpperCase()}
    </span>
  )
})
