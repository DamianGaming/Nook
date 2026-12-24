/* The small toolkit that code apps get inside their frame, as `window.nook`.
   Code apps run in a sandboxed frame with no network and no access to your account. Everything they can do goes
   through the messages below, and the host (CodeFrame.jsx) decides what to allow. */

export const SDK_SOURCE = `(function () {
  var pending = {}, n = 0, handlers = {}, ctx = null, waiting = [];
  // Apps have no use for peer connections, so they are taken away. This is not a complete lock on its own: a nested
  // frame would get them back, which is why submitted code with frames is refused and staff read every app.
  ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'WebTransport'].forEach(function (name) {
    try { Object.defineProperty(window, name, { value: undefined, writable: false, configurable: false }); } catch (e) {}
  });
  // While an app is being tested, what goes wrong inside it is passed to the editor.
  function problem(text) { try { parent.postMessage({ nook: 1, problem: String(text).slice(0, 200) }, '*'); } catch (e) {} }
  window.addEventListener('error', function (e) { if (e.message) problem('Error: ' + e.message.replace(/^Uncaught /, '')); });
  window.addEventListener('unhandledrejection', function (e) { problem('Unhandled error: ' + (e.reason && e.reason.message || e.reason)); });
  document.addEventListener('securitypolicyviolation', function (e) { problem('Blocked by the safety rules: ' + e.violatedDirective + (e.blockedURI ? ' ' + e.blockedURI : '')); });
  // Forms work, but never send the page anywhere: the app handles "submit" itself. (The security policy blocks
  // sending too; this just keeps the app from being replaced by an error page.)
  window.addEventListener('submit', function (e) {
    var method = e.submitter && e.submitter.getAttribute('formmethod') || e.target.getAttribute('method') || '';
    if (method.toLowerCase() !== 'dialog') e.preventDefault();
  }, true);
  // Links cannot leave the app. "#part" links scroll to that part.
  window.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href], area[href]');
    if (!a) return;
    e.preventDefault();
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) === '#') { var el = href.length > 1 && document.getElementById(href.slice(1)); if (el) el.scrollIntoView(); }
    else if (!/^javascript:/i.test(href)) nook.toast('Links cannot be opened from inside an app.');
  }, true);
  // The frame has no browser storage of its own, and touching it would crash the app. This stand-in lasts while the
  // app is open; nook.storage and nook.my are what keep things.
  function memory() {
    var m = new Map();
    return { getItem: function (k) { return m.has(String(k)) ? m.get(String(k)) : null; }, setItem: function (k, v) { m.set(String(k), String(v)); },
      removeItem: function (k) { m.delete(String(k)); }, clear: function () { m.clear(); }, key: function (i) { return Array.from(m.keys())[i] || null; }, get length() { return m.size; } };
  }
  ['localStorage', 'sessionStorage'].forEach(function (name) {
    try { Object.defineProperty(window, name, { value: memory(), configurable: false }); } catch (e) {}
  });
  // Browser pop-ups are off in the frame; alert() shows a Nook notice instead.
  window.alert = function (text) { nook.toast(String(text)); };
  function call(method, args) {
    return new Promise(function (resolve, reject) {
      var id = ++n; pending[id] = { resolve: resolve, reject: reject };
      parent.postMessage({ nook: 1, id: id, method: method, args: args || [] }, '*');
    });
  }
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d || !d.nook) return;
    if (d.init) { ctx = d.init; nook.user = ctx.user; nook.group = ctx.group; nook.isManager = !!ctx.isManager; nook.channel = ctx.channel || null; nook.permissions = ctx.permissions || []; var w = waiting; waiting = []; w.forEach(function (cb) { cb(ctx); }); }
    else if (d.id && pending[d.id]) { var p = pending[d.id]; delete pending[d.id]; if (d.error) p.reject(new Error(d.error)); else p.resolve(d.result); }
    else if (d.event) { (handlers[d.event] || []).forEach(function (cb) { try { cb(d.data); } catch (err) { console.error(err); } }); }
  });
  var nook = window.nook = {
    user: null, group: null, isManager: false, channel: null, permissions: [],
    ready: function (cb) { if (ctx) cb(ctx); else waiting.push(cb); },
    storage: {
      get: function (k) { return call('get', [k]); },
      set: function (k, v) { return call('set', [k, v]); },
      delete: function (k) { return call('delete', [k]); },
      list: function () { return call('list'); }
    },
    my: {
      get: function (k) { return call('myGet', [k]); },
      set: function (k, v) { return call('mySet', [k, v]); },
      delete: function (k) { return call('mySet', [k, null]); },
      list: function () { return call('myList'); }
    },
    // Private records: the database gives each person only their own; group managers get all of them.
    records: {
      list: function (kind) { return call('recList').then(function (all) { return kind ? all.filter(function (r) { return r.kind === kind; }) : all; }); },
      add: function (kind, data) { return call('recAdd', [kind, data]); },
      update: function (id, data) { return call('recUpdate', [id, { data: data }]); },
      reply: function (id, reply) { return call('recUpdate', [id, { reply: reply }]); },
      note: function (id, internal) { return call('recUpdate', [id, { internal: internal }]); },
      remove: function (id) { return call('recDelete', [id]); }
    },
    // Settings: everyone reads them, only group managers can change them.
    settings: {
      get: function (k) { return call('cfgList').then(function (all) { return k in all ? all[k] : null; }); },
      set: function (k, v) { return call('cfgSet', [k, v]); },
      delete: function (k) { return call('cfgSet', [k, null]); },
      list: function () { return call('cfgList'); }
    },
    members: function () { return call('members'); },
    post: function (text) { return call('post', [text]); },
    toast: function (text) { return call('toast', [text]); },
    confirm: function (text) { return call('confirm', [text]); },
    on: function (ev, cb) { (handlers[ev] = handlers[ev] || []).push(cb); }
  };
  parent.postMessage({ nook: 1, hello: 1 }, '*');
})();`

