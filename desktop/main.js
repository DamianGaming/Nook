const { app, BrowserWindow, protocol, net, shell, session, desktopCapturer, ipcMain, Menu, Tray, nativeImage, powerMonitor, globalShortcut, powerSaveBlocker } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const { detect, snapshot, exePath, loadGames, loadHidden, key } = require('./detect.js')

const APP_DIR = path.join(__dirname, 'app')
const HOST = 'nook.app'
const ORIGIN = `app://${HOST}`

// The website is served from a private "app://" address, so it behaves exactly as it does online
// (same absolute paths, its own storage, workers, microphone and camera).
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
])

if (!app.requestSingleInstanceLock()) app.quit()
app.setAppUserModelId('gg.megastudios.nook') // lets Windows show proper Nook notifications

// Read before the app is ready: turning off hardware acceleration only works at launch.
try {
  if (JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8')).hardwareAcceleration === false) app.disableHardwareAcceleration()
} catch { /* no saved settings yet */ }
let win = null
let tray = null
let quitting = false
let updateReady = null
let activity = []
const statePath = () => path.join(app.getPath('userData'), 'window.json')
function loadState() {
  try { return JSON.parse(fs.readFileSync(statePath(), 'utf8')) } catch { return {} }
}
function saveState() {
  if (!win || win.isDestroyed()) return
  const b = win.getNormalBounds()
  try { fs.writeFileSync(statePath(), JSON.stringify({ ...b, max: win.isMaximized() })) } catch { /* ignore */ }
}

// Files the build gives a content hash (everything in /assets) never change, so the page may keep them for good.
// index.html and the service worker must always be re-read, or an update would not be noticed.
const fsp = fs.promises
const isFile = async (f) => { try { return (await fsp.stat(f)).isFile() } catch { return false } }
function serveApp() {
  protocol.handle('app', async (req) => {
    const url = new URL(req.url)
    if (url.host !== HOST) return new Response('Not found', { status: 404 })
    let rel = decodeURIComponent(url.pathname)
    if (rel === '/' || rel === '') rel = '/index.html'
    const file = path.normalize(path.join(APP_DIR, rel))
    if (!file.startsWith(APP_DIR)) return new Response('Forbidden', { status: 403 })
    const found = await isFile(file)
    const target = found ? file : path.join(APP_DIR, 'index.html')
    const res = await net.fetch(pathToFileURL(target).toString())
    const headers = new Headers(res.headers)
    headers.set('Cache-Control', found && /^\/assets\//.test(rel) ? 'public, max-age=31536000, immutable' : 'no-cache')
    return new Response(res.body, { status: res.status, headers })
  })
}

function pickSource(sources) {
  // A small window to choose which screen or window to share (Windows has no built-in picker here).
  return new Promise((resolve) => {
    const picker = new BrowserWindow({
      parent: win, modal: true, width: 720, height: 540, minimizable: false, maximizable: false, resizable: false, frame: false, roundedCorners: true,
      autoHideMenuBar: true, title: 'Share your screen', backgroundColor: '#12151e',
      webPreferences: { preload: path.join(__dirname, 'picker-preload.js'), contextIsolation: true, sandbox: true },
    })
    let done = false
    const finish = (id) => {
      if (done) return
      done = true
      ipcMain.removeHandler('picker:list')
      ipcMain.removeAllListeners('picker:choose')
      if (!picker.isDestroyed()) picker.close()
      resolve(sources.find((s) => s.id === id) || null)
    }
    ipcMain.handle('picker:list', () => sources.map((s) => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL(), icon: s.appIcon ? s.appIcon.toDataURL() : null })))
    ipcMain.once('picker:choose', (_e, id) => finish(id))
    picker.on('closed', () => finish(null))
    picker.loadFile(path.join(__dirname, 'picker.html'))
  })
}

