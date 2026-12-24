// Social links on a profile: plain http(s) links, shown as small chips. Nothing is ever fetched from them.
export function normalizeUrl(input) {
  let v = (input || '').trim()
  if (!v) return null
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = `https://${v}`
  try {
    const u = new URL(v)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!u.hostname.includes('.')) return null
    return u.toString().slice(0, 200)
  } catch { return null }
}

export function hostLabel(url) {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    const path = u.pathname.replace(/\/$/, '')
    return path && path.length < 24 ? `${host}${path}` : host
  } catch { return url }
}

export const linksOf = (profile) => (Array.isArray(profile?.socials) ? profile.socials.filter((s) => s?.url && normalizeUrl(s.url)).slice(0, 5) : [])

// Known sites get their own name and a handle taken from the address ("GitHub", "damian"). Anything else shows its domain.
const SITES = [
  [/(^|\.)github\.com$/, 'GitHub', 'code', 1],
  [/(^|\.)(twitter|x)\.com$/, 'X', 'message', 1],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'YouTube', 'play', 1],
  [/(^|\.)twitch\.tv$/, 'Twitch', 'video', 1],
  [/(^|\.)kick\.com$/, 'Kick', 'video', 1],
  [/(^|\.)instagram\.com$/, 'Instagram', 'image', 1],
  [/(^|\.)tiktok\.com$/, 'TikTok', 'video', 1],
  [/(^|\.)reddit\.com$/, 'Reddit', 'message', 2],
  [/(^|\.)steamcommunity\.com$/, 'Steam', 'gamepad', 2],
  [/(^|\.)spotify\.com$/, 'Spotify', 'headphones', 2],
  [/(^|\.)soundcloud\.com$/, 'SoundCloud', 'headphones', 1],
  [/(^|\.)discord\.(gg|com)$/, 'Discord', 'users', 1],
  [/(^|\.)bsky\.app$/, 'Bluesky', 'message', 2],
  [/(^|\.)linkedin\.com$/, 'LinkedIn', 'users', 2],
  [/(^|\.)patreon\.com$/, 'Patreon', 'heart', 1],
  [/(^|\.)ko-fi\.com$/, 'Ko-fi', 'heart', 1],
  [/(^|\.)itch\.io$/, 'itch.io', 'gamepad', 0],
  [/(^|\.)modrinth\.com$/, 'Modrinth', 'gamepad', 2],
  [/(^|\.)curseforge\.com$/, 'CurseForge', 'gamepad', 2],
  [/(^|\.)namemc\.com$/, 'NameMC', 'gamepad', 2],
]
export function siteOf(url) {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '').toLowerCase()
    const parts = u.pathname.split('/').filter(Boolean)
    const hit = SITES.find(([re]) => re.test(host))
    if (!hit) return { name: host, handle: parts.length ? `/${parts.join('/')}`.slice(0, 40) : '', icon: 'globe' }
    const [, name, icon, at] = hit
    // youtube.com/@name, github.com/name, reddit.com/user/name
    const pick = at === 2 ? parts[1] || parts[0] : parts[0]
    return { name, handle: pick ? decodeURIComponent(pick).replace(/^@/, '@').slice(0, 40) : '', icon }
  } catch { return { name: url, handle: '', icon: 'link' } }
}
