export interface Track {
  readonly id: string
  readonly title: string
  readonly artist: string
  readonly url: string
  readonly album: string | null
  readonly albumId: string | null
  readonly albumOrder: number | null
  readonly trackNumber: number | null
  readonly duration?: number | null
  readonly discNumber?: number | null
  readonly format?: string
  readonly cover?: string
  readonly albumCover?: string | null
  readonly lyricsUrl?: string
  readonly lyricsPartial?: boolean
  readonly artwork?: number
}

export interface Album {
  readonly id: string
  readonly items: readonly Track[]
  readonly cover: Track
}

export interface CatalogIndex {
  readonly tracks: readonly Track[]
  readonly albums: readonly Album[]
  readonly trackById: ReadonlyMap<string, Track>
  readonly albumById: ReadonlyMap<string, Album>
  readonly tracksByArtist: ReadonlyMap<string, readonly Track[]>
  readonly tracksByAlbum: ReadonlyMap<string, readonly Track[]>
}
