import assert from 'node:assert/strict'
import { parseSearch } from '../../src/searchQuery.js'
const a = parseSearch('in:#General from:@Mira has:image hello world')
assert.equal(a.in, 'general'); assert.equal(a.from, 'Mira'); assert.equal(a.has, 'image'); assert.equal(a.text, 'hello world'); assert.ok(a.filtered)
assert.equal(parseSearch('hello').filtered, false)
assert.deepEqual(parseSearch('has:nope').bad, ['has:nope'])
console.log('search ok')