function setupPermissions() {
  const ses = session.defaultSession
  const allowed = new Set(['media', 'mediaKeySystem', 'notifications', 'clipboard-sanitized-write', 'fullscreen', 'display-capture', 'speaker-selection', 'audio-capture', 'video-capture'])
  const mine = (wc) => wc && wc.getURL().startsWith(ORIGIN)
  // YouTube's embedded player (used for the call music queue) refuses pages that have no normal web address.
  // The app lives at app://, so give YouTube requests an ordinary https Referer.
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/*', 'https://www.youtube-nocookie.com/*', 'https://s.ytimg.com/*'] }, (d, cb) => {
    d.requestHeaders.Referer = 'https://localhost/'
    cb({ requestHeaders: d.requestHeaders })
  })
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(mine(wc) && allowed.has(perm)))
  ses.setPermissionCheckHandler((wc, perm) => Boolean(wc ? mine(wc) && allowed.has(perm) : allowed.has(perm)))
  ses.setDisplayMediaRequestHandler(async (_req, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 200 }, fetchWindowIcons: true })
      const chosen = sources.length ? await pickSource(sources) : null
      if (!chosen) return callback({})
      callback({ video: chosen, audio: chosen.id.startsWith('screen:') ? 'loopback' : undefined })
    } catch {
      callback({})
    }
  })
}

function createWindow() {
  const st = loadState()
  win = new BrowserWindow({
    width: st.width || 1280, height: st.height || 820, x: st.x, y: st.y, minWidth: 380, minHeight: 560,
    backgroundColor: '#12151e', title: 'Nook', show: false, autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: true, v8CacheOptions: 'bypassHeatCheck' }, // background throttling stays ON (saves battery and CPU) except during a call, see call:active
  })
  if (st.max) win.maximize()
  win.on('hide', () => { try { win.webContents.setBackgroundThrottling(!callBlocker) } catch { /* closed */ } })
  // Started by "Start with Windows" with the tray available: stay quietly in the tray.
  win.once('ready-to-show', () => { if (!(process.argv.includes('--hidden') && tray && settings.startHidden !== false)) win.show() })
  win.on('focus', () => win.flashFrame(false))
  win.on('close', (e) => {
    saveState()
    // Closing the window keeps Nook running in the tray so calls and messages carry on. Quit from the tray menu.
    if (!quitting && tray && settings.closeToTray !== false) { e.preventDefault(); win.hide() }
  })
  win.on('closed', () => { win = null })

  // Links to other websites open in the normal browser, never inside Nook.
  const external = (url) => {
    if (url.startsWith(ORIGIN)) return false
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url)
    return true
  }
  win.webContents.setWindowOpenHandler(({ url }) => (external(url) ? { action: 'deny' } : { action: 'allow' }))
  win.webContents.on('will-navigate', (e, url) => { if (external(url)) e.preventDefault() })
  win.loadURL(`${ORIGIN}/`)
}

const show = () => {
  if (!win) return createWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
app.on('second-instance', show)

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function setupTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 16, height: 16 })
  tray = new Tray(icon)
  tray.setToolTip('Nook')
  const build = () => Menu.buildFromTemplate([
    { label: 'Open Nook', click: show },
    { type: 'separator' },
    { label: 'Show the app I am using (not just games)', type: 'checkbox', checked: settings.shareApps, click: (i) => saveSettings({ shareApps: i.checked }) },
    { label: 'Start with Windows (in the tray)', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--hidden'] }) },
    { label: 'Closing the window keeps Nook in the tray', type: 'checkbox', checked: settings.closeToTray !== false, click: (i) => saveSettings({ closeToTray: i.checked }) },
    { label: 'Use hardware acceleration (restart to apply)', type: 'checkbox', checked: settings.hardwareAcceleration !== false, click: (i) => saveSettings({ hardwareAcceleration: i.checked }) },
    { label: updateReady ? `Restart to update (${updateReady})` : 'Check for updates', click: () => (updateReady ? installUpdate() : checkUpdates(true)) },
    { label: 'Open update log', click: () => { try { if (!fs.existsSync(updateLog())) fs.writeFileSync(updateLog(), 'No update activity yet.\n') } catch { /* ignore */ } shell.openPath(updateLog()) } },
    { type: 'separator' },
    { label: 'Quit Nook', click: () => { quitting = true; app.quit() } },
  ])
  tray.setContextMenu(build())
  tray.on('click', () => (win && win.isVisible() && win.isFocused() ? win.hide() : show()))
  tray.on('right-click', () => tray.setContextMenu(build()))
}

/* Automatic updates from GitHub Releases (only in the installed app).
   Checked shortly after start, then every hour, whenever the window comes back to the front after a while,
   and after the computer wakes from sleep. A failed check is tried again after 2 and then 10 minutes.
   Downloads happen in the background (only the changed parts, when possible) and install when you restart or quit. */
