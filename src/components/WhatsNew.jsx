import { Modal } from './Modals.jsx'
import Icon from './Icon.jsx'
import { CHANGELOG } from '../changelog.js'

/* A short "what changed" list, shown once after an update. */
export default function WhatsNew({ onClose }) {
  return (
    <Modal title="What's new" onClose={onClose}>
      <div className="form">
        {CHANGELOG.slice(0, 3).map((r) => (
          <section key={r.version} className="wn-release">
            <h3 className="wn-title">{r.title} <span className="muted small">{r.date}</span></h3>
            <ul className="wn-list">
              {r.items.map((t) => <li key={t}><Icon name="check" size={14} /><span>{t}</span></li>)}
            </ul>
          </section>
        ))}
        <button className="primary" onClick={onClose}>Got it</button>
      </div>
    </Modal>
  )
}
