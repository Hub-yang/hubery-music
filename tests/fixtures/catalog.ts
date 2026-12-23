import type { Track } from '../../src/catalog/types'

const albums = [
  [
    '周杰伦',
    '最伟大的作品',
    ['海岸线', '云边', '落日来信'],
  ],
  [
    '林俊杰',
    '重拾_快乐',
    ['野火', '向旷野去', '夏日列车'],
  ],
  [
    '邓紫棋',
    '启示录',
    ['无声电影', '留白', '行星'],
  ],
] as const

export const fixtureTracks: readonly Track[] = [
  ...albums.flatMap(([artist, album, titles], artwork) => titles.map((title, i) => {
    const id = artwork * 3 + i
    return {
      id: String(id),
      artist,
      title,
      album,
      albumId: String(artwork),
      artwork: [5, 1, 6][artwork]!,
      albumOrder: i + 1,
      trackNumber: [1, 2, 10][i]!,
      url: `/__audio/${id}.wav`,
      duration: 64 + id * 4,
    }
  })),
  {
    id: '9',
    artist: '林屿',
    title: '雨中的东京',
    albumId: null,
    album: null,
    albumOrder: null,
    trackNumber: null,
    artwork: 7,
    url: '/__audio/9.wav',
    duration: 100,
  },
]
