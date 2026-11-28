import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { pathOfSound } from './fx.js'

// Every sound from every group you are in, so they work in any call, private ones included. Loaded once and kept for a few minutes.
let cache = null
let at = 0
export function dropSoundCache() { cache = null }
async function load() {
  if (cache && Date.now() - at < 5 * 60000) return cache
  const { data, error } = await supabase.from('group_sounds').select('id, name, url, ms, group_id, groups(name)').order('created_at')
  if (error) return []
  cache = (data || []).map((r) => ({ id: r.id, name: r.name, path: pathOfSound(r.url), ms: r.ms, groupId: r.group_id, group: r.groups?.name || 'Group' }))
  at = Date.now()
  return cache
}
export function useMySounds(enabled = true) {
  const [list, setList] = useState(cache || [])
  useEffect(() => { if (enabled) load().then(setList) }, [enabled])
  return list
}
