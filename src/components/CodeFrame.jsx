import { useEffect, useMemo, useRef } from 'react'
import { buildDoc } from '../appSdk.js'

/* Runs a code app. The frame is sandboxed to scripts, forms and pointer lock (for games): no same-origin,
   no popups, no downloads, no top navigation. Its content-security-policy blocks every network request, including
   sending a form anywhere (form-action 'none'). The only way out is the message bridge below, and
   each call is checked here. `api` provides list/set/del/myList/mySet/members/post/toast/confirm; the preview in the
   editor passes an in-memory one. The server checks every permission again, so nothing here is the only lock. */
export default function CodeFrame({ code, ctx, api, height = 420, poll = true, onProblem }) {
  // A burst guard: an app stuck in a loop must not flood the page or the database.
  const calls = useRef([])
  const ref = useRef(null)
  const doc = useMemo(() => buildDoc(code), [code])
  const store = useRef({})
  // What the app last saw of records and settings, once it has asked for them, so changes can be announced.
  const seen = useRef({})
  const problemRef = useRef(onProblem)
  problemRef.current = onProblem
  const ctxRef = useRef(ctx)
  const apiRef = useRef(api)
  ctxRef.current = ctx
  apiRef.current = api

  useEffect(() => {
    const frame = ref.current
    if (!frame) return undefined
    let alive = true
    const send = (m) => { try { frame.contentWindow?.postMessage({ nook: 1, ...m }, '*') } catch { /* frame is gone */ } }
    const watch = async (name, read) => {
      if (seen.current[name] === undefined) return
      try {
        const next = JSON.stringify(await read())
        if (alive && next !== seen.current[name]) { seen.current[name] = next; send({ event: name, data: JSON.parse(next) }) }
      } catch { /* try again on the next tick */ }
    }
    const note = (name, value) => { seen.current[name] = JSON.stringify(value) }
    const refresh = async (emit) => {
      if (emit) { watch('records', () => apiRef.current.recList()); watch('settings', () => apiRef.current.cfgList()) }
      try {
        const next = await apiRef.current.list()
        if (!alive) return
        if (!next) return
        if (JSON.stringify(next) !== JSON.stringify(store.current)) { store.current = next || {}; if (emit) send({ event: 'storage', data: store.current }) }
      } catch { /* try again on the next tick */ }
    }
    async function onMessage(e) {
      if (e.source !== frame.contentWindow) return // only our own frame
      const d = e.data
      if (!d || d.nook !== 1) return
      if (d.hello) { await refresh(false); send({ init: ctxRef.current }); return }
      if (typeof d.problem === 'string') { problemRef.current?.(d.problem.slice(0, 200)); return }
      if (!d.id) return
      const args = Array.isArray(d.args) ? d.args : []
      try {
        const now = Date.now()
        calls.current = calls.current.filter((t) => now - t < 10000)
        if (calls.current.length >= 80) throw new Error('This app is asking too often. Wait a moment.')
        calls.current.push(now)
        let result = null
        if (d.method === 'get') result = store.current[String(args[0])] ?? null
        else if (d.method === 'list') result = store.current
        else if (d.method === 'set') {
          const k = String(args[0] ?? ''); const v = args[1] === undefined ? null : args[1]
          await apiRef.current.set(k, v)
          store.current = { ...store.current, [k]: v }
        } else if (d.method === 'delete') {
          const k = String(args[0] ?? '')
          await apiRef.current.del(k)
          const { [k]: _gone, ...rest } = store.current
          store.current = rest
        } else if (d.method === 'myList') result = await apiRef.current.myList()
        else if (d.method === 'myGet') result = (await apiRef.current.myList())[String(args[0])] ?? null
        else if (d.method === 'mySet') await apiRef.current.mySet(String(args[0] ?? ''), args[1] === undefined ? null : args[1])
        else if (d.method === 'recList') { result = await apiRef.current.recList(); note('records', result) }
        else if (d.method === 'recAdd') result = await apiRef.current.recAdd(String(args[0] ?? ''), args[1] ?? {})
        else if (d.method === 'recUpdate') await apiRef.current.recUpdate(String(args[0] ?? ''), args[1] || {})
        else if (d.method === 'recDelete') await apiRef.current.recDelete(String(args[0] ?? ''))
        else if (d.method === 'cfgList') { result = await apiRef.current.cfgList(); note('settings', result) }
        else if (d.method === 'cfgSet') await apiRef.current.cfgSet(String(args[0] ?? ''), args[1] === undefined ? null : args[1])
        else if (d.method === 'members') result = await apiRef.current.members()
        else if (d.method === 'post') await apiRef.current.post(String(args[0] ?? ''))
        else if (d.method === 'toast') apiRef.current.toast(String(args[0] ?? '').slice(0, 200))
        else if (d.method === 'confirm') result = await apiRef.current.confirm(String(args[0] ?? '').slice(0, 300))
        else throw new Error('Unknown method')
        send({ id: d.id, result })
      } catch (err) { problemRef.current?.(`Refused: ${err?.message || d.method}`); send({ id: d.id, error: err?.message || 'Something went wrong' }) }
    }
    window.addEventListener('message', onMessage)
    const t = poll ? setInterval(() => { if (!document.hidden) refresh(true) }, 5000) : null
    return () => { alive = false; window.removeEventListener('message', onMessage); if (t) clearInterval(t) }
  }, [doc, poll])

  return <iframe ref={ref} className="code-frame" title="App" sandbox="allow-scripts allow-forms allow-pointer-lock" srcDoc={doc} referrerPolicy="no-referrer" style={{ height }} />
}
