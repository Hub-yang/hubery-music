import type { Track } from '../catalog/types'
import type { PlaybackMode } from './mode'
import type { Queue } from './queue'
import { shallowRef } from 'vue'
import { fallback } from './attempt'
import { mediaControls } from './media'
import { afterEnd, stepIndex } from './mode'

type Status = 'idle' | 'loading' | 'buffering' | 'playing' | 'paused' | 'ended' | 'failed'
interface Playback {
  status: Status
  queue: Queue | null
  track: Track | null
}
type Intent = 'play' | 'check'
interface PlaybackRun {
  intent: Intent
  failed: () => void
  ended: () => void
}
type ResolveTrack = (id: string) => Promise<Track | null>

export function createPlayer(audio: HTMLAudioElement, resolveTrack: ResolveTrack) {
  const state = shallowRef<Playback>({ status: 'idle', queue: null, track: null })
  const mode = shallowRef<PlaybackMode>('list-loop')
  const notice = shallowRef<{ text: string }>()
  // 只有实际起播、主动调整进度或自然播完才能成为下次恢复点。
  const checkpoint = shallowRef(0)
  const canSave = shallowRef(false)
  const controls = mediaControls(audio)
  let request = 0
  let playRequest = 0
  let detach = () => {}
  let disposed = false
  let active: { play: () => void, pause: () => void } | undefined

  function status(value: Status) {
    if (state.value.status !== value)
      state.value = { ...state.value, status: value }
  }

  function interrupt() {
    request++
    playRequest++
    detach()
    active = undefined
    controls.stop()
    audio.pause()
  }

  function start(queue: Queue, intent: Intent = 'play', seconds = 0) {
    if (disposed || !queue.ids.length)
      return
    // 一轮内跳过的坏曲不会因暂停、切模式或自动接续而再次尝试。
    const failed = new Set<string>()
    let remaining: ReturnType<typeof fallback> | undefined
    let strategy: PlaybackMode | undefined
    let index = queue.index
    let initial = true
    let completed: Playback | undefined
    let completedDuration = 0
    const run: PlaybackRun = {
      intent,
      failed() {
        if (globalThis.navigator?.onLine === false) {
          interrupt()
          status('paused')
          notice.value = { text: '网络已断开，请检查网络' }
          return
        }
        notice.value = { text: '这首暂时无法播放，正在切换下一首' }
        failed.add(queue.ids[index]!)
        if (!remaining || strategy !== mode.value) {
          strategy = mode.value
          remaining = fallback({ ...queue, index }, failed, strategy === 'shuffle', !completed || strategy !== 'sequence')
        }
        const next = remaining()
        if (next === undefined) {
          if (completed && mode.value === 'sequence') {
            notice.value = { text: '已跳过无法播放的歌曲，队列播放完毕' }
            finish(completed)
          }
          else {
            interrupt()
            status('failed')
            notice.value = { text: '当前队列暂无可播放的歌曲' }
          }
          return
        }
        advance(next)
      },
      ended() {
        completed = state.value
        // 末尾坏曲可能清空时长或写入另一首的元数据，退回时使用已播完的那一首。
        completedDuration = controls.duration.value || completed.track?.duration || 0
        const current = completed.queue!
        const next = afterEnd(current, mode.value)
        if (next.ended) {
          finish(completed)
          return
        }
        if (next.index === current.index) {
          controls.seek(0)
          active?.play()
          return
        }
        remaining = undefined
        if (mode.value !== 'sequence')
          failed.clear()
        let target = next.index
        while (target < queue.ids.length && failed.has(queue.ids[target]!))
          target++
        if (target >= queue.ids.length)
          finish(completed)
        else advance(target)
      },
    }

    function finish(last: Playback) {
      interrupt()
      canSave.value = true
      state.value = {
        ...last,
        status: 'ended',
        queue: { ...last.queue!, ended: true },
      }
      controls.duration.value = completedDuration
      controls.position.value = controls.duration.value
    }

    function advance(target: number) {
      // 换源前采样。下一首尚未起播就离开时，仍能回到上一首的实际位置。
      if (canSave.value && (state.value.status === 'playing' || state.value.status === 'buffering')) {
        controls.sample()
        checkpoint.value++
      }
      interrupt()
      index = target
      const id = queue.ids[index]!
      const token = request
      const offset = initial ? seconds : 0
      initial = false
      canSave.value = false
      controls.reset()
      state.value = {
        queue: { ...queue, index, ended: queue.ended && intent === 'check' && index === queue.index },
        track: null,
        status: run.intent === 'play'
          ? 'loading'
          : 'paused',
      }
      // 静默检查还在解析地址时，播放键只改变意图，沿用原请求与保存的时间。
      active = {
        play() {
          run.intent = 'play'
          status('loading')
        },
        pause: interrupt,
      }
      void resolveTrack(id).then((track) => {
        if (token !== request)
          return
        if (!track?.url) {
          run.failed()
          return
        }
        state.value = { ...state.value, track }
        connect(track, offset, token, run)
      }, () => {
        if (token === request)
          run.failed()
      })
    }
    advance(queue.index)
  }

  function connect(track: Track, offset: number, token: number, run: PlaybackRun) {
    let wantsPlay = run.intent === 'play'
    let restored = false
    const events = new AbortController()
    detach = () => events.abort()
    audio.src = track.url
    const source = audio.src
    function on(name: keyof HTMLMediaElementEventMap, fn: () => void) {
      audio.addEventListener(name, () => {
        if (token === request && audio.src === source && (!audio.currentSrc || audio.currentSrc === source))
          fn()
      }, { signal: events.signal })
    }
    function restore() {
      controls.metadata()
      if (!restored && controls.duration.value > 0) {
        if (offset > 0)
          controls.seek(offset)
        restored = true
      }
    }
    on('loadedmetadata', restore)
    on('durationchange', restore)
    on('canplay', () => {
      restore()
      if (state.value.queue?.ended && !wantsPlay)
        status('ended')
    })
    on('timeupdate', controls.sample)
    on('progress', controls.sampleBuffer)
    on('canplay', controls.sampleBuffer)
    on('seeked', controls.sampleBuffer)
    on('play', () => {
      // 系统媒体控件可以直接续播，沿用当前音源，避免再次调用 play()。
      if (wantsPlay || audio.paused || audio.ended || audio.error)
        return
      wantsPlay = true
      run.intent = 'play'
      status('loading')
    })
    on('playing', () => {
      if (!wantsPlay || audio.paused)
        return
      canSave.value = true
      status('playing')
      controls.run()
    })
    on('waiting', () => {
      if (wantsPlay) {
        controls.stop()
        status('buffering')
      }
    })
    on('ended', () => {
      if (!wantsPlay || !audio.ended)
        return
      controls.stop()
      run.ended()
    })
    on('pause', () => {
      // 外部中断也可能先于 play() 的结果到达。忽略旧音源和自然结束留下的事件。
      if (wantsPlay && audio.paused && !audio.ended && !audio.error)
        pause()
    })
    on('error', () => {
      if (audio.error && (wantsPlay || run.intent === 'check'))
        run.failed()
    })
    function play() {
      wantsPlay = true
      run.intent = 'play'
      const call = ++playRequest
      status('loading')
      void audio.play().catch((error: unknown) => {
        // 同一次失败可能既触发 error 又拒绝播放请求，只处理仍在生效的那一次。
        if (token !== request || call !== playRequest)
          return
        const name = error instanceof DOMException
          ? error.name
          : ''
        if (name === 'NotAllowedError' || name === 'AbortError') {
          pause()
          if (name === 'NotAllowedError')
            notice.value = { text: '请点击播放继续' }
        }
        else {
          run.failed()
        }
      })
    }
    active = {
      play,
      pause() {
        wantsPlay = false
        run.intent = 'play'
        playRequest++
        controls.stop()
        if (!audio.paused)
          audio.pause()
      },
    }
    audio.preload = run.intent === 'play'
      ? 'auto'
      : 'metadata'
    audio.load()
    if (audio.readyState >= 1)
      restore()
    if (wantsPlay)
      play()
  }

  function pause() {
    if (!state.value.queue || disposed)
      return
    // 续播的 playing 事件可能尚未到达，新换的音源则不能覆盖上次进度。
    if (canSave.value && state.value.status !== 'ended')
      controls.sample()
    status('paused')
    if (active)
      active.pause()
    else interrupt()
  }

  function resume() {
    const { queue, status: current } = state.value
    if (!queue || disposed)
      return
    if (current === 'ended' || queue.ended)
      start({ ...queue, index: 0 })
    else if (!active || (state.value.track && audio.error))
      start(queue, 'play', controls.position.value)
    else if (current === 'paused')
      active.play()
  }

  function step(delta: -1 | 1) {
    const q = state.value.queue
    if (!q)
      return
    start({
      ...q,
      index: stepIndex(q, mode.value, delta),
    })
  }

  function syncClock() {
    if (state.value.status === 'playing')
      controls.run()
    else controls.stop()
  }

  function dispose() {
    disposed = true
    interrupt()
    audio.removeAttribute('src')
    audio.load()
  }
  const { position, duration, volume, muted, adjustable, seek, setVolume, setMuted } = controls
  return {
    state,
    canSave,
    syncClock,
    lastVolume: controls.lastVolume,
    mode,
    notice,
    position,
    duration,
    volume,
    muted,
    adjustable,
    buffered: controls.buffered,
    checkpoint,
    seek(seconds: number) {
      if (!duration.value || !Number.isFinite(seconds))
        return
      seek(seconds)
      canSave.value = true
      checkpoint.value++
    },
    setVolume,
    setMuted,
    start,
    step,
    pause,
    resume,
    dispose,
  }
}
