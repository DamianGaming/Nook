import { memo } from 'react'
import Icon from './Icon.jsx'

/* A channel's picture, symbol, or the default # (a megaphone for announcements, a list for forums, a lock for read-only channels). */
function ChanIconBase({ c, size = 15 }) {
  if (c?.icon_url) return <img className="chan-img" src={c.icon_url} alt="" width={size + 3} height={size + 3} loading="lazy" decoding="async" draggable="false" />
  if (c?.icon) return <span className="chan-glyph" style={{ fontSize: size }}>{c.icon}</span>
  return <Icon name={c?.kind === 'announcement' ? 'megaphone' : c?.kind === 'forum' ? 'list' : c?.read_only ? 'lock' : 'hash'} size={size} />
}

export default memo(ChanIconBase)
