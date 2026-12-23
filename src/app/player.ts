import type { InjectionKey } from 'vue'
import type { useCatalogStore } from '../stores/catalog'
import { resolveTrack } from '../catalog/load'
import { createPlayer } from '../player/controller'

import { createStorage } from '../storage/repository'

export function createRoom(catalog: ReturnType<typeof useCatalogStore>) {
  let lookup: AbortController | undefined
  const audio = new Audio()
  audio.hidden = true
  document.body.append(audio)
  const player = createPlayer(audio, async (id) => {
    lookup?.abort()
    const current = catalog.index.trackById.get(id)
    if (current)
      return current
    lookup = new AbortController()
    return resolveTrack(catalog.index, id, lookup.signal)
  })
  return {
    player,
    storage: createStorage(undefined, import.meta.env.DEV && import.meta.env.MODE === 'fixture'),
    dispose() {
      lookup?.abort()
      player.dispose()
      audio.remove()
    },
  }
}
export const roomKey: InjectionKey<ReturnType<typeof createRoom>> = Symbol('player')
export function useRoom() {
  const room = inject(roomKey)
  if (!room)
    throw new Error('播放器未初始化')
  return room
}
