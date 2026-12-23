import { Buffer } from 'node:buffer'
import { expect, it } from 'vitest'
import { fixtureTracks } from './fixtures/catalog'
import { makeWav } from './fixtures/wav'

it('三张有序专辑与一首散曲之间 ID 独立', () => {
  expect(new Set(fixtureTracks.map(t => t.id)).size).toBe(10)
  for (const album of ['最伟大的作品', '重拾_快乐', '启示录'])
    expect(fixtureTracks.filter(t => t.album === album).map(t => t.trackNumber)).toEqual([1, 2, 10])
  expect(fixtureTracks.filter(t => !t.album)).toHaveLength(1)
})
it('生成可区分的单声道 PCM 旋律，文件时长与帧大小一致', () => {
  const sample = makeWav(0)
  const view = new DataView(sample.buffer)
  const stringAt = (start: number) => new TextDecoder().decode(sample.slice(start, start + 4))
  expect([
    stringAt(0),
    stringAt(8),
    stringAt(36),
  ]).toEqual(['RIFF', 'WAVE', 'data'])
  expect(view.getUint16(22, true)).toBe(1)
  expect(view.getUint16(34, true)).toBe(16)
  expect(view.getUint32(40, true)).toBe(sample.length - 44)
  expect((sample.length - 44) / view.getUint32(28, true)).toBe(64)
  expect(sample.subarray(44, 1000).some(v => v > 0)).toBe(true)
  expect(Buffer.from(sample.slice(44, 1000)).equals(Buffer.from(makeWav(1).slice(44, 1000)))).toBe(false)
})
