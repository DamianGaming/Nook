/* Pretend records and settings for "Test it" and the reviewer's sandbox. It follows the same rules as
   update_v97.sql, so an app can be tried as a manager and as an ordinary member. Nothing leaves the window. */
import { looksPrivate } from './appScan.js'

export function testData(mem, me) {
  mem.records ||= []
  mem.settings ||= {}
  const copy = (v) => JSON.parse(JSON.stringify(v))
  const object = (v) => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('That must be an object'); return copy(v) }
  const mineOrBoss = (id) => {
    const r = mem.records.find((x) => x.id === id)
    if (!r || (r.owner !== me.id && !me.manager)) throw new Error('That record was not found')
    return r
  }
  const bossOnly = () => { if (!me.manager) throw new Error('Only people who manage the group can do that') }
  return {
    recList: async () => copy(mem.records.filter((r) => me.manager || r.owner === me.id).map(({ internal, ...r }) => ({ ...r, mine: r.owner === me.id, ...(me.manager ? { internal } : {}) }))),
    recAdd: async (kind, data) => {
      if (!kind.trim()) throw new Error('A kind is needed')
      const id = `r${(mem.next = (mem.next || 0) + 1)}`
      const at = new Date().toISOString()
      mem.records.push({ id, kind: kind.trim().slice(0, 32), owner: me.id, ownerName: me.name, data: object(data), reply: {}, internal: {}, at, updated: at })
      return id
    },
    recUpdate: async (id, patch) => {
      const r = mineOrBoss(id)
      if (patch.data != null && r.owner !== me.id) throw new Error('Only the person who made a record can change what it says')
      if (patch.reply != null || patch.internal != null) bossOnly()
      for (const k of ['data', 'reply', 'internal']) if (patch[k] != null) r[k] = object(patch[k])
      r.updated = new Date().toISOString()
    },
    recDelete: async (id) => { mineOrBoss(id); mem.records = mem.records.filter((x) => x.id !== id) },
    cfgList: async () => copy(mem.settings),
    cfgSet: async (k, v) => { bossOnly(); if (v === null) delete mem.settings[k]; else mem.settings[k] = copy(v) },
  }
}

/* Watches what an app really does during a test run, which catches things reading the code can miss
   (such as a key put together by a helper). `perms` are the ticked permissions; live groups refuse the rest. */
const NEEDS = { list: 'storage', set: 'storage', del: 'storage', cfgList: 'storage', cfgSet: 'storage', recList: 'records', recAdd: 'records', recUpdate: 'records', recDelete: 'records', myList: 'personal', mySet: 'personal', members: 'members', post: 'post' }
export function watched(api, perms, report) {
  const out = {}
  for (const [name, fn] of Object.entries(api)) {
    out[name] = async (...args) => {
      const need = NEEDS[name]
      if (perms && need && !perms.includes(need)) {
        // Reading shared data without the permission is simply empty when live; everything else is refused.
        if (name === 'list' || name === 'cfgList') return {}
        throw new Error(`This app has not been given permission for "${need}"`)
      }
      if (name === 'set' && looksPrivate(args[0], args[1])) report('private', `Put private information in shared storage (key "${String(args[0]).slice(0, 40)}")`)
      return fn(...args)
    }
  }
  return out
}
