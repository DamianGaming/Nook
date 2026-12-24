import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { notify } from '../dialog.jsx'
import { isMissingDb } from '../dbErrors.js'

const MENTION_CHOICES = [[0, 'No limit'], [2, '2'], [3, '3'], [5, '5'], [10, '10']]
const missing = (e) => (isMissingDb(e.message) ? 'Run update_v41.sql in Supabase first.' : e.message)

/* The Automod tab in group settings. Founders and anyone who can customise the group may change it. */
export default function Automod({ group }) {
  const [cfg, setCfg] = useState(null)
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    supabase.from('group_automod').select('cfg').eq('group_id', group.id).maybeSingle().then(({ data, error }) => {
      if (error) { notify(missing(error), 'error'); setCfg({}); return }
      const c = data?.cfg || {}
      setCfg(c)
      setWords((c.words || []).join('\n'))
    })
  }, [group.id])

  if (!cfg) return <div className="muted small">Loading…</div>
  const set = (k, v) => { setCfg((c) => ({ ...c, [k]: v })); setDirty(true) }
  const list = words.split('\n').map((w) => w.trim()).filter(Boolean)

  async function save() {
    setBusy(true)
    const { error } = await supabase.rpc('set_automod', { gid: group.id, new_cfg: { links: !!cfg.links, repeats: !!cfg.repeats, mentions: Number(cfg.mentions) || 0, raid: !!cfg.raid, words: list } })
    setBusy(false)
    if (error) return notify(missing(error), 'error')
    setDirty(false)
    notify('Automod saved.')
  }

  const rows = [
    ['links', 'Block links', 'Messages with a web address are refused.'],
    ['repeats', 'Block repeated messages', 'The same message twice in two minutes is refused.'],
    ['raid', 'Raid protection', 'If ten people join within two minutes, new joins pause for ten minutes.'],
  ]
  return (
    <>
      <div className="section">Automod</div>
      <p className="hint">Rules that check messages before they are posted. People with the founder role or "Manage messages" are never blocked. Webhook posts are not checked.</p>
      {rows.map(([k, label, hint]) => (
        <label className="switch-row" key={k}>
          <span>{label}<span className="muted tiny">{hint}</span></span>
          <input type="checkbox" className="switch" checked={!!cfg[k]} onChange={(e) => set(k, e.target.checked)} />
        </label>
      ))}
      <label className="switch-row">
        <span>Limit mentions<span className="muted tiny">The most @mentions one message can have.</span></span>
        <select value={cfg.mentions || 0} onChange={(e) => set('mentions', Number(e.target.value))} aria-label="Most mentions per message">
          {MENTION_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <div className="section small">Blocked words</div>
      <p className="hint">One per line, up to 100. Not case sensitive. A message that contains one anywhere (even inside a longer word) is refused, so pick words carefully.</p>
      <textarea className="automod-words" rows={6} value={words} onChange={(e) => { setWords(e.target.value); setDirty(true) }} placeholder={'one word or phrase\nper line'} aria-label="Blocked words" />
      <div className="row tight">
        <button type="button" className="primary" onClick={save} disabled={busy || !dirty || list.length > 100}>{busy ? 'Saving…' : 'Save automod'}</button>
        <span className="muted tiny">{list.length} blocked {list.length === 1 ? 'word' : 'words'}</span>
      </div>
    </>
  )
}
