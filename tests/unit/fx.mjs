// Call reactions / soundboard: only known kinds and ids are accepted, and one sender cannot flood.
import assert from 'node:assert/strict'
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.window = globalThis
const { encodeFx, decodeFx, allowFx, SOUND_LIST, REACTIONS } = await import('../../src/call/fx.js')
assert.deepEqual(decodeFx(encodeFx('react', 'heart')), { t: 'react', id: 'heart' })
assert.equal(decodeFx(encodeFx('sound', 'airhorn')), null) // there are no built-in sounds
assert.equal(decodeFx(encodeFx('react', 'airhorn')), null)
assert.equal(decodeFx(encodeFx('sound', '<script>')), null)
assert.equal(decodeFx(encodeFx('other', 'heart')), null)
assert.equal(decodeFx(new Uint8Array([1, 2, 3])), null)
assert.ok(SOUND_LIST.length === 0 && REACTIONS.length === 6)
const ok = Array.from({ length: 8 }, () => allowFx('x')).filter(Boolean).length
assert.equal(ok, 4)
const P = '123e4567-e89b-12d3-a456-426614174000/sound-1700000000-air-horn.mp3'
assert.deepEqual(decodeFx(encodeFx('csound', P, 'Air horn')), { t: 'csound', id: P, label: 'Air horn' })
for (const bad of ['https://evil.example/a.mp3', '../../etc/passwd', P.replace('sound-', 'voice-'), P.replace('.mp3', '.html'), `${P}?x=1`, '//evil/x.mp3']) assert.equal(decodeFx(encodeFx('csound', bad)), null, bad)
console.log('fx ok')
