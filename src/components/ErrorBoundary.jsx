import React from 'react'
import { reportError } from '../errorReport.js'

export default class ErrorBoundary extends React.Component {
  state = { failed: false, msg: '' }
  static getDerivedStateFromError(e) { return { failed: true, msg: String(e?.message || e || '').slice(0, 300) } }
  componentDidCatch(error, info) { reportError(Object.assign(error, { stack: `${error?.stack || ''}\n${info?.componentStack || ''}` }), 'render') }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
        <div>
          <h2>Something went wrong</h2>
          <p style={{ opacity: 0.7 }}>The problem has been reported. Reloading usually fixes it.</p>
          {this.state.msg && <p className="muted small" style={{ opacity: 0.6, maxWidth: 480, margin: '0 auto 16px', overflowWrap: 'anywhere' }}>{this.state.msg}</p>}
          <button onClick={() => this.setState({ failed: false, msg: '' })} style={{ marginRight: 8 }}>Try again</button>
          <button onClick={() => location.reload()}>Reload Nook</button>
        </div>
      </div>
    )
  }
}

// Keeps an optional piece of the screen (a banner, a badge row) from taking the whole app down if it fails.
export class Soft extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error, info) { reportError(Object.assign(error, { stack: `${error?.stack || ''}\n${info?.componentStack || ''}` }), 'render') }
  render() { return this.state.failed ? (this.props.fallback ?? null) : this.props.children }
}
