/* A small bar chart: one bar per value, scaled to the biggest, with a label under each bar. Static (no animation). */
export function Bars({ title, values, labels, total, note, tall = false }) {
  const max = Math.max(1, ...values.map(Number))
  const sum = total ?? values.reduce((a, v) => a + Number(v), 0)
  return (
    <div className="adm-card chart">
      <div className="row between"><strong>{title}</strong><span className="muted tiny">{note ?? `${Number(sum).toLocaleString()} total`}</span></div>
      <div className={`chart-bars${tall ? ' tall' : ''}`} style={{ '--n': values.length }} role="img" aria-label={`${title}: ${values.map((v, i) => `${labels[i]} ${v}`).join(', ')}`}>
        {values.map((v, i) => (
          <div key={i} className="chart-bar" title={`${labels[i]}: ${Number(v).toLocaleString()}`}>
            <span style={{ transform: `scaleY(${Math.max(0.04, Number(v) / max)})` }} />
            <em>{labels[i]}</em>
          </div>
        ))}
      </div>
    </div>
  )
}

/* A ranked list with a bar behind each row (top channels, top people). */
export function Ranked({ title, rows, unit = 'messages', empty = 'Nothing yet.' }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.messages)))
  return (
    <div className="adm-card chart">
      <strong>{title}</strong>
      {rows.length === 0 && <div className="muted small">{empty}</div>}
      {rows.map((r) => (
        <div key={r.name} className="chart-rank">
          <span className="chart-rank-fill" style={{ transform: `scaleX(${Math.max(0.03, Number(r.messages) / max)})` }} />
          <span className="chart-rank-name">{r.name}</span>
          <span className="muted tiny">{Number(r.messages).toLocaleString()} {unit}</span>
        </div>
      ))}
    </div>
  )
}