let updater = null
let manualCheck = false
let lastCheck = 0
let checking = false
let retry = 0
let updateState = { state: 'idle', version: null, percent: 0 }
const updateLog = () => path.join(app.getPath('userData'), 'updater.log')
function logUpdate(...a) {
  try {
    const f = updateLog()
    try { if (fs.statSync(f).size > 200000) fs.writeFileSync(f, '') } catch { /* new file */ } // keep the log small
    fs.appendFileSync(f, `${new Date().toISOString()} ${a.map((x) => (x instanceof Error ? x.stack || x.message : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}\n`)
  } catch { /* ignore */ }
}
function setUpdate(patch) {
  updateState = { ...updateState, ...patch, lastCheck }
  send('update:state', updateState)
}
function installUpdate() {
  quitting = true
  // silent install, then start Nook again by itself
  if (updater) updater.quitAndInstall(true, true)
}
function checkUpdates(manual = false) {
  manualCheck = manual === true
  if (!app.isPackaged || !updater) {
    if (manualCheck) send('update:status', { kind: 'info', text: 'Updates are only checked in the installed app.' })
    return
  }
  if (checking || updateReady) {
    if (manualCheck && updateReady) send('update:ready', { version: updateReady })
    return
  }
  checking = true
  lastCheck = Date.now()
  setUpdate({ state: 'checking' })
  updater.checkForUpdates().catch((e) => logUpdate('check failed', e)).finally(() => { checking = false })
}
function scheduleRetry() {
  const wait = [2, 10][retry] // minutes
  retry += 1
  if (wait) setTimeout(() => checkUpdates(false), wait * 60 * 1000).unref?.()
}
function setupUpdates() {
  if (!app.isPackaged) return
  try { updater = require('electron-updater').autoUpdater } catch (e) { logUpdate('electron-updater missing', e); return }
  updater.logger = { info: logUpdate, warn: logUpdate, error: logUpdate, debug: () => {} }
  updater.autoDownload = true
  updater.autoInstallOnAppQuit = true
  updater.allowDowngrade = false
  updater.on('checking-for-update', () => logUpdate('checking'))
  updater.on('update-available', (i) => {
    retry = 0
    logUpdate('available', i.version)
    setUpdate({ state: 'downloading', version: i.version, percent: 0 })
    if (manualCheck) send('update:status', { kind: 'info', text: `Downloading Nook ${i.version}…` })
  })
  updater.on('download-progress', (p) => setUpdate({ state: 'downloading', percent: Math.round(p.percent || 0) }))
  updater.on('update-not-available', () => {
    retry = 0
    logUpdate('up to date')
    setUpdate({ state: 'current' })
    if (manualCheck) send('update:status', { kind: 'info', text: 'Nook is up to date.' })
    manualCheck = false
  })
  updater.on('update-downloaded', (info) => {
    updateReady = info.version
    logUpdate('downloaded', info.version)
    setUpdate({ state: 'ready', version: info.version, percent: 100 })
    send('update:ready', { version: info.version })
    if (tray) tray.setToolTip(`Nook (update ${info.version} ready)`)
  })
  updater.on('error', (e) => {
    logUpdate('error', e)
    setUpdate({ state: 'error' })
    if (manualCheck) send('update:status', { kind: 'error', text: `Could not check for updates: ${String(e?.message || e).split('\n')[0].slice(0, 160)}. The update log has details.` })
    manualCheck = false
    scheduleRetry()
  })
  setTimeout(() => checkUpdates(false), 5000)
  setInterval(() => checkUpdates(false), 60 * 60 * 1000).unref?.()
  // Back in front after a while, or awake after sleep: look again straight away.
  const soon = () => { if (Date.now() - lastCheck > 20 * 60 * 1000) checkUpdates(false) }
  app.on('browser-window-focus', soon)
  powerMonitor.on('resume', () => setTimeout(soon, 10000))
}
ipcMain.handle('update:state', () => ({ ...updateState, lastCheck, version: updateState.version, current: app.getVersion(), packaged: app.isPackaged }))

/* Small settings kept next to the window position. */
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json')
function loadSettings() {
  try { return { shareApps: true, ...JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) } } catch { return { shareApps: true } }
}
let settings = null
function saveSettings(patch) {
  settings = { ...settings, ...patch }
  try { fs.writeFileSync(settingsPath(), JSON.stringify(settings)) } catch { /* ignore */ }
}

/* Global keys for mute and deafen. They work even while Nook is in the background.
   (Push to talk needs to know when a key is RELEASED, which Windows only reports to the focused window,
   so push to talk is handled inside the page and works while Nook is in front.) */
