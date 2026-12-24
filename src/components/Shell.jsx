import { desktop, storeActivityIcon } from '../desktop.js'
import { loadPrefs, modeOf, usePrefsVersion } from '../notifPrefs.js'
import { notify, promptDialog, confirmDialog } from '../dialog.jsx'
import { play } from '../sounds.js'
import { openContext } from '../contextmenu.jsx'
import { Suspense, lazy, useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { supabase } from '../supabase.js'
import Avatar, { GroupIcon } from './Avatar.jsx'
import { Soft } from './ErrorBoundary.jsx'
import NoticeBanner from './NoticeBanner.jsx'
import Home from './Home.jsx'
import Icon, { Logo } from './Icon.jsx'
import Chat from './Chat.jsx'
import ChanIcon from './ChanIcon.jsx'
import Mascot from './Mascot.jsx'
import { PERM_KEYS } from '../perms.js'
import Forum from './Forum.jsx'
import { jump } from '../jump.js'
import { usePresenceVersion, statusOf } from '../presence.jsx'
import { startUpdateCheck } from '../updateCheck.js'
import { CallBar, CallButtons, CallStage, CallOverlays } from '../call/CallUI.jsx'
import VoiceCard from '../call/VoiceCard.jsx'
import GroupSidebar from './GroupSidebar.jsx'
import { useCall } from '../call/CallProvider.jsx'
import { useVoiceRoster } from '../call/useVoiceRoster.js'
import { modItems } from '../moderation.js'
import { takePendingJoin } from '../pendingJoin.js'
import { InviteCard, previewText } from '../embeds.jsx'
import { useGroupApps, appItems } from '../useGroupApps.js'
import { restrictions } from '../restrict.js'
import { reportApp } from '../appReport.js'
import { Modal } from './Modals.jsx'
import { ProfileEditor, ProfileCard, UserMenu, GroupModal, Friends, GroupSettings, ChannelSettings, AdminPanel, InviteModal, DevPortal, Welcome, Shortcuts, Events, MentionsInbox, GroupTools, prefetchModals } from '../lazyModals.js'
import { ClockTag } from './Clock.jsx'
import { useRoles, RoleIcon } from './Roles.jsx'
import { statusExpired } from '../status.js'
import { Name } from '../cosmetics.jsx'
import { activityText } from '../status.js'
import { mentionsMe } from '../mentions.js'
import { initKeys, isSealed } from '../e2ee.js'
import { E2eeHost } from './Encryption.jsx'
import { useEvents, whenText } from './Events.jsx'
import { useMentions, readSeen as readMentionsSeen } from './MentionsInbox.jsx'
import QuickSwitch from './QuickSwitch.jsx'
import { signOutCurrent } from '../accounts.js'

function ChanLead({ c }) {
  return <span className="lead-icon lead-chan"><ChanIcon c={c} size={18} /></span>
}

function Count({ n }) {
  if (!n) return null
  return <span className="count">{n > 99 ? '99+' : n}</span>
}

const AppScreen = lazy(() => import('./AppModule.jsx'))
const AppInfo = lazy(() => import('./AppLibrary.jsx').then((m) => ({ default: m.AppInfo })))
const GroupApps = lazy(() => import('./AppLibrary.jsx').then((m) => ({ default: m.GroupApps })))

export default function Shell({ session, profile, reloadProfile }) {
  const me = session.user
  useEffect(() => { prefetchModals() }, [])
  useEffect(() => { loadPrefs() }, [])
  const prefsVersion = usePrefsVersion()
  const chanGroupRef = useRef({})

  const [groups, setGroups] = useState([])
  const [dms, setDms] = useState([])
  const [chanGroup, setChanGroup] = useState({})
  const [unread, setUnread] = useState({})
  const [tip, setTip] = useState(null) // hover card for a group in the rail
  const [mentions, setMentions] = useState({}) // target id -> true when someone @mentioned you there while you were away
  const [lastMsg, setLastMsg] = useState({})
  const [dmCats, setDmCats] = useState([]) // your own DM categories
  const [dmCatOf, setDmCatOf] = useState({}) // chat id -> category id
  const [dragDm, setDragDm] = useState(null) // chat being dragged
  const [dragCat, setDragCat] = useState(null) // category being dragged
  const [dropOn, setDropOn] = useState(null) // category id (or 'none') it would land in
  const [hiddenDms, setHiddenDms] = useState(() => new Set()) // chats the person closed; a new message brings them back
  const [view, setView] = useState({ type: 'home' })
  const [channelId, setChannelId] = useState(null)
  const [appOpen, setAppOpen] = useState(null) // { gid, id } of the app part on the main screen
  const [appInfo, setAppInfo] = useState(null)
  const [detail, setDetail] = useState({ categories: [], channels: [], members: [] })
  const [modal, setModal] = useState(null)
  useEffect(() => { const c = takePendingJoin(); if (c) setModal({ invite: c }) }, [])
  const [navOpen, setNavOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [switcher, setSwitcher] = useState(false)
  const [showKeys, setShowKeys] = useState(false)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSwitcher((v) => !v) }
      else if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(input|textarea|select)$/i.test(e.target?.tagName || '') && !e.target?.isContentEditable) { e.preventDefault(); setShowKeys((v) => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const [online, setOnline] = useState(navigator.onLine)
  const [friends, setFriends] = useState([])
  const call = useCall()

  // Automatic activity, shown as a list: what the desktop app finds (games, music, streaming, the app you are using)
  // plus calls and screen sharing. Several can be true at once. It never touches an activity you set yourself,
  // and it is refreshed every few minutes so it disappears by itself if the app closes.
  const autoOn = profile.activity_auto !== false
  const callKind = call.active?.kind
  const callTitle = call.active?.title
  const sharing = Boolean(call.active && call.local?.screen)
  const [detected, setDetected] = useState([])
  useEffect(() => {
    if (!desktop) return undefined
    const set = (a) => setDetected(Array.isArray(a) ? a : a ? [a] : [])
    desktop.getActivity().then(set, () => {})
    return desktop.onActivity(set)
  }, [])
  const want = useMemo(() => {
    if (!autoOn) return []
    const out = detected.map((d) => ({ t: d.type, n: d.name, icon: d.icon || null }))
    if (call.active) {
      // DM calls stay private: the other person's name is not published.
      const callName = String((callKind === 'group' ? callTitle : 'a private call') || 'a call').slice(0, 60)
      out.push({ t: sharing ? 'sharing' : 'calling', n: callName, icon: null })
    }
    return out.slice(0, 6)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOn, Boolean(call.active), callKind, callTitle, sharing, detected])
  const wantRef = useRef(want)
  wantRef.current = want
  const profRef2 = useRef(profile)
  profRef2.current = profile
  useEffect(() => {
    let live = true
    const cur0 = profRef2.current
    // An older version kept one automatic activity in the single-activity fields; tidy that up once.
    if (cur0.activity_src === 'auto') {
      supabase.from('profiles').update({ activity_type: null, activity_name: null, activity_at: null, activity_src: null, activity_icon: null }).eq('id', me.id).then(() => reloadProfile())
    }
    const sameAs = (list) => {
      const have = Array.isArray(profRef2.current.activities) ? profRef2.current.activities : []
      return have.length === list.length && have.every((e, i) => e.t === list[i].t && e.n === list[i].n)
    }
    const push = async () => {
      const list = wantRef.current
      if (sameAs(list)) return
      const have = Array.isArray(profRef2.current.activities) ? profRef2.current.activities : []
      const now = new Date().toISOString()
      const entries = []
      for (const w of list) {
        let icon = null
        if (w.icon) { try { icon = await storeActivityIcon(me.id, w.icon) } catch { icon = null } }
        const old = have.find((e) => e.t === w.t && e.n === w.n)
        entries.push({ t: w.t, n: w.n, i: icon, s: old?.s || now }) // the start time carries over, so the timer keeps counting
      }
      if (!live || wantRef.current !== list) return
      supabase.from('profiles').update({ activities: entries, activity_seen: now }).eq('id', me.id).then(() => reloadProfile())
    }
    push()
    if (!want.length) return () => { live = false }
    const beat = setInterval(() => {
      if (wantRef.current.length) supabase.from('profiles').update({ activity_seen: new Date().toISOString() }).eq('id', me.id).then(() => {})
    }, 4 * 60 * 1000)
    return () => { live = false; clearInterval(beat) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want])

  // Desktop extras: taskbar flash and tooltip for unread messages, and an "update ready" prompt.
  const unreadSum = useMemo(() => Object.values(unread).reduce((n, v) => n + (v || 0), 0), [unread])
  useEffect(() => { desktop?.setUnread(unreadSum) }, [unreadSum])
  useEffect(() => {
    if (!desktop) return undefined
    const offReady = desktop.onUpdate(({ version }) => notify(`Nook ${version} is ready to install.`, 'info', { duration: 20000, action: { label: 'Restart', onClick: () => desktop.installUpdate() } }))
    const offStatus = desktop.onUpdateStatus?.(({ kind, text }) => notify(text, kind === 'error' ? 'error' : 'info'))
    return () => { offReady?.(); offStatus?.() }
  }, [])

  // Tell the desktop app when a call is on, so it is not slowed down or put to sleep in the background.
  const inCall = Boolean(call.active)
  useEffect(() => { desktop?.setCallActive?.(inCall) }, [inCall])

  const loadFriends = useCallback(async () => {
    const { data: f } = await supabase.from('friendships').select('*')
    const rows = f || []
    const ids = [...new Set(rows.map((x) => (x.requester === me.id ? x.addressee : x.requester)))]
    let profs = {}
    if (ids.length) {
      const { data: p } = await supabase.from('profiles').select('*').in('id', ids)
      profs = Object.fromEntries((p || []).map((x) => [x.id, x]))
    }
    setFriends(rows.map((x) => { const oid = x.requester === me.id ? x.addressee : x.requester; return { ...x, incoming: x.addressee === me.id, other: profs[oid] } }).filter((x) => x.other))
  }, [me.id])

  const loadLists = useCallback(async () => {
    const [{ data: gm }, { data: d }, { data: ch }] = await Promise.all([
      supabase.from('group_members').select('*, groups(*)').eq('user_id', me.id),
      supabase.from('dms').select('*').or(`user_a.eq.${me.id},user_b.eq.${me.id}`),
      supabase.from('channels').select('id, group_id'),
    ])
    setGroups((gm || []).filter((r) => r.groups).map((r) => ({ ...r.groups, role: r.role, perms: r.perms || [], rules_ok_at: r.rules_ok_at ?? null })))
    setChanGroup(Object.fromEntries((ch || []).map((c) => [c.id, c.group_id])))
    const others = (d || []).map((x) => (x.user_a === me.id ? x.user_b : x.user_a))
    let profs = {}
    if (others.length) {
      const { data: p } = await supabase.from('profiles').select('*').in('id', others)
      profs = Object.fromEntries((p || []).map((x) => [x.id, x]))
    }
    setDms((d || []).map((x) => ({ ...x, other: profs[x.user_a === me.id ? x.user_b : x.user_a] })))
    const { data: hid, error: hidErr } = await supabase.from('dm_hidden').select('dm_id')
    if (!hidErr) setHiddenDms(new Set((hid || []).map((r) => r.dm_id)))
    const [{ data: cats, error: catErr }, { data: items }] = await Promise.all([
      supabase.from('dm_categories').select('id, name, position, collapsed').order('position'),
      supabase.from('dm_category_items').select('dm_id, category_id'),
    ])
    if (!catErr) { setDmCats(cats || []); setDmCatOf(Object.fromEntries((items || []).map((r) => [r.dm_id, r.category_id]))) }
  }, [me.id])

  // Chats touched locally while a count was being fetched keep their local value, so a slow answer can never bring back an old badge.
  const touched = useRef({})
  const pendingMarks = useRef(new Set())
  const loadUnread = useCallback(async () => {
    // Let any "mark as read" still on its way land first, otherwise the server could answer with the old count.
    if (pendingMarks.current.size) await Promise.allSettled([...pendingMarks.current])
    const started = Date.now()
    const [{ data }, men] = await Promise.all([
      supabase.rpc('unread_counts'),
      supabase.rpc('mention_counts', { uname: profileRef.current.username }).then((r) => r, () => ({ data: null })),
    ])
    if (!data) return
    if (men?.data) setMentions(Object.fromEntries(men.data.filter((r) => Number(r.mentions) > 0 && !(r.target_id === activeRef.current && !document.hidden && document.hasFocus())).map((r) => [r.target_id, true])))
    const map = Object.fromEntries(data.map((r) => [r.target_id, Number(r.unread)]))
    const here = activeRef.current
    const looking = !document.hidden && document.hasFocus()
    if (here && map[here] && looking) {
      map[here] = 0
      touched.current[here] = Date.now()
      const p = Promise.resolve(supabase.rpc('mark_read', { target: here })).finally(() => pendingMarks.current.delete(p))
      pendingMarks.current.add(p)
    }
    setUnread((cur) => {
      for (const [id, at] of Object.entries(touched.current)) if (at >= started) map[id] = cur[id] || 0
      return map
    })
  }, [])

  useEffect(() => { initKeys(me.id).catch(() => {}) }, [me.id])

  // Site-wide announcement from staff
  const [notice, setNotice] = useState(null)
  // Update notes arrive as a message from Nook, once per person.
  useEffect(() => { supabase.rpc('nook_send_updates').then(() => {}, () => {}) }, [])
  useEffect(() => {
    const show = (data) => {
      if (data && typeof data !== 'object') data = null
      let seen = null
      try { seen = localStorage.getItem('nook-notice') } catch { /* ignore */ }
      const ended = data?.expires_at && new Date(data.expires_at) < new Date()
      setNotice(data?.body && !ended && seen !== data.updated_at ? data : null)
    }
    const check = async () => {
      const r = await supabase.rpc('current_notice')
      if (!r.error) return show(r.data)
      const t = await supabase.from('site_notice').select('body, level, updated_at').eq('id', 1).maybeSingle() // before update_v85.sql
      if (!t.error) show(t.data)
    }
    check()
    const onVis = () => { if (document.visibilityState === 'visible') check() }
    const poll = setInterval(onVis, 60000) // picks up a new announcement, or one that ended, without a refresh
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('nook:notice', check)
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('nook:notice', check) }
  }, [])

  useEffect(() => {
    loadLists()
    loadUnread()
    loadFriends()
  }, [loadLists, loadUnread, loadFriends])

  // Friend requests and accepted friends show up live
  useEffect(() => {
    let t
    const ch = supabase
      .channel(`friends-${me.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => {
        clearTimeout(t)
        t = setTimeout(() => { loadFriends(); loadLists() }, 150)
      })
      .subscribe()
    return () => { clearTimeout(t); supabase.removeChannel(ch) }
  }, [me.id, loadFriends, loadLists])

  useEffect(() => {
    const up = () => { setOnline(true); loadLists(); loadUnread() }
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [loadLists, loadUnread])

  const groupId = view.type === 'group' ? view.id : null

  async function setNickname(m) {
    const mine = m.user_id === me.id
    const v = await promptDialog({ title: mine ? 'Your nickname in this group' : `Nickname for ${m.profile?.real_name || m.profile?.display_name || m.profile?.username}`, body: mine ? 'Only shows in this group. Leave it empty to use your usual name.' : 'Only shows in this group. Leave it empty to remove it.', value: m.nickname || '', maxLength: 32, placeholder: m.profile?.real_name || m.profile?.display_name || '', confirmLabel: 'Save', allowEmpty: true })
    if (v === null) return
    const { error } = await supabase.rpc('set_nickname', { gid: groupId, uid: m.user_id, nick: v })
    error ? notify(/function|schema cache/i.test(error.message) ? 'Nicknames need update_v69.sql to be run first.' : error.message, 'error') : loadGroup()
  }

  const loadGroup = useCallback(async () => {
    if (!groupId) return
    const memberCols = 'user_id, role, perms, extra_perms, role_ids, role_color, timeout_until'
    const [{ data: cats }, { data: chans }, first] = await Promise.all([
      supabase.from('categories').select('*').eq('group_id', groupId).order('position'),
      supabase.from('channels').select('*').eq('group_id', groupId).order('position'),
      supabase.from('group_members').select(`${memberCols}, nickname`).eq('group_id', groupId),
    ])
    // Nicknames come from update_v69.sql; until it has been run, the list still loads without them.
    const mem = first.error ? (await supabase.from('group_members').select(memberCols).eq('group_id', groupId)).data : first.data
    let profs = {}
    if (mem?.length) {
      const { data: p } = await supabase.from('profiles').select('*').in('id', mem.map((m) => m.user_id))
      profs = Object.fromEntries((p || []).map((x) => [x.id, x]))
    }
    const top = (chans || []).filter((c) => !c.parent_id)
    setDetail({
      categories: cats || [],
      channels: top,
      posts: (chans || []).filter((c) => c.parent_id),
      // Webhooks are not people: they never show in the member list, the count or @ suggestions (their profiles are kept so their posts still show a name).
      hooks: (mem || []).filter((m) => profs[m.user_id]?.is_webhook).map((m) => profs[m.user_id]),
      members: (mem || []).filter((m) => !profs[m.user_id]?.is_webhook).map((m) => ({ ...m, profile: profs[m.user_id] })).sort((a, b) => (a.role === 'founder' ? -1 : b.role === 'founder' ? 1 : 0)),
    })
    setChanGroup((prev) => ({ ...prev, ...Object.fromEntries((chans || []).map((c) => [c.id, groupId])) }))
    setChannelId((cur) => (chans?.some((c) => c.id === cur) ? cur : top[0]?.id || null))
  }, [groupId])

  useEffect(() => {
    setDetail({ categories: [], channels: [], members: [] })
    loadGroup()
    if (!groupId) return
    // A drag-and-drop save changes many rows at once, so wait a moment and reload once.
    let timer
    const soon = () => { clearTimeout(timer); timer = setTimeout(loadGroup, 200) }
    const ch = supabase
      .channel(`group-${groupId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'channels', filter: `group_id=eq.${groupId}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: `group_id=eq.${groupId}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` }, soon)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${groupId}` }, () => loadLists())
      .subscribe()
    return () => { clearTimeout(timer); supabase.removeChannel(ch) }
  }, [groupId, loadGroup])

  const group = groups.find((g) => g.id === groupId)
  const isFounder = group?.role === 'founder'
  const can = useMemo(() => {
    const all = PERM_KEYS
    const everything = isFounder || Boolean(group?.perms?.includes('admin')) // the owner and Administrators have every power
    return Object.fromEntries(all.map((k) => [k, everything || Boolean(group?.perms?.includes(k))]))
  }, [isFounder, group?.perms])
  const canRoles = Boolean(isFounder || can.roles)
  const channel = detail.channels.find((c) => c.id === channelId) || detail.posts?.find((c) => c.id === channelId)
  const { apps: groupApps, places: appPlaces, reload: reloadApps } = useGroupApps(view.type === 'group' ? groupId : null)
  useEffect(() => { setAppOpen(null) }, [channelId, groupId])
  const openPart = view.type === 'group' && appOpen?.gid === groupId ? appItems(groupApps, appPlaces).find((x) => x.id === appOpen.id) : null
  // Staff can freeze a group or time someone out at any moment, so this is re-read now and then.
  const reloadRef = useRef(reloadProfile)
  reloadRef.current = reloadProfile
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) { loadLists(); reloadRef.current?.() } }, 90000)
    return () => clearInterval(t)
  }, [loadLists])
  const myMember = view.type === 'group' ? detail.members.find((m) => m.user_id === me.id) : null
  const limits = restrictions({ profile, group: view.type === 'group' ? group : null, member: myMember, isFounder })
  const canManageApps = Boolean(isFounder || can.customize)
  const appActions = (x) => [
    { label: 'About this app', icon: 'info', onClick: () => setAppInfo(x.app) },
    { label: 'Report app', icon: 'flag', onClick: () => reportApp(x.app) },
  ]
  const parentForum = channel?.parent_id ? detail.channels.find((c) => c.id === channel.parent_id) : null
  const dm = view.type === 'dm' ? dms.find((d) => d.id === view.id) : null
  const activeTarget = view.type === 'dm' ? view.id : view.type === 'group' ? channelId : null

  // Roles shown as their own section in the member list (set per role in group settings), the rest under "Members".
  useEffect(() => startUpdateCheck(), [])
  // Sends scheduled messages that are due (the server also does it every minute when pg_cron is on).
  useEffect(() => {
    const run = () => { if (!document.hidden) supabase.rpc('deliver_due_scheduled').then(() => {}, () => {}) }
    run()
    const t = setInterval(run, 60000)
    return () => clearInterval(t)
  }, [])
  const [roles, reloadRoles] = useRoles(groupId)
  useEffect(() => { if (groupId) reloadRoles() }, [detail.members])
  const presenceVer = usePresenceVersion()
  // Like Discord: people who are on now are grouped by their displayed roles, everyone else sits under Offline.
  const memberSections = useMemo(() => {
    const on = (m) => statusOf(m.user_id) !== 'offline'
    const taken = new Set()
    const out = []
    for (const r of roles.filter((x) => x.hoist)) {
      const list = detail.members.filter((m) => !taken.has(m.user_id) && on(m) && (m.role_ids || []).includes(r.id))
      list.forEach((m) => taken.add(m.user_id))
      if (list.length) out.push({ id: r.id, title: r.name, color: r.color, icon: r.icon, members: list })
    }
    const online = detail.members.filter((m) => !taken.has(m.user_id) && on(m))
    if (online.length) out.push({ id: 'online', title: 'Online', color: null, members: online })
    const off = detail.members.filter((m) => !on(m))
    if (off.length) out.push({ id: 'offline', title: 'Offline', color: null, off: true, members: off })
    return out
  }, [roles, detail.members, presenceVer])
  async function toggleRole(m, rid) {
    const has = m.role_ids || []
    const next = has.includes(rid) ? has.filter((x) => x !== rid) : [...has, rid]
    const { error } = await supabase.rpc('set_member_roles', { gid: groupId, uid: m.user_id, rids: next })
    if (error) return notify(error.message, 'error')
    loadGroup()
  }

  const roomSpec =
    view.type === 'dm' && dm?.other
      ? { key: `dm:${dm.id}`, kind: 'dm', id: dm.id, title: dm.other.display_name || dm.other.username || 'Call', otherId: dm.other.id }
      : view.type === 'group' && group
        ? { key: `gr:${group.id}`, kind: 'group', id: group.id, groupId: group.id, title: `${group.name} voice` }
        : null

  const voice = useVoiceRoster(useMemo(() => groups.map((g) => g.id), [groups]))

  // Welcome message and rules: shown when you open a group that has them, until you have seen them (and accepted the rules).
  const [welcomeOpen, setWelcomeOpen] = useState(false)
  const welcomeSkipped = useRef(new Set())
  const needsRules = Boolean(group && group.rules?.trim() && !group.rules_ok_at && group.role !== 'founder')
  const [mentionList, mentionUnread, reloadMentions, seeMentions] = useMentions(true)
  const [mentionSeenAt, setMentionSeenAt] = useState(readMentionsSeen)
  // Ask the database to delete expired (disappearing) messages every couple of minutes.
  useEffect(() => {
    const run = () => { if (!document.hidden) supabase.rpc('purge_expired').then(() => {}, () => {}) }
    run()
    const t = setInterval(run, 120000)
    return () => clearInterval(t)
  }, [])
  // Reminders you set on messages: check every 30 seconds while Nook is open.
  useEffect(() => {
    let live = true
    const check = async () => {
      if (document.hidden) return
      const { data, error } = await supabase.rpc('take_due_reminders')
      if (!live || error || !data?.length) return
      for (const r of data) {
        const where = r.channel_id ? `${r.group_name} · #${r.channel_name}` : 'a private chat'
        const body = r.content ? `${where}: ${previewText(r.content)}` : `Reminder from ${where}`
        notify(body, 'info', { duration: 20000, action: { label: 'Open', onClick: () => { if (r.dm_id) setView({ type: 'dm', id: r.dm_id }); else { setView({ type: 'group', id: r.group_id }); setChannelId(r.channel_id) } } } })
        try { if (localStorage.getItem('nook-notify') === '1' && 'Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Reminder', { body }) } catch { /* ignore */ }
      }
    }
    check()
    const t = setInterval(check, 30000)
    const vis = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', vis)
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [])
  const [groupEvents, reloadEvents] = useEvents(view.type === 'group' ? groupId : null)
  const soonEvent = groupEvents.find((e) => e.mine && (new Date(e.starts_at) - Date.now()) < 15 * 60000 && (new Date(e.starts_at) - Date.now()) > -60 * 60000)
  const [pickRoles, setPickRoles] = useState([]) // roles people may choose for themselves (set up by the founder)
  useEffect(() => {
    setPickRoles([])
    if (!group || group.role === 'founder') return
    let live = true
    supabase.from('group_roles').select('id, name, color').eq('group_id', group.id).eq('pickable', true).order('created_at')
      .then(({ data, error }) => { if (live && !error) setPickRoles(data || []) })
    return () => { live = false }
  }, [group?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!group || (!group.welcome?.trim() && !needsRules && pickRoles.length === 0)) { setWelcomeOpen(false); return }
    let seen = false
    try { seen = localStorage.getItem(`nook-welcomed-${group.id}`) === '1' } catch { /* private mode */ }
    if (needsRules ? !welcomeSkipped.current.has(group.id) : !seen && !welcomeSkipped.current.has(group.id)) setWelcomeOpen(true)
  }, [group?.id, group?.welcome, group?.rules, needsRules, pickRoles.length]) // eslint-disable-line react-hooks/exhaustive-deps
  // People in voice in groups other than the one you are looking at: fetch their names and pictures once.
  const [voiceProfs, setVoiceProfs] = useState({})
  useEffect(() => {
    const need = [...new Set(Object.values(voice).flat())].filter((id) => !voiceProfs[id] && !memberById[id])
    if (!need.length) return
    supabase.from('profiles').select('*').in('id', need).then(({ data }) => { if (data) setVoiceProfs((cur) => ({ ...cur, ...Object.fromEntries(data.map((p) => [p.id, p])) })) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice])
  const memberById = useMemo(() => Object.fromEntries([...(detail.hooks || []), ...detail.members.map((m) => m.profile)].filter(Boolean).map((p) => [p.id, p])), [detail.members, detail.hooks])

  // Keep the latest values available to the realtime handler without resubscribing
  const activeRef = useRef(null)
  const profileRef = useRef(profile)
  profileRef.current = profile
  const dmsRef = useRef([])
  activeRef.current = activeTarget
  dmsRef.current = dms

  // Jump to the room a call belongs to (from the sidebar bar, header pill, or after accepting a ring)
  const openCallRoom = useCallback(async (spec) => {
    if (spec.kind === 'dm') {
      if (!dmsRef.current.some((d) => d.id === spec.id)) await loadLists()
      setView({ type: 'dm', id: spec.id })
    } else {
      setView({ type: 'group', id: spec.groupId })
    }
    setNavOpen(false)
  }, [loadLists])
  useEffect(() => {
    if (call.active?.navigate) openCallRoom(call.active)
  }, [call.active, openCallRoom])

  const markRead = useCallback((t) => {
    if (!t) return
    touched.current[t] = Date.now()
    const p = Promise.resolve(supabase.rpc('mark_read', { target: t })).finally(() => pendingMarks.current.delete(p))
    pendingMarks.current.add(p)
    setUnread((u) => (u[t] ? { ...u, [t]: 0 } : u))
    setMentions((x) => (x[t] ? { ...x, [t]: false } : x))
  }, [])

  useEffect(() => {
    markRead(activeTarget)
    const onFocus = () => markRead(activeRef.current)
    // Coming back to the tab: clear what you are looking at, then refresh the counts for everything else.
    const onVisible = () => {
      if (document.hidden) return
      markRead(activeRef.current)
      loadUnread()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [activeTarget, markRead, loadUnread])

  // Leaving a chat you were looking at counts as having read it, even if a late message event is still on its way.
  useEffect(() => {
    const t = activeTarget
    return () => { if (t && !document.hidden && document.hasFocus()) markRead(t) }
  }, [activeTarget, markRead])

  // After a message arrives that we did not see, ask the server for the true counts a moment later.
  const refreshTimer = useRef(0)
  useEffect(() => () => clearTimeout(refreshTimer.current), [])
  const soonUnread = useCallback(() => {
    clearTimeout(refreshTimer.current)
    refreshTimer.current = setTimeout(loadUnread, 900)
  }, [loadUnread])

  // Global inbox: unread counts, new DMs, desktop notifications
  useEffect(() => {
    async function notify(m) {
      if (localStorage.getItem('nook-notify') !== '1' || !('Notification' in window) || Notification.permission !== 'granted') return
      const { data } = await supabase.from('profiles').select('display_name, username').eq('id', m.author_id).maybeSingle()
      try {
        new Notification(data?.display_name || data?.username || 'New message', { body: isSealed(m.content) ? 'Sent you a message' : mentionsMe(m.content, profileRef.current.username) ? `Mentioned you: ${previewText(m.content)}` : (previewText(m.content) || 'Sent an attachment'), tag: m.channel_id || m.dm_id })
      } catch { /* ignore */ }
    }
    const ch = supabase
      .channel('inbox')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => {
        const m = p.new
        const tid = m.channel_id || m.dm_id
        setLastMsg((prev) => ({ ...prev, [tid]: m.created_at }))
        if (m.dm_id) setHiddenDms((h) => { if (!h.has(m.dm_id)) return h; const n = new Set(h); n.delete(m.dm_id); return n })
        if (m.author_id === me.id) return
        const seen = activeRef.current === tid && document.hasFocus() && !document.hidden
        if (seen) {
          markRead(tid)
        } else {
          touched.current[tid] = Date.now()
          setUnread((u) => ({ ...u, [tid]: (u[tid] || 0) + 1 }))
          const mention = Boolean(m.channel_id && mentionsMe(m.content, profileRef.current.username))
          if (mention) setMentions((x) => ({ ...x, [tid]: true }))
          soonUnread()
          // Notification settings: "all" makes noise for everything, "mentions" only when you are mentioned, "none" never.
          const mode = modeOf({ channelId: m.channel_id, groupId: chanGroupRef.current[m.channel_id], dmId: m.dm_id })
          if (mode === 'all' || (mode === 'mentions' && mention)) { play('message'); notify(m) }
        }
        if (m.dm_id && !dmsRef.current.some((d) => d.id === m.dm_id)) loadLists()
      })
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [me.id, markRead, loadLists, soonUnread])

  // A custom status can be set to clear itself.
  useEffect(() => {
    if (!profile.status_expires_at) return undefined
    const clear = async () => {
      await supabase.from('profiles').update({ status_text: '', status_icon: '', status_expires_at: null }).eq('id', me.id)
      reloadProfile()
    }
    const ms = new Date(profile.status_expires_at) - Date.now()
    if (statusExpired(profile)) { clear(); return undefined }
    const t = setTimeout(clear, Math.min(ms, 2 ** 31 - 1))
    return () => clearTimeout(t)
  }, [profile.status_expires_at, me.id, reloadProfile])

  const pendingIn = friends.filter((f) => f.status === 'pending' && f.incoming).length
  // Chats you muted (or set to mentions only) do not show a number; an @mention still shows its red dot.
  const unreadShown = useMemo(() => {
    const out = {}
    for (const [t, n] of Object.entries(unread)) {
      if (!n) continue
      const mode = modeOf({ channelId: t, groupId: chanGroup[t], dmId: t })
      if (mode === 'all') out[t] = n
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread, chanGroup, prefsVersion])
  chanGroupRef.current = chanGroup
  const unreadTotal = Object.values(unreadShown).reduce((a, b) => a + b, 0)
  useEffect(() => {
    document.title = unreadTotal ? `(${unreadTotal > 99 ? '99+' : unreadTotal}) Nook` : 'Nook'
  }, [unreadTotal])

  const dmIds = new Set(dms.map((d) => d.id))
  const homeUnread = Object.entries(unreadShown).reduce((s, [t, n]) => (dmIds.has(t) ? s + n : s), 0)
  const groupUnread = (gid) => Object.entries(unreadShown).reduce((s, [t, n]) => (chanGroup[t] === gid ? s + n : s), 0)

  const sortedDms = useMemo(
    () => dms.filter((d) => !hiddenDms.has(d.id) || (view.type === 'dm' && view.id === d.id)).sort((a, b) => new Date(lastMsg[b.id] || b.created_at) - new Date(lastMsg[a.id] || a.created_at)),
    [dms, lastMsg, hiddenDms, view]
  )

  async function dmCatCall(fn, args, ok) {
    const { error } = await supabase.rpc(fn, args)
    if (error) return notify(error.message.includes('Could not find') ? 'Run update_v83.sql in Supabase first.' : error.message)
    if (ok) notify(ok)
    await loadLists()
  }
  async function newDmCategory(then) {
    const name = await promptDialog({ title: 'New category', placeholder: 'Friends', confirmLabel: 'Create', maxLength: 24 })
    if (!name || !name.trim()) return
    const { data, error } = await supabase.rpc('create_dm_category', { cname: name.trim() })
    if (error) return notify(error.message.includes('Could not find') ? 'Run update_v83.sql in Supabase first.' : error.message)
    if (then) await supabase.rpc('move_dm_to_category', { did: then, cid: data })
    await loadLists()
  }
  async function renameDmCategory(c) {
    const name = await promptDialog({ title: 'Rename category', value: c.name, confirmLabel: 'Save', maxLength: 24 })
    if (name && name.trim() && name.trim() !== c.name) dmCatCall('rename_dm_category', { cid: c.id, cname: name.trim() })
  }
  async function deleteDmCategory(c) {
    if (await confirmDialog({ title: `Delete ${c.name}?`, body: 'The chats in it stay in your list.', confirmLabel: 'Delete', danger: true })) dmCatCall('delete_dm_category', { cid: c.id })
  }
  function moveDmCategory(c, d) {
    const ids = dmCats.map((x) => x.id), i = ids.indexOf(c.id), j = i + d
    if (j < 0 || j >= ids.length) return
    ids.splice(i, 1); ids.splice(j, 0, c.id)
    setDmCats((cs) => ids.map((id) => cs.find((x) => x.id === id)))
    dmCatCall('reorder_dm_categories', { ids })
  }
  function toggleDmCategory(c) {
    setDmCats((cs) => cs.map((x) => (x.id === c.id ? { ...x, collapsed: !x.collapsed } : x)))
    supabase.rpc('set_dm_category_collapsed', { cid: c.id, c: !c.collapsed }).then(() => {}, () => {})
  }

  async function closeDm(d) {
    const was = hiddenDms
    setHiddenDms((h) => new Set(h).add(d.id))
    if (view.type === 'dm' && view.id === d.id) setView({ type: 'home' })
    const { error } = await supabase.rpc('close_dm', { did: d.id })
    if (error) {
      setHiddenDms(was)
      notify(/close_dm|schema cache/i.test(error.message) ? 'Run update_v82.sql in Supabase to close chats.' : error.message, 'error')
    }
  }

  // Drag a chat onto a category to file it, or onto the plain list to take it out.
  async function dropDm(cid) {
    const id = dragDm
    setDragDm(null); setDropOn(null)
    if (!id || (dmCatOf[id] || null) === cid) return
    const before = dmCatOf
    setDmCatOf((m) => { const n = { ...m }; if (cid) n[id] = cid; else delete n[id]; return n })
    const { error } = await supabase.rpc('move_dm_to_category', { did: id, cid })
    if (error) { setDmCatOf(before); notify(error.message.includes('Could not find') ? 'Run update_v83.sql in Supabase first.' : error.message, 'error') }
  }
  const dmCatMove = (id, cid) => { setDragDm(id); return dropDm(cid) }
  function dropCat(targetId) {
    const id = dragCat
    setDragCat(null); setDropOn(null)
    if (!id || id === targetId) return
    const ids = dmCats.map((x) => x.id)
    ids.splice(ids.indexOf(id), 1)
    ids.splice(ids.indexOf(targetId), 0, id)
    setDmCats((cs) => ids.map((x) => cs.find((c) => c.id === x)))
    dmCatCall('reorder_dm_categories', { ids })
  }
  const dropProps = (cid) => ({
    onDragOver: (e) => { if (dragCat && cid) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dropOn !== cid) setDropOn(cid); return } if (dragDm) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dropOn !== (cid || 'none')) setDropOn(cid || 'none') } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropOn((v) => (v === (cid || 'none') ? null : v)) },
    onDrop: (e) => { e.preventDefault(); e.stopPropagation(); if (dragCat) dropCat(cid); else dropDm(cid) },
  })

  async function openDM(userId) {
    const { data, error } = await supabase.rpc('start_dm', { other: userId })
    if (error) return notify(error.message, 'error')
    if (hiddenDms.has(data)) { supabase.rpc('reopen_dm', { did: data }).then(() => {}, () => {}); setHiddenDms((h) => { const n = new Set(h); n.delete(data); return n }) }
    await loadLists()
    setView({ type: 'dm', id: data })
    setNavOpen(false)
  }

  function pick(v, ch) {
    setAppOpen(null)
    setView(v)
    if (ch) setChannelId(ch)
    setNavOpen(false)
  }

  const inRoom = Boolean(call.active && roomSpec && call.active.key === roomSpec.key)
  const showWelcome = view.type === 'home' || (view.type === 'dm' && !dm) || (view.type === 'group' && !channel)

  return (
    <div className="app-wrap">
{notice && <Soft><NoticeBanner level={notice.level} body={notice.body} onDismiss={() => { try { localStorage.setItem('nook-notice', String(notice.updated_at)) } catch { /* ignore */ } setNotice(null) }} /></Soft>}
    <div className="app">
      {!online && <div className="offline"><Icon name="wifioff" size={14} /> You are offline. Reconnecting when your connection returns.</div>}
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}
      {profile.banned_at && <div className="offline banned" role="alert"><Icon name="ban" size={14} /> Your account is suspended{profile.ban_reason ? `: ${profile.ban_reason}` : ''}. You can read messages but not send them.</div>}
      <nav className={`nav ${navOpen ? 'open' : ''}`}>
        <div className="rail">
          <button className={`rail-btn home ${view.type !== 'group' ? 'on' : ''}`} title="Home and messages" onClick={() => pick({ type: 'home' })}>
            <Logo size={40} />
            {view.type === 'group' && homeUnread > 0 && <span className="count rail-count">{homeUnread > 99 ? '99+' : homeUnread}</span>}
          </button>
          <div className="rail-sep" />
          {groups.map((g) => (
            <button key={g.id} className={`rail-btn ${groupId === g.id ? 'on' : ''}`} title={voice[g.id]?.length ? undefined : `${g.name}${g.frozen_at ? ' (frozen by Nook staff)' : ''}`} onClick={() => pick({ type: 'group', id: g.id })} onContextMenu={(e) => openContext(e, [
                groupUnread(g.id) > 0 && { label: 'Mark group as read', icon: 'check', onClick: () => Object.keys(unreadShown).filter((t) => chanGroup[t] === g.id && unreadShown[t] > 0).forEach((t) => markRead(t)) },
                { label: 'Open group', icon: 'users', onClick: () => pick({ type: 'group', id: g.id }) },
                { label: 'Group settings', icon: 'sliders', onClick: () => { pick({ type: 'group', id: g.id }); setModal('settings') } },
                (g.role === 'founder' || g.perms?.includes('customize') || g.perms?.includes('admin')) && { label: 'Apps', icon: 'grid', onClick: () => { pick({ type: 'group', id: g.id }); setModal({ appsFor: g }) } },
                'sep',
                { label: 'Copy group name', icon: 'copy', onClick: () => navigator.clipboard?.writeText(g.name).then(() => notify('Copied.'), () => notify('Could not copy.', 'error')) },
                { label: 'Copy group ID', icon: 'copy', onClick: () => navigator.clipboard?.writeText(g.id).then(() => notify('Group ID copied.'), () => notify('Could not copy.', 'error')) },
              ])} onMouseEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ id: g.id, x: r.right + 10, y: r.top + r.height / 2 }) }} onMouseLeave={() => setTip(null)} onFocus={(e) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ id: g.id, x: r.right + 10, y: r.top + r.height / 2 }) }} onBlur={() => setTip(null)}>
              <GroupIcon group={g} size={40} />
              {g.frozen_at && <span className="rail-frozen" role="img" aria-label="Frozen by Nook staff"><Icon name="lock" size={10} /></span>}
              {groupId !== g.id && groupUnread(g.id) > 0 && <span className={`rail-dot ${Object.keys(mentions).some((t) => mentions[t] && chanGroup[t] === g.id) ? 'mention' : ''}`} />}
              {(voice[g.id]?.length || 0) > 0 && <span className="rail-voice" aria-label={`${voice[g.id].length} in voice`}><Icon name="headphones" size={10} />{voice[g.id].length}</span>}
            </button>
          ))}
          <button className="rail-btn add" title="Create or join a group" onClick={() => setModal('group')}>
            <Icon name="plus" size={18} />
          </button>
        </div>

        {tip && voice[tip.id]?.length > 0 && (
          <div className="rail-pop" role="tooltip" style={{ left: tip.x, top: tip.y }}>
            <strong>{groups.find((g) => g.id === tip.id)?.name}</strong><span className="muted tiny">In voice now</span>
            {voice[tip.id].slice(0, 8).map((uid) => { const p = memberById[uid] || voiceProfs[uid]; return <span className="rail-pop-row" key={uid}><Avatar profile={p || { id: uid, username: '?' }} size={20} /><span className="ellipsis">{p ? (p.display_name || p.username) : 'Someone'}</span></span> })}
            {voice[tip.id].length > 8 && <span className="muted tiny">and {voice[tip.id].length - 8} more</span>}
          </div>
        )}
        <div className="side">
          {view.type !== 'group' ? (
            <>
              <div className="side-head">
                <strong>Messages</strong>
                <button className="icon-btn" title="Mentions" aria-label="Mentions" onClick={() => { setMentionSeenAt(readMentionsSeen()); reloadMentions(); setModal('mentions') }}><Icon name="bell" size={16} />{mentionUnread > 0 && <span className="count pip">{mentionUnread > 9 ? '9+' : mentionUnread}</span>}</button>
                <button className="icon-btn" title="Friends" aria-label="Friends" onClick={() => setModal('friends')}><Icon name="users" size={16} />{pendingIn > 0 && <span className="count pip">{pendingIn}</span>}</button>
              </div>
              <div className="side-list">
                {groups.some((g) => voice[g.id]?.length) && (
                  <div className="live-now">
                    <div className="cat-label static"><span>In voice now</span></div>
                    {groups.filter((g) => voice[g.id]?.length).map((g) => (
                      <button key={g.id} className="row-btn live-row" onClick={() => pick({ type: 'group', id: g.id })} title={`Open ${g.name}`}>
                        <GroupIcon group={g} size={28} />
                        <span className="live-text"><span className="ellipsis">{g.name}</span><span className="avatar-stack">{voice[g.id].slice(0, 5).map((uid) => <Avatar key={uid} profile={memberById[uid] || voiceProfs[uid] || { id: uid, username: '?' }} size={18} />)}{voice[g.id].length > 5 && <i>+{voice[g.id].length - 5}</i>}</span></span>
                        <span className="live-pill static">{voice[g.id].length}</span>
                      </button>
                    ))}
                  </div>
                )}
                {sortedDms.length === 0 && (
                  <div className="empty-side"><Mascot mood="sleepy" size={64} animated /><span>{dms.length ? 'No open chats. Message a friend to start one.' : 'No chats yet. Add a friend and they will show up here.'}</span><button className="primary small" onClick={() => setModal('friends')}>Add a friend</button></div>
                )}
                {(() => {
                  const renderDm = (d) => (
                  <div key={d.id} className={`dm-row${dragDm === d.id ? ' dragging' : ''}`} draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', d.id); setDragDm(d.id) }} onDragEnd={() => { setDragDm(null); setDropOn(null) }}>
                      <button className={`row-btn ${view.type === 'dm' && view.id === d.id ? 'on' : ''} ${unreadShown[d.id] && view.id !== d.id ? 'unread' : ''}`} onClick={() => pick({ type: 'dm', id: d.id })}
                        onContextMenu={(e) => openContext(e, [
                          { label: 'Open chat', icon: 'message', onClick: () => pick({ type: 'dm', id: d.id }) },
                          d.other && { label: 'View profile', icon: 'user', onClick: () => setModal({ profile: d.other }) },
                          unreadShown[d.id] > 0 && { label: 'Mark as read', icon: 'check', onClick: () => markRead(d.id) },
                          d.other && { label: 'Copy user ID', icon: 'copy', onClick: () => navigator.clipboard?.writeText(d.other.id).then(() => notify('User ID copied.'), () => {}) },
                          'sep',
                          ...dmCats.filter((c) => c.id !== dmCatOf[d.id]).map((c) => ({ label: `Move to ${c.name}`, icon: 'folder', onClick: () => { setDragDm(d.id); dmCatMove(d.id, c.id) } })),
                          dmCatOf[d.id] && { label: 'Remove from category', icon: 'x', onClick: () => dmCatMove(d.id, null) },
                          { label: 'New category with this chat', icon: 'plus', onClick: () => newDmCategory(d.id) },
                          'sep',
                          { label: 'Close chat', icon: 'x', onClick: () => closeDm(d) },
                        ])}>
                        <Avatar profile={d.other} size={28} status />
                        <span className="ellipsis">{d.other ? <Name profile={d.other} /> : 'Unknown'}</span>
                        {view.id !== d.id && <Count n={unreadShown[d.id]} />}
                      </button>
                      <button type="button" className="icon-btn dm-close" aria-label={`Close chat with ${d.other?.display_name || d.other?.username || 'this person'}`} title="Close chat" onClick={() => closeDm(d)}><Icon name="x" size={14} /></button>
                    </div>
                  )
                  const plain = sortedDms.filter((d) => !dmCats.some((c) => c.id === dmCatOf[d.id]))
                  return (
                    <>
                      <div className={`dm-plain${dropOn === 'none' ? ' drop' : ''}${dragDm && dmCatOf[dragDm] ? ' armed' : ''}`} {...dropProps(null)}>
                        {dragDm && dmCatOf[dragDm] && <span className="dm-drop-hint">Drop here to take it out of its category</span>}
                        {plain.map(renderDm)}
                      </div>
                      {dmCats.map((c) => {
                        const list = sortedDms.filter((d) => dmCatOf[d.id] === c.id)
                        const unread = list.reduce((n, d) => n + (unreadShown[d.id] || 0), 0)
                        const i = dmCats.indexOf(c)
                        return (
                          <div key={c.id} className={`dm-cat${dropOn === c.id ? (dragCat ? ' drop-cat' : ' drop') : ''}${dragCat === c.id ? ' dragging' : ''}`} {...dropProps(c.id)}>
                            <button type="button" className="cat-label dm-cat-head" draggable onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); setDragCat(c.id) }} onDragEnd={() => { setDragCat(null); setDropOn(null) }} aria-expanded={!c.collapsed} onClick={() => toggleDmCategory(c)}
                              onContextMenu={(e) => openContext(e, [
                                { label: c.collapsed ? 'Expand' : 'Collapse', icon: c.collapsed ? 'chevdown' : 'chevup', onClick: () => toggleDmCategory(c) },
                                { label: 'Rename category', icon: 'pencil', onClick: () => renameDmCategory(c) },
                                i > 0 && { label: 'Move up', icon: 'chevup', onClick: () => moveDmCategory(c, -1) },
                                i < dmCats.length - 1 && { label: 'Move down', icon: 'chevdown', onClick: () => moveDmCategory(c, 1) },
                                'sep',
                                { label: 'Delete category', icon: 'trash', danger: true, onClick: () => deleteDmCategory(c) },
                              ])}>
                              <Icon name={c.collapsed ? 'chevright' : 'chevdown'} size={12} />
                              <span className="ellipsis">{c.name}</span>
                              {c.collapsed && unread > 0 && <Count n={unread} />}
                            </button>
                            {!c.collapsed && list.map(renderDm)}
                            {!c.collapsed && list.length === 0 && <span className="muted tiny dm-cat-empty">Drag a chat here.</span>}
                          </div>
                        )
                      })}
                      <button type="button" className="ghost small dm-cat-add" onClick={() => newDmCategory()}><Icon name="plus" size={14} /> New category</button>
                    </>
                  )
                })()}
              </div>
            </>
          ) : (
            <>
              <div className={`side-head ${group?.banner_url ? 'has-banner' : ''}`} style={{ ...(group?.banner_url ? { '--gb': `url(${group.banner_url})` } : {}), ...(group?.accent ? { '--ga': group.accent } : {}) }}>
                <strong className="ellipsis" title={group?.description || undefined}>{group?.name}</strong>
                <button className="icon-btn" title="Events" aria-label="Events" onClick={() => setModal('events')}><Icon name="calendar" size={16} />{groupEvents.length > 0 && <span className="ev-count">{groupEvents.length}</span>}</button>
                {(group?.tools || []).length > 0 && <button className="icon-btn" title="Tools" aria-label="Tools" onClick={() => setModal('tools')}><Icon name="check" size={16} /></button>}
                {pickRoles.length > 0 && <button className="icon-btn" title="Pick your roles" aria-label="Pick your roles" onClick={() => setWelcomeOpen(true)}><Icon name="users" size={16} /></button>}
                <button className="icon-btn" title="Group settings" onClick={() => setModal('settings')}><Icon name="sliders" size={16} /></button>
              </div>
              {group?.frozen_at && <div className="side-restrict" role="status"><Icon name="lock" size={14} /><span>Frozen by Nook staff</span></div>}
              {roomSpec && <VoiceCard key={`v-${groupId}`} spec={roomSpec} ids={voice[groupId] || []} memberById={memberById} />}
              <GroupSidebar key={`s-${groupId}`} group={group} detail={detail} channelId={openPart ? null : channelId} apps={groupApps} places={appPlaces} openApp={openPart?.id} canManageApps={canManageApps} onAppsChanged={reloadApps}
                onOpenApp={(a, part) => { setAppOpen({ gid: groupId, id: `app:${a.id}:${part.key}` }); setNavOpen(false) }} onAppInfo={setAppInfo} onAppReport={reportApp} unread={unreadShown} mentions={mentions} isFounder={can.channels} onChannelSettings={(c) => setModal({ channelSettings: c })} onPick={(id) => pick(view, id)} onChanged={loadGroup} />
            </>
          )}

          <CallBar onOpen={openCallRoom} />
          <div className="me-bar">
            {menuOpen && (
              <Suspense fallback={null}>
                <UserMenu profile={profile} reload={reloadProfile} onClose={() => setMenuOpen(false)} onEdit={() => setModal({ settings: 'profile' })} onVoice={() => setModal({ settings: 'voice' })} onDev={() => setModal('dev')} onSignOut={() => signOutCurrent(profile.id)} onHome={() => { window.location.hash = '#/home' }} />
              </Suspense>
            )}
            <button className="me-btn" onClick={() => setMenuOpen((v) => !v)} title="Your profile, status and settings" aria-haspopup="menu" aria-expanded={menuOpen}>
              <Avatar profile={profile} size={32} status />
              <span className="me-text">
                <strong className="ellipsis">{profile.display_name || profile.username}</strong>
                <span className="muted tiny ellipsis">{profile.status_text || `@${profile.username}`}</span>
              </span>
            </button>
            {profile.badges?.includes('staff') && <button className="icon-btn staff-btn" title="Staff panel" aria-label="Staff panel" onClick={() => setModal('admin')}><Icon name="shield" size={16} /></button>}
            <button className="icon-btn" title="Settings" aria-label="Settings" onClick={() => setModal({ settings: 'profile' })}><Icon name="settings" size={16} /></button>
          </div>
        </div>
      </nav>

      <a className="skip-link" href="#messages-end" onClick={(e) => { e.preventDefault(); document.querySelector('.composer textarea, .messages')?.focus?.() }}>Skip to the conversation</a>
      <main className="main" id="main">
        {inRoom && <CallStage />}
        {view.type === 'dm' && dm && (
          <Chat
            key={dm.id}
            target={{ dm_id: dm.id }}
            restriction={limits[0]}
            unreadOnOpen={unread[dm.id] || 0}
            onInviteJoined={async (gid) => { await loadLists(); setView({ type: 'group', id: gid }) }}
            title={dm.other?.display_name || dm.other?.username || 'Chat'}
            subtitle={dm.other?.status_text}
            lead={<Avatar profile={dm.other} size={28} status />}
            me={me}
            myName={profile.username}
            peopleList={[dm.other, profile].filter(Boolean)}
            otherId={dm.other?.id}
            onOpenProfile={(p) => setModal({ profile: p })}
            onMenu={() => setNavOpen(true)}
            headerExtra={<CallButtons spec={roomSpec} onOpen={openCallRoom} />}
          />
        )}
        {view.type === 'group' && soonEvent && (() => {
          const w = whenText(soonEvent.starts_at)
          return <div className="rules-bar" role="status"><Icon name="clock" size={15} /><span><strong>{soonEvent.title}</strong> {w.rel === 'happening now' ? 'is happening now' : `starts ${w.rel}`}.</span><button className="primary small" onClick={() => setModal('events')}>Open</button></div>
        })()}
        {view.type === 'group' && needsRules && (
          <div className="rules-bar" role="status"><Icon name="shield" size={15} /><span>Read and accept this group's rules to start posting.</span><button className="primary small" onClick={() => setWelcomeOpen(true)}>Read the rules</button></div>
        )}
        {openPart && (
          <Soft><AppScreen key={openPart.id} group={group} app={openPart.app} part={openPart.part} channelId={channelId} onClose={() => setAppOpen(null)} onMenu={() => setNavOpen(true)} onInfo={() => setAppInfo(openPart.app)} menuItems={() => appActions(openPart)} canManage={canManageApps}
            onAllow={async () => { const { error } = await supabase.rpc('app_allow', { gid: groupId, aid: openPart.app.id }); if (error) notify(error.message, 'error'); else reloadApps() }} /></Soft>
        )}
        {!openPart && view.type === 'group' && channel?.kind === 'forum' && !channel.parent_id && (
          <Forum key={channel.id} channel={channel} me={me} canModerate={Boolean(can.forum || can.channels || can.messages)} onOpen={async (id) => { await loadGroup(); setChanGroup((p) => ({ ...p, [id]: groupId })); setChannelId(id) }} onMenu={() => setNavOpen(true)} />
        )}
        {!openPart && view.type === 'group' && channel && !(channel.kind === 'forum' && !channel.parent_id) && (
          <Chat
            key={channel.id}
            target={{ channel_id: channel.id }}
            onJumpChannel={(cid) => setChannelId(cid)}
            title={channel.parent_id ? channel.title || channel.name : channel.name}
            subtitle={channel.parent_id ? `Post in #${parentForum?.name || 'forum'}` : channel.topic}
            onEditTopic={can.channels ? async () => {
              const topic = await promptDialog({ title: `Topic for #${channel.name}`, value: channel.topic || '', maxLength: 120, placeholder: 'What is this channel for?' })
              if (topic === null) return
              const { error } = await supabase.from('channels').update({ topic: topic.trim().slice(0, 120) }).eq('id', channel.id)
              error ? notify(error.message, 'error') : loadGroup()
            } : undefined}
            me={me}
            isFounder={can.messages}
            canPinMsgs={can.messages || can.pin}
            canAnnounce={can.announce}
            unreadOnOpen={unread[channel.id] || 0}
            onInviteJoined={async (gid) => { await loadLists(); setView({ type: 'group', id: gid }) }}
            canMembers={can.members}
            onModerated={loadGroup}
            groupId={groupId}
            myName={profile.username}
            members={detail.members}
            restriction={limits[0]}
            rules={{ kind: channel.kind, read_only: channel.read_only, slowmode: channel.slowmode, limited: Boolean(channel.post_roles?.length) }}
            lead={channel.parent_id ? <button type="button" className="icon-btn" title="Back to the forum" aria-label="Back to the forum" onClick={() => setChannelId(channel.parent_id)}><Icon name="reply" size={18} /></button> : <ChanLead c={channel} />}
            onOpenProfile={(p) => setModal({ profile: p })}
            onMenu={() => setNavOpen(true)}
            headerExtra={
              <>
                {channel.parent_id && (can.forum || can.channels || can.messages || channel.created_by === me.id) ? (
              <button type="button" className="icon-btn" title="Post options" aria-label="Post options" aria-haspopup="menu" onClick={(e) => {
                const mod = Boolean(can.forum || can.channels || can.messages)
                const call = (pin, lock) => supabase.rpc('set_forum_post', { pid: channel.id, pin, lock }).then(({ error }) => (error ? notify(error.message, 'error') : loadGroup()))
                openContext(e, [
                  mod && { label: channel.pinned ? 'Unpin post' : 'Pin post', icon: 'pin', onClick: () => call(!channel.pinned, null) },
                  { label: channel.read_only ? 'Unlock replies' : 'Lock replies', icon: channel.read_only ? 'unlock' : 'lock', onClick: () => call(null, !channel.read_only) },
                  'sep',
                  { label: 'Delete post', icon: 'trash', danger: true, onClick: async () => {
                    if (!(await confirmDialog({ title: 'Delete this post?', body: 'The post and all its replies will be removed.', confirmLabel: 'Delete', danger: true }))) return
                    const { error } = await supabase.rpc('delete_forum_post', { pid: channel.id })
                    if (error) return notify(error.message, 'error')
                    setChannelId(channel.parent_id); loadGroup()
                  } },
                ])
              }}><Icon name="sliders" size={17} /></button>
            ) : undefined}
                {!inRoom && <CallButtons spec={roomSpec} onOpen={openCallRoom} />}
                <button className="icon-btn" title="Members" onClick={() => setMembersOpen((v) => !v)}><Icon name="users" size={17} /></button>
              </>
            }
          />
        )}
        {showWelcome && (
          <section className="chat">
            <header className="chat-head">
              <button className="icon-btn only-mobile" onClick={() => setNavOpen(true)} aria-label="Open menu"><Icon name="menu" size={18} /></button>
              <strong>Welcome to Nook</strong>
            </header>
            <Soft><Home profile={profile} groups={groups} dms={sortedDms} friends={friends} unread={unreadShown} onOpen={(v) => pick(v)} onModal={setModal}
              steps={[
                { id: 'pic', title: 'Add a profile picture', hint: 'So friends know it is you.', cta: 'Set up', done: Boolean(profile.avatar_url), onClick: () => setModal({ settings: 'profile' }) },
                { id: 'friend', title: 'Add a friend', hint: 'Search by username.', cta: 'Add', done: friends.length > 0, onClick: () => setModal('friends') },
                { id: 'group', title: 'Create or join a group', hint: 'Channels, roles and calls for your people.', cta: 'Start', done: groups.length > 0, onClick: () => setModal('group') },
              ]} /></Soft>
          </section>
        )}
      </main>

      {view.type === 'group' && (
        <aside className={`members ${membersOpen ? 'open' : ''}`}>
          <div className="side-head">
            <strong>Members <span className="muted">{detail.members.length}</span></strong>
            <button className="icon-btn only-mobile" onClick={() => setMembersOpen(false)}><Icon name="x" size={16} /></button>
          </div>
          <div className="side-list">
            {memberSections.map((sec) => (
              <div key={sec.id} className={`member-sec${sec.off ? ' off' : ''}`}>
                {sec.title && <div className="member-sec-head" style={sec.color ? { '--rc': sec.color } : undefined}>{sec.color && (sec.icon ? <span className="role-ico" style={{ color: sec.color }} aria-hidden="true"><RoleIcon icon={sec.icon} size={13} /></span> : <span className="role-dot" style={{ background: sec.color, width: 8, height: 8 }} aria-hidden="true" />)}<span className="ellipsis">{sec.title}</span><span className="muted">{sec.members.length}</span></div>}
                {sec.members.map((m) => (
              <button key={m.user_id} className="row-btn" onClick={() => m.profile && setModal({ profile: m.profile })}
                onContextMenu={(e) => m.profile && openContext(e, [
                  { label: 'View profile', icon: 'user', onClick: () => setModal({ profile: m.profile }) },
                  (m.user_id === me.id || can.members) && !m.profile?.is_bot && { label: m.user_id === me.id ? 'Change my nickname' : 'Set nickname', icon: 'pencil', onClick: () => setNickname(m) },
                  canRoles && roles.length > 0 && { label: 'Roles', icon: 'users', children: roles.map((r) => ({ label: r.name, icon: (m.role_ids || []).includes(r.id) ? 'check' : undefined, onClick: () => toggleRole(m, r.id) })) },
                  m.user_id !== me.id && !m.profile?.is_bot && { label: 'Send message', icon: 'message', onClick: () => openDM(m.user_id) },
                  { label: 'Copy user ID', icon: 'copy', onClick: () => navigator.clipboard?.writeText(m.user_id).then(() => notify('User ID copied.'), () => {}) },
                  ...(m.user_id !== me.id && (can.members || can.messages || can.timeout || can.purge) ? ['sep', ...modItems({ groupId, member: m, name: m.profile.display_name || m.profile.username, canMembers: can.members || can.timeout, canMessages: can.messages || can.purge, onDone: loadGroup })] : []),
                ])}>
                <Avatar profile={m.profile} size={28} status />
                <span className="member-text">
                  <span className="ellipsis"><Name profile={m.profile} /></span>
                  {activityText(m.profile) ? <span className="muted tiny ellipsis">{activityText(m.profile)}</span> : m.profile?.status_text && <span className="muted tiny ellipsis">{m.profile.status_text}</span>}
                </span>
                <ClockTag zone={m.profile?.timezone} />
                {(() => { const r = roles.find((x) => x.icon && (m.role_ids || []).includes(x.id)); return r ? <span className="member-ico" style={{ color: r.color }} title={r.name}><RoleIcon icon={r.icon} size={14} /></span> : null })()}
                {m.role === 'founder' && <span className="badge" title="Founder"><Icon name="crown" size={11} /></span>}
                
              </button>
                ))}
              </div>
            ))}
          </div>
        </aside>
      )}

      <Suspense fallback={null}>
      {switcher && <QuickSwitch groups={groups} dms={dms} onClose={() => setSwitcher(false)} onPick={(v) => { pick(v); setSwitcher(false) }} />}
      {modal?.settings && <ProfileEditor key={modal.settings} initialTab={modal.settings} profile={profile} onClose={() => setModal(null)} onSaved={reloadProfile} onSignOut={() => supabase.auth.signOut()} />}
      {modal?.profile && <ProfileCard profile={modal.profile} role={detail.members.find((m) => m.user_id === modal.profile.id)?.role} memberRoles={roles.filter((r) => (detail.members.find((m) => m.user_id === modal.profile.id)?.role_ids || []).includes(r.id))} me={me} onClose={() => setModal(null)} onMessage={openDM} onBlocked={loadLists} onEdit={() => setModal({ settings: 'profile' })} />}
      {modal?.invite && (
        <Suspense fallback={null}>
          <InviteModal title="Group invite" onClose={() => setModal(null)}>
            <div className="invite-modal"><InviteCard code={modal.invite} onJoined={async (gid) => { await loadLists(); setModal(null); setView({ type: 'group', id: gid }) }} /></div>
          </InviteModal>
        </Suspense>
      )}
      {modal === 'group' && (
        <GroupModal
          onClose={() => setModal(null)}
          onDone={async (id) => {
            await loadLists()
            setModal(null)
            setView({ type: 'group', id })
          }}
        />
      )}
      {modal === 'friends' && (
        <Friends
          friends={friends}
          startTab={pendingIn > 0 ? 'pending' : 'all'}
          onClose={() => setModal(null)}
          onChanged={() => { loadFriends(); loadLists() }}
          onOpenDM={async (userId, dmId) => {
            let id = dmId
            if (!id) {
              const { data, error } = await supabase.rpc('start_dm', { other: userId })
              if (error) return notify(error.message, 'error')
              id = data
            }
            await loadLists()
            setModal(null)
            setView({ type: 'dm', id })
            setNavOpen(false)
          }}
        />
      )}
      {welcomeOpen && group && (
        <Suspense fallback={null}>
          <Welcome group={group} needsRules={needsRules} channels={detail.channels} pickRoles={pickRoles} mine={detail.members.find((m) => m.user_id === profile.id)?.role_ids || []}
            onClose={() => { welcomeSkipped.current.add(group.id); setWelcomeOpen(false) }}
            onDone={async (cid) => { try { localStorage.setItem(`nook-welcomed-${group.id}`, '1') } catch { /* ignore */ } setWelcomeOpen(false); await loadLists(); if (cid) setChannelId(cid) }} />
        </Suspense>
      )}
      {showKeys && <Suspense fallback={null}><Shortcuts onClose={() => setShowKeys(false)} /></Suspense>}
      {modal === 'dev' && <Suspense fallback={null}><DevPortal me={me} onClose={() => setModal(null)} /></Suspense>}
      {modal === 'admin' && profile.badges?.includes('staff') && <Suspense fallback={null}><AdminPanel onClose={() => setModal(null)} /></Suspense>}
      {modal?.channelSettings && (
        <ChannelSettings me={me} channel={modal.channelSettings} onClose={() => setModal(null)} onSaved={() => { setModal(null); loadGroup() }} />
      )}
      {modal === 'mentions' && (
        <Suspense fallback={null}><MentionsInbox list={mentionList} seenBefore={mentionSeenAt}
          onClose={() => { seeMentions(); setModal(null) }}
          onOpen={(m) => { seeMentions(); setModal(null); if (m.channel_id !== channelId) jump.pending = { id: m.id, created_at: m.created_at, channel_id: m.channel_id }; setView({ type: 'group', id: m.group_id }); setChannelId(m.channel_id) }} /></Suspense>
      )}
      {appInfo && <Suspense fallback={null}><AppInfo app={appInfo} onClose={() => setAppInfo(null)} /></Suspense>}
      {modal?.appsFor && <Modal title={`Apps in ${modal.appsFor.name}`} onClose={() => { setModal(null); reloadApps() }} wide><Suspense fallback={null}><GroupApps group={modal.appsFor} /></Suspense></Modal>}
      {modal === 'events' && group && (
        <Suspense fallback={null}><Events group={group} channels={detail.channels} canManage={Boolean(can.channels || can.events)} me={profile} onClose={() => setModal(null)} onChanged={reloadEvents} /></Suspense>
      )}
      {modal === 'tools' && group && (
        <Suspense fallback={null}><GroupTools group={group} me={profile} canManage={Boolean(isFounder || can.customize)} onClose={() => setModal(null)} /></Suspense>
      )}
      {modal === 'settings' && group && (
        <GroupSettings
          group={group}
          categories={detail.categories}
          channels={detail.channels}
          members={detail.members}
          me={me}
          isFounder={isFounder}
          can={can}
          dms={dms.filter((d) => d.other)}
          onClose={() => setModal(null)}
          onChanged={() => { loadGroup(); loadLists() }}
          onLeft={async () => { setModal(null); setView({ type: 'home' }); await loadLists() }}
        />
      )}
      </Suspense>
      <CallOverlays inRoom={inRoom} onOpen={openCallRoom} />
      <E2eeHost me={me} />
    </div>
    </div>
  )
}
