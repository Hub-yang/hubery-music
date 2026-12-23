import type { Track } from '../catalog/types'
import { defineStore } from 'pinia'
import { useRoom } from '../app/player'
import { modes, modeTitle } from '../player/mode'
import { albumAction, makeQueue } from '../player/queue'
import { useCatalogStore } from './catalog'

export const usePlayerStore = defineStore('player', () => {
  const { player } = useRoom()
  const catalog = useCatalogStore()
  const { state } = player
  const current = computed(() => {
    const { track, queue } = state.value
    return track ?? (queue
      ? catalog.index.trackById.get(queue.ids[queue.index]!)
      : catalog.index.tracks[0])
  })
  watch(player.duration, (duration) => {
    const id = state.value.track?.id
    if (id && duration > 0)
      catalog.durations.set(id, duration)
  }, { flush: 'sync' })
  const playing = computed(() => state.value.status === 'playing')
  const active = computed(() => ['playing', 'loading', 'buffering'].includes(state.value.status))
  function startList(source: string, items: readonly Track[], index = 0) {
    player.start(makeQueue(source, items.map(t => t.id), index))
  }
  function toggle() {
    if (active.value)
      player.pause()
    else if (state.value.queue)
      player.resume()
    else startList('all', catalog.index.tracks)
  }
  function select(source: string, items: readonly Track[], index: number) {
    const track = items[index]
    if (!track)
      return
    const queue = state.value.queue
    if (queue && current.value?.id === track.id) {
      toggle()
    }
    else if (source === 'queue' && queue) {
      const target = queue.ids.indexOf(track.id)
      if (target >= 0)
        player.start({ ...queue, index: target, ended: false })
    }
    else {
      startList(source === 'queue'
        ? 'all'
        : source, items, index)
    }
  }
  function step(delta: -1 | 1) {
    if (state.value.queue) {
      player.step(delta)
    }
    else {
      const { tracks } = catalog.index
      startList('all', tracks, delta === 1
        ? 1
        : tracks.length - 1)
    }
  }
  function playAlbum(id: string, items: readonly Track[]) {
    const action = albumAction(state.value.queue, id, !active.value)
    if (action === 'start') {
      player.mode.value = 'sequence'
      startList(`album:${id}`, items)
    }
    if (action === 'resume')
      player.resume()
  }
  function cycleMode() {
    const next = modes[(modes.indexOf(player.mode.value) + 1) % modes.length]!
    player.mode.value = next
    player.notice.value = { text: modeTitle[next] }
  }
  const preview = shallowRef<number>()
  const displayTime = computed(() => preview.value ?? player.position.value)
  const progress = computed(() => player.duration.value
    ? Math.min(1, displayTime.value / player.duration.value)
    : 0)
  return {
    ...player,
    progress,
    preview,
    displayTime,
    cycleMode,
    step,
    toggle,
    current,
    playing,
    active,
    select,
    startList,
    playAlbum,
  }
})
