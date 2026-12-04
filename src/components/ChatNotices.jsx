import Icon from './Icon.jsx'
import { requestE2eeDialog } from '../e2ee.js'

/* Banners above the messages in a DM: key changed, locked, or the other person has not enabled encryption yet. */
export default function EncNotices({ target, sess, title, setSafetyOpen, setPlain }) {
  return (
    <>
    {target.dm_id && sess.status === 'ready' && sess.changed && (
      <div className="enc-notice warn" role="alert">
        <Icon name="alert" size={15} /><span>{title}'s encryption key changed. They may have reset it or be using a new device. Check their safety number before sharing anything sensitive.</span>
        <button className="ghost small" onClick={() => setSafetyOpen(true)}>Check</button>
      </div>
    )}
    {target.dm_id && sess.status === 'locked' && (
      <div className="enc-notice">
        <Icon name="lock" size={15} /><span>Your messages are locked on this device.</span>
        <button className="primary small" onClick={() => requestE2eeDialog('unlock')}>Unlock</button>
      </div>
    )}
    {target.dm_id && sess.status === 'no-peer' && !sessionStorage.getItem('nook-enc-peer-' + target.dm_id) && (
      <div className="enc-notice subtle">
        <Icon name="unlock" size={15} /><span>{title} has not opened Nook since encryption became automatic, so messages here are not end-to-end encrypted yet. They will be as soon as they do.</span>
        <button className="icon-btn" aria-label="Dismiss" onClick={() => { sessionStorage.setItem('nook-enc-peer-' + target.dm_id, '1'); setPlain((p) => ({ ...p })) }}><Icon name="x" size={14} /></button>
      </div>
    )}
    </>
  )
}