const HOTKEY_ACTIONS = ['mute', 'deafen']
function applyHotkeys() {
  globalShortcut.unregisterAll()
  const failed = []
  for (const action of HOTKEY_ACTIONS) {
    const accel = settings.hotkeys?.[action]
    if (!accel) continue
    let ok = false
    try { ok = globalShortcut.register(accel, () => send('hotkey', { action })) } catch { ok = false }
    if (!ok) failed.push(action)
  }
  return failed
}
ipcMain.handle('hotkeys:get', () => settings.hotkeys || {})
ipcMain.handle('hotkeys:set', (_e, action, accel) => {
  if (!HOTKEY_ACTIONS.includes(action)) return { ok: false, error: 'Unknown key' }
  const clean = typeof accel === 'string' ? accel.trim().slice(0, 60) : ''
  if (clean && !/^[A-Za-z0-9+`\-=\[\]\\;',./]+$/.test(clean)) return { ok: false, error: 'That key combination is not supported.' }
  const old = settings.hotkeys || {}
  saveSettings({ hotkeys: { ...old, [action]: clean } })
  const failed = applyHotkeys()
  if (failed.includes(action)) {
    saveSettings({ hotkeys: { ...old } })
    applyHotkeys()
    return { ok: false, error: 'Another app is already using that combination. Try a different one.' }
  }
  return { ok: true }
})
app.on('will-quit', () => globalShortcut.unregisterAll())

/* Automatic activity: what you are playing, streaming or listening to, and the app you are using.
   Several can be true at once. Checked every 30 seconds. The check is cheap (one quick look at what is running).
   A program's own icon is read once, when it first shows up. */
const iconCache = new Map()
async function iconFor(item) {
  if (!item?.proc) return null
  if (iconCache.has(item.proc)) return iconCache.get(item.proc)
  let data = null
  try {
    const file = item.path || (await exePath(item.proc))
    if (file) {
      const img = await app.getFileIcon(file, { size: 'large' })
      const png = img.isEmpty() ? null : img.resize({ width: 64, height: 64 }).toPNG()
      if (png && png.length < 14000) data = `data:image/png;base64,${png.toString('base64')}`
    }
  } catch { /* no icon is fine */ }
  iconCache.set(item.proc, data)
  return data
}

function startActivity() {
  const games = loadGames(app.getPath('userData'))
  const hidden = loadHidden(app.getPath('userData'))
  let busy = false
  let lastFg = ''      // the program that was in front last time
  let using = null     // the app you are using: only counts once it has stayed in front for a full check
  const tick = async () => {
    if (busy) return
    busy = true
    try {
      const { names, spotify, fg } = await snapshot()
      const procs = names.map((n) => ({ name: n, title: '' }))
      if (spotify) procs.push({ name: 'spotify', title: spotify })

      // The app in front: counted when it stays in front for two checks in a row, so quick alt-tabbing is ignored.
      // Nook itself and the desktop do not replace it. Away from the keyboard for 5 minutes clears it.
      const k = fg ? key(fg.name) : ''
      if (k && k === lastFg) using = fg
      if (k && k !== 'nook' && k !== 'electron') lastFg = k
      let idle = 0
      try { idle = powerMonitor.getSystemIdleTime() } catch { /* unknown */ }
      if (idle > 300) using = null
      const foreground = settings.shareApps ? using : null

      const found = detect(procs, games, { foreground, hidden })
      const sig = (l) => l.map((x) => `${x.type}:${x.name}`).join('|')
      if (sig(found) !== sig(activity)) {
        const next = []
        for (const f of found) next.push({ type: f.type, name: f.name, icon: await iconFor(f) })
        activity = next
        send('activity:update', activity)
      }
    } finally { busy = false }
  }
  // Checked every 30 seconds, every 60 while Nook is hidden, and not at all while the screen is locked,
  // the computer is asleep or you have been away for 10 minutes.
  let paused = false
  const loop = async () => {
    let away = false
    try { away = powerMonitor.getSystemIdleTime() > 600 } catch { /* unknown */ }
    if (!paused && !away) await tick()
    setTimeout(loop, win && win.isVisible() ? 30000 : 60000)
  }
  powerMonitor.on('lock-screen', () => { paused = true })
  powerMonitor.on('suspend', () => { paused = true })
  powerMonitor.on('unlock-screen', () => { paused = false; tick() })
  powerMonitor.on('resume', () => { paused = false; setTimeout(tick, 5000) })
  loop()
}

ipcMain.handle('activity:get', () => activity)
// While you are in a call, Nook must not be slowed down or put to sleep in the background.
let callBlocker = null
ipcMain.on('call:active', (_e, active) => {
  const on = Boolean(active)
  if (win && !win.isDestroyed()) win.webContents.setBackgroundThrottling(!on)
  if (on && callBlocker === null) callBlocker = powerSaveBlocker.start('prevent-app-suspension')
  if (!on && callBlocker !== null) { powerSaveBlocker.stop(callBlocker); callBlocker = null }
})
ipcMain.on('update:install', installUpdate)
ipcMain.on('update:check', () => checkUpdates(true))
let lastUnread = 0
ipcMain.on('unread', (_e, n) => {
  const count = Math.max(0, Number(n) || 0)
  // Flash the taskbar button when something new arrives while Nook is in the background.
  if (count > lastUnread && win && !win.isFocused()) win.flashFrame(true)
  lastUnread = count
  if (tray) tray.setToolTip(count ? `Nook (${count} unread)` : 'Nook')
})
app.on('before-quit', () => { quitting = true })

app.whenReady().then(() => {
  settings = loadSettings()
  applyHotkeys()
  Menu.setApplicationMenu(null)
  serveApp()
  setupPermissions()
  createWindow()
  setupTray()
  setupUpdates()
  startActivity()
  app.on('activate', show)
})
app.on('window-all-closed', () => { if (quitting && process.platform !== 'darwin') app.quit() })
