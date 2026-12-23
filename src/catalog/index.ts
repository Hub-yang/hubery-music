import type { Album, CatalogIndex, Track } from './types'
import { SnapshotConflict } from './api'

export function buildIndex(tracks: readonly Track[]): CatalogIndex {
  const trackById = new Map<string, Track>()
  const albumById = new Map<string, Album>()
  const tracksByArtist = new Map<string, Track[]>()
  const tracksByAlbum = new Map<string, Track[]>()
  for (const track of tracks) {
    if (trackById.has(track.id))
      throw new SnapshotConflict()
    trackById.set(track.id, track)
    const byArtist = tracksByArtist.get(track.artist) ?? []
    byArtist.push(track)
    tracksByArtist.set(track.artist, byArtist)
    const id = track.albumId
    if (id === null)
      continue
    const items = tracksByAlbum.get(id) ?? []
    const first = items[0]
    if (track.albumOrder !== items.length + 1 || (first && (first.artist !== track.artist || first.album !== track.album || first.albumCover !== track.albumCover)))
      throw new SnapshotConflict()
    items.push(track)
    if (!first) {
      tracksByAlbum.set(id, items)
      albumById.set(id, { id, items, cover: track })
    }
  }
  return {
    tracks,
    trackById,
    tracksByAlbum,
    tracksByArtist,
    albumById,
    albums: Array.from(albumById.values()),
  }
}
