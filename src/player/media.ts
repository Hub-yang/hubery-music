import { shallowRef } from 'vue'

export function mediaControls(audio: HTMLAudioElement) {
  const position = shallowRef(0)
  const duration = shallowRef(0)
  const volume = shallowRef(audio.volume)
  const lastVolume = shallowRef(audio.volume || 0.4)
  const muted = shallowRef(audio.muted)
  const adjustable = shallowRef(true)
  const buffered = shallowRef<{ start: number, width: number }[]>([])
  function sampleBuffer() {
    const length = duration.value
    const ranges = audio.buffered
    if (!length || !ranges)
      return
    buffered.value = Array.from({ length: ranges.length }, (_, i) => {
      const start = Math.min(ranges.start(i), length)
      return { start: start * 100 / length, width: (Math.min(ranges.end(i), length) - start) * 100 / length }
    })
  }
  let frame: number | undefined

  function sample() {
    position.value = audio.currentTime
  }
  function stop() {
    if (frame !== undefined)
      cancelAnimationFrame(frame)
    frame = undefined
  }
  function tick() {
    sample()
    if (!audio.paused && !audio.ended && !globalThis.document?.hidden && typeof requestAnimationFrame === 'function')
      frame = requestAnimationFrame(tick)
  }
  function seek(seconds: number) {
    if (duration.value > 0 && Number.isFinite(seconds)) {
      audio.currentTime = Math.max(0, Math.min(seconds, duration.value))
      sample()
    }
  }
  function metadata() {
    duration.value = Number.isFinite(audio.duration)
      ? audio.duration
      : 0
  }
  function setMuted(value: boolean) {
    audio.muted = value
    muted.value = audio.muted
  }
  function setVolume(value: number) {
    if (!Number.isFinite(value))
      return
    const desired = Math.max(0, Math.min(1, value))
    try {
      audio.volume = desired
    }
    catch {
      adjustable.value = false
      return
    }
    volume.value = audio.volume
    if (audio.volume > 0)
      lastVolume.value = audio.volume
    adjustable.value = Math.abs(audio.volume - desired) < 0.01
    if (adjustable.value)
      setMuted(false)
  }
  return {
    position,
    buffered,
    sampleBuffer,
    duration,
    volume,
    lastVolume,
    muted,
    adjustable,
    seek,
    setVolume,
    setMuted,
    metadata,
    sample,
    stop,
    run() {
      stop()
      tick()
    },
    reset() {
      stop()
      position.value = 0
      duration.value = 0
      buffered.value = []
    },
  }
}