export const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; webrtc 'block'; object-src 'none'; form-action 'none'; base-uri 'none'"

const BASE_CSS = `:root{color-scheme:dark;--bg:#151821;--raised:#1b1f2a;--line:rgba(255,255,255,.1);--text:#eef0f6;--text-2:#a6acc0;--accent:#5b6cf0;--danger:#ff6b7d;--success:#5fdc97;--radius:10px}
*{box-sizing:border-box}body{margin:0;padding:16px;overflow-x:hidden;overflow-wrap:anywhere;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
h1,h2,h3{margin:0 0 8px}button,input,textarea,select{font:inherit;color:inherit;border-radius:var(--radius)}
button{background:var(--accent);border:0;padding:8px 14px;cursor:pointer;font-weight:600}button:hover{filter:brightness(1.1)}button:disabled{opacity:.5;cursor:default}
button.ghost{background:var(--raised);border:1px solid var(--line)}input,textarea,select{background:var(--raised);border:1px solid var(--line);padding:8px 10px;max-width:100%}
.card{background:var(--raised);border:1px solid var(--line);border-radius:var(--radius);padding:12px}.muted{color:var(--text-2)}`

export function buildDoc(code) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${BASE_CSS}</style><script>${SDK_SOURCE}</script></head><body>${code}</body></html>`
}

/* A starting point people can edit: a counter everyone in the group presses together. */
export const STARTER_CODE = `<h2>Group counter</h2>
<p class="muted">Everyone in the group shares this number.</p>
<p style="font-size:40px;font-weight:700;margin:8px 0" id="n">0</p>
<button id="add">Add one</button>
<button id="share" class="ghost">Tell the channel</button>
<script>
  let count = 0
  const show = () => { document.getElementById('n').textContent = count }
  async function load() { const all = await nook.storage.list(); count = all.count || 0; show() }
  document.getElementById('add').onclick = async () => { count += 1; show(); await nook.storage.set('count', count) }
  document.getElementById('share').onclick = () => nook.post('The counter is at ' + count).catch((e) => nook.toast(e.message))
  nook.on('storage', (all) => { count = all.count || 0; show() })
  nook.ready(load)
</script>`

/* A second starting point: private support tickets. Members see only their own; managers see and answer all. */
export const TICKETS_CODE = `<h2>Support tickets</h2>
<p class="muted" id="who"></p>
<form id="new" class="card">
  <input id="title" placeholder="What do you need help with?" maxlength="120" required style="width:100%">
  <p><button>Open ticket</button></p>
</form>
<div id="list"></div>
<script>
  const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text || ''; if (cls) e.className = cls; return e }
  const fail = (e) => nook.toast(e.message)
  async function load() {
    const tickets = await nook.records.list('ticket')
    const list = document.getElementById('list')
    list.replaceChildren(...tickets.map((t) => {
      const card = el('div', '', 'card')
      card.style.marginTop = '8px'
      card.append(el('b', t.data.title), el('div', t.ownerName + ' - ' + (t.reply.status || 'Open'), 'muted'))
      if (t.reply.text) card.append(el('p', 'Reply: ' + t.reply.text))
      // Hiding the button is only for tidiness: the database refuses replies from anyone who is not a manager.
      if (nook.isManager) {
        const input = el('input'); input.placeholder = 'Reply to this ticket'
        const send = el('button', 'Send and close')
        send.onclick = () => nook.records.reply(t.id, { text: input.value, status: 'Closed' }).then(load, fail)
        card.append(input, send)
      }
      return card
    }))
  }
  document.getElementById('new').onsubmit = (e) => {
    e.preventDefault()
    const title = document.getElementById('title')
    nook.records.add('ticket', { title: title.value }).then(() => { title.value = ''; return load() }, fail)
  }
  nook.on('records', load)
  nook.ready(() => {
    document.getElementById('who').textContent = nook.isManager ? 'You see every ticket.' : 'Only you and the group managers can see your tickets.'
    load().catch(fail)
  })
</script>`
