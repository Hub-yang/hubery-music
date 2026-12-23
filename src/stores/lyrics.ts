import type { ParsedLyrics } from '../player/lyrics/parser'
import { defineStore } from 'pinia'
import { lyricCache } from '../player/lyrics/resource'
import { lineAt } from '../player/lyrics/timeline'
import { usePlayerStore } from './player'

export const useLyricsStore = defineStore('lyrics', () => {
  const player = usePlayerStore()
  const load = lyricCache()
  const lyrics = shallowRef<ParsedLyrics>()
  const status = ref<ParsedLyrics['type'] | 'pending' | 'loading' | 'unavailable'>('empty')
  watch(() => player.current, async (track, _, cleanup) => {
    lyrics.value = undefined
    if (!track?.lyricsUrl) {
      status.value = track?.lyricsPartial ? 'unavailable' : 'empty'
      return
    }
    const controller = new AbortController()
    status.value = 'pending'
    const timer = setTimeout(() => {
      status.value = 'loading'
    }, 180)
    cleanup(() => {
      clearTimeout(timer)
      controller.abort()
    })
    try {
      const data = await load(track.lyricsUrl, controller.signal)
      if (!controller.signal.aborted) {
        lyrics.value = data
        status.value = data.type
      }
    }
    catch {
      if (!controller.signal.aborted)
        status.value = 'unavailable'
    }
    finally {
      clearTimeout(timer)
    }
  }, { immediate: true })
  const lines = computed(() => lyrics.value?.lines ?? [])
  const active = computed((last: number | undefined): number => {
    const items = lines.value
    if (!items.length)
      return -1
    const ms = player.displayTime * 1000
    if (last !== undefined && last >= 0 && items[last] && items[last]!.time <= ms && (items[last + 1]?.time ?? Infinity) > ms)
      return last
    return lineAt(items, ms)
  })
  return { lyrics, status, lines, active }
})
