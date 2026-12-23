import type { Ref } from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { useBrowseStore } from '../stores/browse'
import { distance, nearby, rack } from './album'
import { box, translate } from './geometry'
import { useScene } from './scene'
import { phase } from './timing'

type Anchors = Record<'small' | 'big' | 'layer' | 'gallery' | 'light' | 'caption' | 'close' | 'open', Readonly<Ref<HTMLElement | null>>>

export function useShelf({ small, big, layer, gallery, light, caption, close, open }: Anchors) {
  const store = useBrowseStore()
  const count = computed(() => store.albums.length)
  const center = ref(store.albumIndex)
  const wide = ref(false)
  const fan = ref(false)
  const sliding = ref(false)
  const indices = computed(() => {
    const radius = fan.value && wide.value
      ? 2
      : 1
    return nearby(center.value, count.value, radius + Number(sliding.value))
  })
  let layout: ((progress: number) => ReturnType<typeof rack>) | undefined
  let plates: { index: number, element: HTMLElement, disc: HTMLElement }[] = []
  let gap = 1
  let pos = store.albumIndex
  let target = pos
  let direction = 1
  let side = 1
  let drag: { id: number, x: number, y: number, from: number, moved: boolean } | undefined
  let ignoreClick = false

  function measure(width: number) {
    const el = layer.value
    if (!el || !small.value || !big.value)
      return
    const a = box(small.value)
    const b = box(big.value)
    const board = box(el)
    const shelf = small.value.parentElement!.offsetWidth
    const desktop = width >= 700
    wide.value = desktop
    const margin = Math.max(3, Math.min(22, board.x - board.w / 2 - 4, Number.parseFloat(getComputedStyle(el).getPropertyValue('column-gap')) - (desktop ? 6 : 4)))
    a.x -= board.x - board.w / 2
    a.y -= board.y - board.h / 2
    b.x -= board.x - board.w / 2
    b.y -= board.y - board.h / 2
    layout = z => rack(a, b, board.w, shelf, margin, z, desktop)
  }

  function collect() {
    plates = Array.from(layer.value?.querySelectorAll<HTMLElement>('.plate') ?? [], element => ({
      element,
      index: Number(element.dataset.index),
      disc: element.querySelector<HTMLElement>('.disc')!,
    }))
  }
  const scene = useScene({
    measure,
    draw({ gallery: z, lyrics, delta, reduced }) {
      if (!layout || !layer.value || !count.value)
        return
      if (!drag && pos !== target) {
        pos = reduced || Math.abs(target - pos) < 0.0005
          ? target
          : target + (pos - target) * Math.exp(-delta / 92)
      }
      // 让偶数张专辑的换边位置随着翻页逐渐移动，远端封套先淡出再换边。
      if (!drag) {
        side = pos === target
          ? direction
          : direction + (side - direction) * Math.exp(-delta / 92)
      }
      sliding.value = pos !== target
      center.value = Math.round(pos)
      fan.value = z > 0 || store.gallery
      const frame = layout(z)
      gap = Math.max(1, frame.gap)
      const fade = 1 - phase(lyrics, 0.07, 0.57)
      const alpha = phase(z, 0.41, 0.92) * fade
      const room = gallery.value!
      room.style.opacity = String(alpha)
      room.style.visibility = z || store.gallery
        ? 'visible'
        : 'hidden'
      caption.value!.style.transform = translate(0, (1 - frame.f) * 22)
      const sheet = layer.value
      sheet.style.opacity = String(fade)
      sheet.style.transform = translate(-42 * (1 - fade), 11 * (1 - fade))
      const glow = light.value!
      glow.style.opacity = String((frame.f * 0.52 + frame.arch * 0.25) * fade)
      glow.style.transform = `translate3d(${frame.x + frame.size * 0.17}px,${frame.y}px,0) translate(-50%,-50%) scale(${0.21 + frame.f * 0.83}) rotate(${frame.f * 19}deg)`
      for (const { element, index, disc } of plates) {
        const d = distance(index - pos, count.value, side)
        const pose = frame.pose(d, count.value, side)
        element.style.opacity = String(pose.opacity)
        if (element.inert !== (pose.opacity < 0.17))
          element.inert = pose.opacity < 0.17
        element.style.transform = pose.transform
        element.style.zIndex = String(pose.depth)
        if (index === store.albumIndex) {
          element.style.setProperty('--cue-d', `${pose.diameter / pose.scale}px`)
          element.style.setProperty('--cue-hit', `${Math.min(0, (pose.diameter - 44) / 2) / pose.scale}px`)
        }
        disc.style.transform = pose.disc
        element.style.visibility = pose.opacity ? 'visible' : 'hidden'
      }
      return !drag && pos !== target
    },
  })
  watch(indices, () => {
    collect()
    scene.wake()
  }, { flush: 'post' })
  onMounted(collect)
  watch(layer, () => {
    collect()
    scene.invalidate()
  }, { flush: 'post' })
  useResizeObserver([small, big], () => {
    cancel()
    scene.invalidate()
  })
  watch(() => store.albumIndex, (next, prev) => {
    const size = count.value
    if (!size)
      return
    const step = store.turnBy
    const delta = (prev + step - next) % size === 0
      ? step
      : distance(next - prev, size, direction)
    target += delta
    direction = Math.sign(delta) || direction
    scene.wake()
  }, { flush: 'sync' })
  watch(() => store.albums, () => {
    center.value = target = pos = store.albumIndex
    scene.invalidate()
  }, { flush: 'post' })
  watch([
    () => store.gallery,
    () => store.expanded,
    () => store.pane,
  ], ([shown, lyrics, pane], [,wasLyrics, wasPane]) => {
    cancel()
    if (lyrics || pane || (wasPane && !wasLyrics))
      return
    if (shown) {
      gallery.value!.style.visibility = 'visible'
      close.value?.focus({ preventScroll: true })
    }
    else if (!wasLyrics) {
      open.value?.focus({ preventScroll: true })
    }
  }, { flush: 'post' })

  function down(event: PointerEvent) {
    ignoreClick = false
    if (event.button !== 0 || !event.isPrimary || count.value < 2 || (event.target as Element).closest('.cue'))
      return
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      from: pos,
      moved: false,
    }
  }
  function move(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId)
      return
    const dx = drag.x - event.clientX
    if (!drag.moved) {
      if (Math.abs(dx) < 6)
        return
      if (Math.abs(dx) < Math.abs(event.clientY - drag.y)) {
        cancel()
        return
      }
      drag.moved = ignoreClick = true
      layer.value?.setPointerCapture(event.pointerId)
      layer.value?.classList.add('pull')
    }
    pos = drag.from + dx / gap
    scene.wake()
  }
  function cancel() {
    if (!drag)
      return
    const id = drag.id
    drag = undefined
    layer.value?.classList.remove('pull')
    if (layer.value?.hasPointerCapture(id))
      layer.value.releasePointerCapture(id)
    scene.wake()
  }
  function release(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId)
      return
    const shift = pos - drag.from
    const steps = Math.round(pos + (Math.abs(shift) > 0.18
      ? 0.32 * Math.sign(shift)
      : 0)) - target
    if (e.type === 'pointerup' && drag.moved && steps) {
      // 整圈移动不会改变 Pinia 中的专辑索引，吸附仍应停在这一圈。
      if (steps % count.value === 0)
        target += steps
      store.turn(steps)
    }
    cancel()
  }
  useEventListener(window, 'pointermove', move, { passive: true })
  useEventListener(window, ['pointercancel', 'pointerup'], release)
  useEventListener(window, 'blur', cancel)
  function choose(event: MouseEvent, index: number) {
    if (ignoreClick && event.detail)
      return
    store.turn(distance(index - target, count.value, direction))
  }
  return { indices, down, choose, cancel }
}
