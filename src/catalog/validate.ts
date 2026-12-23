import type { Track } from './types'
import { pageSize, SnapshotConflict } from './api'

export function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

function media(value: unknown, dirs: string[]) {
  if (typeof value !== 'string' || !dirs.some(dir => value.startsWith(`https://www.huberyyang.site/${dir}/`)))
    return ''
  try {
    const url = new URL(value)
    return url.href === value && !url.search && !url.hash && !value.includes('?') && !value.includes('#')
      ? value
      : ''
  }
  catch {
    return ''
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function text(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim()
}
function index(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
}

export function parseTrack(value: unknown): Track {
  if (!record(value))
    throw new Error('曲目格式错误')
  const { id, artist, title, album, albumId, albumOrder, trackNumber, discNumber, format, duration } = value
  const url = media(value.url, ['audios'])
  if (!validId(id) || !text(artist) || !text(title) || !url || !text(format)
    || !(album === null || text(album)) || !(albumId === null || validId(albumId))
    || !index(albumOrder) || !index(trackNumber) || !index(discNumber)
    || (albumId === null
      ? album !== null || albumOrder !== null || trackNumber !== null || discNumber !== null
      : !album || !albumOrder)
    || !(duration === null || (typeof duration === 'number' && Number.isFinite(duration) && duration > 0))) {
    throw new Error('曲目字段无效')
  }
  return {
    id,
    artist,
    title,
    album,
    albumId,
    albumOrder,
    trackNumber,
    discNumber,
    format,
    url,
    duration,
    cover: media(value.cover, ['covers']),
    albumCover: media(value.albumCover, ['covers']) || null,
    lyricsPartial: value.lyricsPartial === true,
    lyricsUrl: media(value.lyricsUrl, ['lrcs', 'Ircs']) || undefined,
  }
}

export function parsePage(value: unknown, page: number) {
  if (!record(value) || !text(value.snapshot) || value.snapshot === 'new' || value.snapshot.length > 128
    || value.page !== page || value.pageSize !== pageSize || !index(value.total) || value.total === null
    || !Array.isArray(value.items) || value.items.length !== Math.min(pageSize, value.total - (page - 1) * pageSize)) {
    throw new SnapshotConflict()
  }
  return {
    snapshot: value.snapshot,
    total: value.total,
    items: value.items.map(parseTrack),
  }
}
