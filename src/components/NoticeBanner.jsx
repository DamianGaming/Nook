import Icon from './Icon.jsx'

export const NOTICE_STYLES = [
  { id: 'info', label: 'Info', icon: 'bell', hint: 'A neutral heads up, like planned maintenance.' },
  { id: 'good', label: 'News', icon: 'sparkle', hint: 'Good news, like a new feature.' },
  { id: 'warn', label: 'Warning', icon: 'alert', hint: 'Something people should act on or be careful about.' },
]

// The announcement bar shown at the top of Nook. The same component is used for the live bar and the staff preview.
export default function NoticeBanner({ level = 'info', body, onDismiss }) {
  const s = NOTICE_STYLES.find((x) => x.id === level) || NOTICE_STYLES[0]
  const text = typeof body === 'string' ? body : String(body ?? '')
  return (
    <div className={`site-notice ${s.id}`} role="status">
      <span className="site-notice-ico"><Icon name={s.icon} size={16} /></span>
      <p>{text}</p>
      {onDismiss && <button type="button" className="icon-btn" aria-label="Dismiss announcement" title="Dismiss" onClick={onDismiss}><Icon name="x" size={14} /></button>}
    </div>
  )
}
