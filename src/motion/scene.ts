import type { InjectionKey, Ref } from 'vue'
import { useEventListener, useMediaQuery, useResizeObserver } from '@vueuse/core'
import { useBrowseStore } from '../stores/browse'
import { translate } from './geometry'
import { advance, clamp, phase } from './timing'

const exits = [
  [0.025, -36, -15],
  [0.12, -39, 18],
  [0.06, -18, 36],
] as const

interface Frame {
  gallery: number
  lyrics: number
  delta: number
  reduced: boolean
}
interface Layer {
  measure: (width: number) => void
  draw: (frame: Frame) => boolean | void
}
interface Scene {
  invalidate: () => void
  wake: () => void
  register: (layer: Layer) => void
}
const key: InjectionKey<Scene> = Symbol.for('hubery-music:scene')
export function useScene(layer: Layer) {
  const scene = inject(key)!
  scene.register(layer)
  return scene
}

export function provideScene(board: Readonly<Ref<HTMLElement | null>>) {
  const browse = useBrowseStore()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const weatherHidden = shallowRef(false)
  const listHidden = shallowRef(false)
  const layers = new Set<Layer>()
  let dirty = true
  let id = 0
  let last = 0
  let gallery = 0
  let lyrics = 0
  let tiles: HTMLElement[] = []
  let lastRoute = -1
  function wake() {
    if (!id && !document.hidden)
      id = requestAnimationFrame(render)
  }
  function invalidate() {
    dirty = true
    wake()
  }
  function render(time: number) {
    id = 0
    const root = board.value
    if (!root || document.hidden)
      return
    if (dirty) {
      tiles = Array.from(root.querySelectorAll<HTMLElement>('.weather,.shelf,.library'))
      // 以容器查询的实际宽度为准，系统滚动条可能占据部分视口。
      const width = root.closest<HTMLElement>('.music')!.clientWidth
      for (const layer of layers)
        layer.measure(width)
      dirty = false
      lastRoute = -1
    }
    const delta = last
      ? clamp(time - last, 0, 46)
      : 0
    const g = Number(browse.gallery)
    const l = Number(browse.expanded)
    const instant = reduced.value
    gallery = instant
      ? g
      : advance(gallery, g, delta)
    lyrics = instant
      ? l
      : advance(lyrics, l, delta)
    const moving = gallery !== g || lyrics !== l
    root.classList.toggle('inFlight', moving)
    const route = Math.max(gallery, lyrics)
    if (lastRoute !== route) {
      lastRoute = route
      tiles.forEach((el, i) => {
        const [delay, x, y] = exits[i]!
        const k = phase(route, delay, delay + 0.66)
        el.style.transform = k
          ? translate(k * x, k * y, 1 - k * 0.072)
          : ''
        el.style.opacity = String(1 - k)
        // 完全透明时维持锁定，避免收起首帧重算尚未入场的卡片。
        const hidden = k === 1
        if (i === 0)
          weatherHidden.value = hidden
        if (i === 2)
          listHidden.value = hidden
        el.style.visibility = hidden
          ? 'hidden'
          : ''
      })
    }
    const frame = {
      gallery,
      lyrics,
      delta,
      reduced: instant,
    }
    let again = moving
    for (const layer of layers) {
      if (layer.draw(frame))
        again = true
    }
    last = again ? time : 0
    if (again)
      wake()
  }
  provide(key, {
    wake,
    invalidate,
    register(layer) {
      layers.add(layer)
      onMounted(invalidate)
      onScopeDispose(() => layers.delete(layer))
    },
  })
  useResizeObserver(board, invalidate)
  watch(reduced, (enabled) => {
    if (!enabled)
      return
    const room = board.value?.closest('.room')
    for (const animation of room?.getAnimations({ subtree: true }) ?? []) {
      if (animation.id === 'feedback')
        animation.cancel()
    }
  })
  // 歌词从底栏封面起飞。画廊会改变其位置，同帧折返还要重算可见性。
  watch([
    () => browse.expanded,
    reduced,
  ], invalidate, { flush: 'post' })
  watch(() => browse.gallery, () => {
    // 只切换画廊时复用封套锚点，尺寸变化由各图层的 ResizeObserver 负责。
    lastRoute = -1
    wake()
  }, { flush: 'post' })
  function stop() {
    cancelAnimationFrame(id)
    id = last = 0
  }
  useEventListener(document, 'visibilitychange', () => {
    if (document.hidden)
      stop()
    else invalidate()
  })
  onScopeDispose(stop)
  const away = computed(() => browse.expanded || browse.gallery)
  return {
    weatherLocked: computed(() => away.value || weatherHidden.value),
    listLocked: computed(() => away.value || listHidden.value),
  }
}
