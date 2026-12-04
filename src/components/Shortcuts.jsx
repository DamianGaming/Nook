import { Modal } from './Modals.jsx'

const mac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || '')
const MOD = mac ? 'Cmd' : 'Ctrl'

// Only things that really exist. Keep this list in step with the code that handles each key.
const GROUPS = [
  ['Around the app', [
    [[MOD, 'K'], 'Jump to any group, channel or person'],
    [['?'], 'Show this list (when you are not typing)'],
    [['Esc'], 'Close the window or menu in front'],
  ]],
  ['Writing a message', [
    [['Enter'], 'Send'],
    [['Shift', 'Enter'], 'New line'],
    [[MOD, 'B'], 'Bold'],
    [[MOD, 'I'], 'Italic'],
    [[MOD, 'U'], 'Underline'],
    [['/'], 'Slash commands, then Up and Down to choose, Enter or Tab to pick'],
    [['@'], 'Mention someone, then Up and Down to choose'],
    [[':'], 'Emoji by name, then Up and Down to choose'],
  ]],
]

export default function Shortcuts({ onClose }) {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <div className="form kb">
        {GROUPS.map(([title, rows]) => (
          <section key={title}>
            <h3 className="kb-title">{title}</h3>
            <ul className="kb-list">
              {rows.map(([keys, what]) => (
                <li key={what}>
                  <span className="kb-keys">{keys.map((k, i) => <span key={k}>{i > 0 && <span className="muted tiny"> + </span>}<kbd>{k}</kbd></span>)}</span>
                  <span>{what}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <button className="primary" onClick={onClose}>Close</button>
      </div>
    </Modal>
  )
}
