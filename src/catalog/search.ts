import type { Track } from './types'

function normalize(value: string) {
  return value.normalize('NFKC').trim().toLowerCase()
}

export function createSearch(tracks: readonly Track[]) {
  let entries: string[] | undefined
  return (keyword: string) => {
    const text = normalize(keyword)
    if (!text)
      return tracks
    const index = entries ??= tracks.map(t => normalize([t.title, t.artist, t.album].join('\n')))
    return tracks.filter((_, i) => index[i]!.includes(text))
  }
}
