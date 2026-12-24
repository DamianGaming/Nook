import { useEffect, useRef } from 'react'
import Icon from './Icon.jsx'

/* ───────── Built-in commands ─────────
   Typing "/" in the message box shows the commands Nook itself provides. */

export const BUILTINS = [
  { builtin: true, name: 'shrug', description: 'Add ¯\\_(ツ)_/¯ to your message', icon: 'smile', options: [{ name: 'message', type: 'string', description: 'Your message' }], run: (t) => `${t} ¯\\_(ツ)_/¯`.trim() },
  { builtin: true, name: 'tableflip', description: 'Flip the table', icon: 'smile', options: [{ name: 'message', type: 'string', description: 'Your message' }], run: (t) => `${t} (╯°□°)╯︵ ┻━┻`.trim() },
  { builtin: true, name: 'unflip', description: 'Put the table back', icon: 'smile', options: [{ name: 'message', type: 'string', description: 'Your message' }], run: (t) => `${t} ┬─┬ ノ( ゜-゜ノ)`.trim() },
  { builtin: true, name: 'me', description: 'Say something in italics', icon: 'pencil', options: [{ name: 'action', type: 'string', description: 'What you are doing', required: true }], run: (t) => (t ? `*${t}*` : '') },
  { builtin: true, name: 'spoiler', description: 'Hide your message until it is clicked', icon: 'eyeoff', options: [{ name: 'message', type: 'string', description: 'Your message', required: true }], run: (t) => (t ? `||${t}||` : '') },
  { builtin: true, name: 'embed', description: 'Build an embed card with buttons', icon: 'layout', options: [], action: 'embed' },
  { builtin: true, name: 'poll', description: 'Start a poll', icon: 'chart', options: [], action: 'poll', groupOnly: true },
  { builtin: true, name: 'activity', description: 'Play or watch something together', icon: 'gamepad', options: [], action: 'activity', groupOnly: true },
]

const hint = (c) => (c.options || []).map((o) => (o.required ? `<${o.name}>` : `[${o.name}]`)).join(' ')

export function SlashPopup({ list, index, onPick, onHover }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [index])
  return (
    <div className="slash-pop" role="listbox" aria-label="Commands" ref={ref}>
      <div className="slash-head">Commands <span className="slash-count">{list.length}</span></div>
      {list.map((c, i) => (
        <button key={c.name} type="button" role="option" aria-selected={i === index} className={i === index ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); onPick(c) }} onMouseEnter={() => onHover(i)}>
          <span className="slash-icon"><Icon name={c.icon || 'slash'} size={16} /></span>
          <span className="slash-main">
            <span className="slash-name"><b>/{c.name}</b>{hint(c) && <span className="slash-hint">{hint(c)}</span>}</span>
            <span className="slash-desc ellipsis">{c.description}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
