import type { Ref } from 'vue'
import type { Track } from '../catalog/types'
import { useEventListener, useMediaQuery, useResizeObserver } from '@vueuse/core'

export function useSongList(
  list: Readonly<Ref<HTMLElement | null>>,
  tracks: () => readonly Track[],
  current: () => string | undefined,
  artistCount?: () => number,
) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  // 复用浏览器布局结果，避免首屏挂载时同步读取尺寸。
  const height = ref(0)
  useResizeObserver(list, ([entry]) => {
    if (entry)
      height.value = entry.contentRect.height
  })
  const top = ref(0)
  // 首页按整行均分可用高度。抽屉的歌手和歌曲分别使用固定行高。
  const pitch = computed(() => {
    if (artistCount || !height.value) {
      return artistCount?.()
        ? 59
        : 55
    }
    return height.value / Math.max(1, Math.round(height.value / 55))
  })
  const count = computed(() => artistCount?.() || tracks().length)
  // 顶部、底部只渲染有内容一侧的预留行，避免首次打开抽屉重复构建整段缓冲区。
  const overscan = 3
  const start = computed(() => Math.max(0, Math.min(count.value - 1, Math.floor(top.value / pitch.value) - overscan)))
  const end = computed(() => Math.min(count.value, Math.ceil((top.value + height.value) / pitch.value) + overscan))
  const rows = computed(() => tracks().slice(start.value, end.value))
  const style = computed(() => ({
    '--pitch': `${pitch.value}px`,
    '--before': `${start.value * pitch.value}px`,
    '--after': `${(count.value - end.value) * pitch.value}px`,
  }))
  let frame = 0
  let glow: Animation | undefined
  function cancel() {
    cancelAnimationFrame(frame)
    glow?.cancel()
  }
  function reset() {
    cancel()
    top.value = 0
    list.value?.scrollTo({ top: 0 })
  }
  useEventListener(list, 'scroll', () => {
    top.value = list.value?.scrollTop ?? 0
  }, { passive: true })
  useEventListener(list, [
    'wheel',
    'touchstart',
    'pointerdown',
    'keydown',
  ], cancel, { passive: true })
  watch(current, cancel)
  onScopeDispose(cancel)
  function locate(flash = true) {
    cancel()
    const el = list.value
    // 退出专辑筛选会改变行高，此时尺寸通知可能还未到达。
    if (el && !artistCount && Math.round(height.value) !== el.clientHeight) {
      height.value = el.clientHeight
      frame = requestAnimationFrame(() => scrollToSong(flash))
      return
    }
    scrollToSong(flash)
  }
  function scrollToSong(flash: boolean) {
    const el = list.value
    const id = current()
    const index = tracks().findIndex(t => t.id === id)
    if (!el || index < 0)
      return
    const from = el.scrollTop
    // 目标行可能还没有挂载，按完整列表下标定位，落位后再读取真实行。
    const center = (index + 0.5) * pitch.value - el.clientHeight / 2
    const target = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, center))
    const duration = !flash || reduced.value || Math.abs(target - from) < 1
      ? 0
      : Math.min(740, 240 + Math.abs(target - from) * 0.83)
    const since = performance.now()
    function tick(now: number) {
      if (!el?.isConnected)
        return
      const phase = duration
        ? Math.min(1, Math.max(0, (now - since) / duration))
        : 1
      top.value = from + (target - from) * (1 - (1 - phase) ** 3)
      el.scrollTop = top.value
      if (phase < 1) {
        frame = requestAnimationFrame(tick)
      }
      else if (flash && !reduced.value) {
        frame = requestAnimationFrame(() => {
          glow = el.querySelector('.act')?.animate([
            { boxShadow: 'inset 0 0 0 2px transparent' },
            { boxShadow: 'inset 0 0 0 2px var(--foil)' },
            { boxShadow: 'inset 0 0 0 2px transparent' },
          ], { duration: 1150 })
        })
      }
    }
    tick(since)
  }
  return {
    rows,
    start,
    end,
    style,
    locate,
    reset,
  }
}
