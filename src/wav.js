// Cuts a window out of decoded audio as a small mono WAV file. Plain code so it can be tested without a browser.
export const CLIP_SECONDS = 8
const RATE = 24000 // plenty for a sound effect, and keeps 8 seconds near 380 KB

// Cuts [start, start + 8s) out of the decoded audio as a small mono WAV file.
export function sliceToWav(buf, start, name) {
  const from = Math.floor(start * buf.sampleRate)
  const len = Math.min(Math.floor(CLIP_SECONDS * buf.sampleRate), buf.length - from)
  const mono = new Float32Array(len)
  for (let c = 0; c < buf.numberOfChannels; c += 1) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < len; i += 1) mono[i] += d[from + i] / buf.numberOfChannels
  }
  const outLen = Math.floor((len / buf.sampleRate) * RATE)
  const out = new Int16Array(outLen)
  for (let i = 0; i < outLen; i += 1) {
    const pos = (i * buf.sampleRate) / RATE
    const i0 = Math.floor(pos)
    const f = pos - i0
    const v = mono[i0] * (1 - f) + (mono[Math.min(i0 + 1, len - 1)] * f)
    out[i] = Math.max(-1, Math.min(1, v)) * 32767
  }
  const wav = new DataView(new ArrayBuffer(44 + out.length * 2))
  const str = (o, t) => { for (let i = 0; i < t.length; i += 1) wav.setUint8(o + i, t.charCodeAt(i)) }
  str(0, 'RIFF'); wav.setUint32(4, 36 + out.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
  wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, RATE, true)
  wav.setUint32(28, RATE * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); str(36, 'data'); wav.setUint32(40, out.length * 2, true)
  for (let i = 0; i < out.length; i += 1) wav.setInt16(44 + i * 2, out[i], true)
  return { file: new File([wav.buffer], `${name}.wav`, { type: 'audio/wav' }), secs: outLen / RATE }
}

