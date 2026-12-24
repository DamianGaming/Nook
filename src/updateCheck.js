import { notify } from './dialog.jsx'

/* Tells people when a newer version of the site has been deployed, so a tab left open for days does not run old code.
   The desktop app has its own updater, so it skips this. */
export function startUpdateCheck() {
  if (typeof __BUILD_ID__ === 'undefined' || !import.meta.env.PROD || window.nookDesktop) return () => {}
  let told = false
  async function check() {
    if (told || document.hidden) return
    try {
      const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
      if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return
      const { id } = await r.json()
      if (id && id !== __BUILD_ID__) {
        told = true
        notify('A new version of Nook is ready.', 'info', { duration: 600000, action: { label: 'Refresh', onClick: () => location.reload() } })
      }
    } catch { /* offline: try again later */ }
  }
  const timer = setInterval(check, 10 * 60 * 1000)
  const onVisible = () => { if (!document.hidden) check() }
  document.addEventListener('visibilitychange', onVisible)
  setTimeout(check, 30000)
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
}
