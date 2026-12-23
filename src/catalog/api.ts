const endpoint = '/public/v1/music/tracks'
export const pageSize = 100
export class SnapshotConflict extends Error {}

async function request(suffix: string, signal: AbortSignal) {
  const res = await fetch(endpoint + suffix, {
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(8000),
    ]),
    headers: { Accept: 'application/json' },
  })
  if (res.status === 409)
    throw new SnapshotConflict()
  if (!res.ok)
    throw new Error(`公开曲库请求失败 ${res.status}`)
  const data: unknown = await res.json()
  signal.throwIfAborted()
  // 索引暂缺时，服务会省略歌词链接，不能据此判断这首歌无词。
  if (res.headers.get('X-Lyrics-Index') === 'partial' && data && typeof data === 'object') {
    const items = 'items' in data && Array.isArray(data.items)
      ? data.items
      : [data]
    for (const item of items) {
      if (item && typeof item === 'object')
        item.lyricsPartial = true
    }
  }
  return data
}

export function fetchPage(page: number, snapshot: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    snapshot,
  })
  return request(`?${params}`, signal)
}
export function fetchDetail(id: string, signal: AbortSignal) {
  return request(`/${id}`, signal)
}
