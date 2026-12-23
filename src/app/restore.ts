import { useEventListener } from '@vueuse/core'
import { useCatalogStore } from '../stores/catalog'
import { useLibraryStore } from '../stores/library'
import { useRoom } from './player'

export function usePlaybackMemory() {
  const { player, storage } = useRoom()
  const library = useLibraryStore()
  const catalog = useCatalogStore()
  const saved = storage.session()
  const audio = storage.audio()
  player.mode.value = storage.mode() ?? saved?.mode ?? player.mode.value
  if (audio) {
    player.setVolume(audio.volume)
    player.setMuted(audio.muted)
    player.lastVolume.value = audio.lastVolume || 0.4
  }

  let pending = saved
  watch(() => catalog.status, (status) => {
    if (!pending || (status !== 'ready' && status !== 'empty'))
      return
    const { queue, position } = pending
    pending = null
    if (!player.state.value.queue)
      player.start(queue, 'check', position)
  }, { flush: 'sync' })

  let audioTimer: ReturnType<typeof setTimeout> | undefined
  function saveAudio() {
    if (!audioTimer)
      return
    clearTimeout(audioTimer)
    audioTimer = undefined
    storage.write('audio', {
      volume: player.volume.value,
      muted: player.muted.value,
      lastVolume: player.lastVolume.value,
    })
  }
  watch([player.volume, player.muted], () => {
    clearTimeout(audioTimer)
    audioTimer = setTimeout(saveAudio, 140)
  }, { flush: 'sync' })

  function save() {
    const { queue, status, track } = player.state.value
    // 静默检查、地址解析和坏曲跳过期间的零进度不应覆盖有效记录。
    if (!queue || !track || !player.canSave.value || status === 'failed' || status === 'loading')
      return
    storage.savePlayback(queue, player.position.value, player.mode.value)
  }
  watch(player.mode, (mode) => {
    storage.write('mode', mode)
    save()
  })
  watch(player.state, ({ status, track }) => {
    if (track && status === 'playing')
      library.played(track.id)
    if (status === 'playing' || status === 'paused' || status === 'ended')
      save()
  })
  watch(player.checkpoint, save, { flush: 'sync' })
  function flush() {
    saveAudio()
    save()
  }
  const timer = setInterval(() => {
    if (player.state.value.status === 'playing')
      save()
  }, 5000)
  useEventListener(document, 'visibilitychange', () => {
    if (document.hidden)
      flush()
    player.syncClock()
  })
  useEventListener(window, 'pagehide', flush)
  useEventListener(window, 'pageshow', player.syncClock)
  onScopeDispose(() => {
    clearInterval(timer)
    flush()
  })
}
