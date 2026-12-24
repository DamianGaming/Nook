import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'

// A small one-time hint that tells people how to put Nook on their home screen.
// iPhone and iPad: Safari has no install button, so we explain Share > Add to Home Screen.
// Android and desktop Chrome: we use the browser's own install prompt.
const KEY = 'nook-install-tip'
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export default function InstallTip() {
  const [mode, setMode] = useState(null)
  const [evt, setEvt] = useState(null)
  useEffect(() => {
    let seen = false
    try { seen = localStorage.getItem(KEY) === '1' } catch { /* ignore */ }
    if (seen || standalone() || !window.matchMedia?.('(pointer: coarse)').matches) return
    if (isIos()) { const t = setTimeout(() => setMode('ios'), 4000); return () => clearTimeout(t) }
    const on = (e) => { e.preventDefault(); setEvt(e); setMode('android') }
    window.addEventListener('beforeinstallprompt', on)
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])
  function close() { setMode(null); try { localStorage.setItem(KEY, '1') } catch { /* ignore */ } }
  if (!mode) return null
  return (
    <div className="install-tip" role="status">
      <Icon name="download" size={20} />
      {mode === 'ios'
        ? <span><strong>Add Nook to your home screen</strong>Tap Share in Safari, then Add to Home Screen. It opens full screen like an app.</span>
        : <span><strong>Install Nook</strong>Open it from your home screen like an app.</span>}
      {mode === 'android' && <button type="button" className="primary small" onClick={async () => { await evt?.prompt(); close() }}>Install</button>}
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={close}><Icon name="x" size={14} /></button>
    </div>
  )
}
