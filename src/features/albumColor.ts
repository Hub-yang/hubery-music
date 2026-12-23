import type { Track } from '../catalog/types'

const colors = [
  '#74814b',
  '#cf532d',
  '#446f8a',
  '#956682',
  '#687688',
  '#537f79',
  '#b47954',
  '#807099',
]
const originals = new Map([
  ['周杰伦/最伟大的作品', 0],
  ['林俊杰/重拾_快乐', 1],
  ['邓紫棋/启示录', 2],
])

export function albumColor(song?: Track) {
  if (!song?.albumId)
    return '#88566a'
  const original = originals.get(`${song.artist}/${song.album}`)
  const index = original ?? Number.parseInt(song.albumId.slice(0, 6), 16) % colors.length
  return colors[index] ?? colors[2]!
}
