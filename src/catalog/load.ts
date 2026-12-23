import type { CatalogIndex, Track } from './types'
import { fetchDetail, fetchPage, SnapshotConflict } from './api'
import { buildIndex } from './index'
import { parsePage, parseTrack, validId } from './validate'

async function readBatch(signal: AbortSignal) {
  const first = parsePage(await fetchPage(1, 'new', signal), 1)
  const tracks = first.items
  for (let page = 2; tracks.length < first.total; page++) {
    const next = parsePage(await fetchPage(page, first.snapshot, signal), page)
    if (next.total !== first.total || next.snapshot !== first.snapshot)
      throw new SnapshotConflict()
    tracks.push(...next.items)
  }
  return buildIndex(tracks)
}
export async function loadCatalog(signal: AbortSignal): Promise<CatalogIndex> {
  try {
    return await readBatch(signal)
  }
  catch (error) {
    signal.throwIfAborted()
    if (!(error instanceof SnapshotConflict))
      throw error
    // 一致性校验失败时整批重取一次，绝不拼接两份曲库。
    return readBatch(signal)
  }
}
export async function resolveTrack(catalog: CatalogIndex, id: string, signal = new AbortController().signal): Promise<Track | null> {
  const track = catalog.trackById.get(id)
  if (track)
    return track
  if (!validId(id))
    return null
  try {
    const detail = parseTrack(await fetchDetail(id, signal))
    return detail.id === id
      ? detail
      : null
  }
  catch {
    return null
  }
}
