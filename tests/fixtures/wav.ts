import { fixtureTracks } from './catalog.ts'

const rate = 22050
const motifs = [
  [0, 7, 12, 14, 16, 14, 7, 4],
  [4, 7, 11, 7, 14, 11, 7, 2],
  [7, 12, 16, 19, 14, 9, 12, 7],
  [2, 4, 9, 7, 11, 14, 12, 9],
]
const bass = [0, -3, -7, -5, 0, 4, -3, -5]
export function makeWav(index: number) {
  const length = fixtureTracks[index]!.duration! * rate
  const data = new Uint8Array(44 + length * 2)
  const view = new DataView(data.buffer)
  const tag = (offset: number, text: string) => data.set(new TextEncoder().encode(text), offset)
  tag(0, 'RIFF')
  view.setUint32(4, data.length - 8, true)
  tag(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, length * 2, true)
  const mix = new Float32Array(length)
  // 在服务端叠加带起音和衰减的音符，保证拖动和断点读取落在同一段波形上。
  const notes = new Map<number, Float32Array>()
  function add(offset: number, semitone: number, gain: number) {
    let note = notes.get(semitone)
    if (!note) {
      const w = 2 * Math.PI * 220 * 2 ** (semitone / 12)
      note = Float32Array.from({ length: rate * 2 }, (_, i) => {
        const t = i / rate
        return (Math.sin(w * t) + 0.14 * Math.sin(w * t * 2.002)) * Math.min(1, t * 90) * Math.exp(-3 * t) * Math.min(1, (2 - t) * 10)
      })
      notes.set(semitone, note)
    }
    for (let i = 0; i < note.length && offset + i < length; i++)
      mix[offset + i] = mix[offset + i]! + gain * note[i]!
  }
  const beat = Math.round(rate * (0.31 + 0.017 * index))
  for (let step = 0; step * beat < length; step++) {
    const bar = Math.floor(step / 8)
    const key = index - 4 + bass[bar % 8]!
    const motif = motifs[(bar + index) % motifs.length]!
    add(step * beat, key + motif[step % 8]!, step % 2 === 0
      ? 0.22
      : 0.14)
    if (step % 4 === 0)
      add(step * beat, key - 12, 0.19)
  }
  for (let i = 0; i < length; i++)
    view.setInt16(44 + 2 * i, Math.round(mix[i]! * 28000 * Math.min(1, (length - i) / rate)), true)
  return data
}
