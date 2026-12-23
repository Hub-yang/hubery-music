import type { ParsedLyrics } from './parser'
import { parseLyrics } from './parser'

export function lyricCache() {
  const cache = new Map<string, ParsedLyrics>()
  return async (url: string, signal: AbortSignal) => {
    let result = cache.get(url)
    if (!result) {
      const request = AbortSignal.any([
        signal,
        AbortSignal.timeout(8000),
      ])
      const response = await fetch(url, { credentials: 'omit', signal: request })
      if (!response.ok)
        throw new Error('歌词暂不可用')
      const raw = await response.text()
      request.throwIfAborted()
      result = parseLyrics(raw)
    }
    cache.delete(url)
    cache.set(url, result)
    if (cache.size > 20)
      cache.delete(cache.keys().next().value!)
    return result
  }
}
