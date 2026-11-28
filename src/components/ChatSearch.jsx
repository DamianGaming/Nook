import { Name } from '../cosmetics.jsx'
import { decodeCustom } from '../emoji.js'
import { SEARCH_HINTS } from '../searchQuery.js'

/* The search bar and its results, shown under the chat header. */
export default function ChatSearch({ scope, setScope, query, setQuery, runSearch, groupId, target, results, setResults, authors, view, openResult, }) {
  return (
      <div className="searchbar">
        <form onSubmit={runSearch} className="row nowrap">
          <input autoFocus placeholder={scope === 'group' ? 'Search every channel in this group' : 'Search this conversation'} value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search messages" />
          <button className="ghost">Search</button>
        </form>
        {groupId && !target.dm_id && (
          <div className="scope" role="radiogroup" aria-label="Search where">
            <button type="button" role="radio" aria-checked={scope === 'channel'} className={scope === 'channel' ? 'on' : ''} onClick={() => { setScope('channel'); setResults(null) }}>This channel</button>
            <button type="button" role="radio" aria-checked={scope === 'group'} className={scope === 'group' ? 'on' : ''} onClick={() => { setScope('group'); setResults(null) }}>Whole group</button>
          </div>
        )}
        <div className="search-hints" aria-label="Search filters">
          {SEARCH_HINTS.map((h) => <button key={h} type="button" className="chip" onClick={() => setQuery((q) => `${q}${q && !q.endsWith(' ') ? ' ' : ''}${h}`)}>{h}</button>)}
        </div>
        {results && (
          <div className="results">
            {results.length === 0 && <div className="muted small pad">No matches.</div>}
            {results.map((r) => {
              const ra = authors[r.author_id]
              return (
                <button key={r.id} className="result" onClick={() => openResult(r)}>
                  {r.channel_name && <span className="rchan">#{r.channel_name}</span>}
                  <strong>{ra ? <Name profile={ra} /> : ''}</strong>
                  <span className="muted tiny">{new Date(r.created_at).toLocaleString()}</span>
                  <span className="ellipsis">{decodeCustom(view(r).text || "")}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
  )
}
