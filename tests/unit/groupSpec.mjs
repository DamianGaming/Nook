import assert from 'node:assert/strict'
import { parseSpec, exportSpec, specSummary, templateCode, powersFrom } from '../../src/groupSpec.js'

const nook = parseSpec('{"nook":1,"cats":[{"n":"A","c":["x","y"]}],"roles":[{"n":"Mod","c":"#ff0000"}],"w":"hi"}')
assert.equal(specSummary(nook), '1 category, 2 channels, 1 role')

const discord = parseSpec(JSON.stringify({ serialized_source_guild: {
  roles: [{ id: 0, name: '@everyone', color: 0 }, { id: 5, name: 'Admin', color: 0xff0000, permissions: '8', hoist: true }, { id: 6, name: 'Plain', color: 0, permissions: '0' }, { id: 7, name: 'Mod', color: 0, position: 1, permissions: String((1 << 13) + (1 << 1) + Number(1n << 40n)) }],
  channels: [
    { id: '1', type: 4, name: 'Info', position: 0 }, { id: '2', type: 4, name: 'Talk', position: 1 },
    { id: '3', type: 0, name: 'rules', parent_id: '1', position: 0, topic: 'Be kind', rate_limit_per_user: 10, permission_overwrites: [{ id: '0', type: 0, deny: String(1 << 11), allow: '0' }] }, { id: '4', type: 2, name: 'Voice', parent_id: '2', position: 0 },
    { id: '5', type: 0, name: 'general', parent_id: '2', position: 1 }, { id: '6', type: 0, name: 'loose', parent_id: null, position: 0 },
  ] } }))
assert.deepEqual(discord.cats.map((c) => [c.n, c.c.map((x) => x.n)]), [['Channels', ['loose']], ['Info', ['rules']], ['Talk', ['general']]])
assert.deepEqual(discord.cats[1].c[0], { n: 'rules', t: 'Be kind', s: 10, r: true })
assert.ok(discord.notes[0].includes('voice channel was left out'))
assert.deepEqual(discord.roles.map((r) => [r.n, r.p.slice().sort(), r.h]), [['Mod', ['history', 'members', 'messages', 'pin', 'purge', 'timeout'], false], ['Admin', ['admin'], true], ['Plain', [], false]])
assert.deepEqual(powersFrom('0'), [])
assert.deepEqual(powersFrom('garbage'), [])
assert.throws(() => parseSpec('nope'), /valid JSON/)
assert.throws(() => parseSpec('{"a":1}'), /does not look like/)
assert.throws(() => parseSpec('{"channels":[{"type":2,"name":"v"}]}'), /no text channels/)
const ex = exportSpec({ categories: [{ id: 'c', name: 'A', position: 0 }], channels: [{ category_id: 'c', name: 'b', position: 0 }, { category_id: 'z', name: 'lost', position: 0 }], roles: [{ name: 'R', color: '#112233' }], welcome: 'w' })
assert.deepEqual(ex.cats, [{ n: 'A', c: [{ n: 'b' }] }])
assert.equal(templateCode('https://discord.new/AbC123xyz'), 'AbC123xyz')
assert.equal(templateCode('discord.com/template/AbC123xyz?x=1'), 'AbC123xyz')
assert.equal(templateCode('https://discord.com/api/v9/guilds/templates/AbC123xyz'), 'AbC123xyz')
assert.equal(templateCode('AbC123xyz'), 'AbC123xyz')
assert.equal(templateCode('https://example.com/x'), null)
assert.equal(templateCode(''), null)
console.log('groupSpec ok')
