import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.js'

/* The apps in one group and where their parts have been placed in the sidebar. */
export function useGroupApps(groupId) {
  const [state, setState] = useState({ gid: null, apps: [], places: [] })
  const load = useCallback(async () => {
    if (!groupId) return
    const [a, p] = await Promise.all([supabase.rpc('group_apps', { gid: groupId }), supabase.rpc('app_places_list', { gid: groupId })])
    if (a.error) return
    setState({ gid: groupId, apps: a.data || [], places: p.error ? [] : p.data || [] })
  }, [groupId])
  useEffect(() => {
    load()
    window.addEventListener('nook:apps', load)
    const t = setInterval(() => { if (!document.hidden) load() }, 45000) // picks up changes other people made
    return () => { window.removeEventListener('nook:apps', load); clearInterval(t) }
  }, [load])
  const fresh = state.gid === groupId
  return { apps: fresh ? state.apps : [], places: fresh ? state.places : [], reload: load }
}

/* Every part of every app, with its place. position -1 means "still in the Apps section at the bottom". */
export function appItems(apps, places) {
  return (apps || []).flatMap((app) => (app.modules || []).map((part) => {
    const at = (places || []).find((x) => x.app_id === app.id && x.module === part.key)
    return { kind: 'app', id: `app:${app.id}:${part.key}`, app, part, category_id: at?.category_id || null, position: at ? at.position : -1 }
  }))
}
