// Cutting 8 seconds out of a longer clip makes a valid, small, mono WAV.
import assert from 'node:assert/strict'
import { sliceToWav, CLIP_SECONDS } from '../../src/wav.js'
const rate = 44100
const data = new Float32Array(rate * 20).map((_, i) => Math.sin(i / 20))
const buf = { sampleRate: rate, length: data.length, numberOfChannels: 1, getChannelData: () => data }
const { file, secs } = sliceToWav(buf, 5, 'clip')
assert.equal(CLIP_SECONDS, 8)
assert.ok(Math.abs(secs - 8) < 0.01, 'eight seconds')
assert.equal(file.type, 'audio/wav'); assert.equal(file.name, 'clip.wav')
assert.ok(file.size < 600 * 1024, `small enough (${file.size})`)
const v = new DataView(await file.arrayBuffer())
assert.equal(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3)), 'RIFF')
assert.equal(v.getUint32(24, true), 24000)
// a window running past the end is shortened, not broken
assert.ok(sliceToWav(buf, 18, 'tail').secs < 2.1)
console.log('trim ok')
