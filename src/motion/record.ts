import type { Ref } from 'vue'
import { useMediaQuery, useResizeObserver } from '@vueuse/core'
import { useBrowseStore } from '../stores/browse'
import { usePlayerStore } from '../stores/player'
import { box, translate } from './geometry'
import { useScene } from './scene'
import { clamp, curve, mix, phase } from './timing'

function geometry(card: HTMLElement, art: HTMLElement, title: HTMLElement, verse: HTMLElement, narrow: boolean, width: number) {
  const root = card.closest<HTMLElement>('.room')!
  const board = box(card.parentElement!)
  const target = (name: string) => box(root.querySelector<HTMLElement>(name)!)
  const from = box(art)
  const to = narrow
    ? from
    : target('.focusArt')
  const thumb = root.querySelector<HTMLElement>('.thumb')
  const start = narrow && thumb
    ? box(thumb)
    : from
  const info = box(title)
  const words = box(verse)
  return {
    start,
    from,
    to,
    info,
    words,
    board,
    mat: box(card),
    width,
    endTitle: narrow
      ? info
      : target('.focusTitle'),
    endWords: narrow
      ? words
      : target('.focusWords'),
  }
}

type Anchors = Record<'card' | 'art' | 'deck' | 'title' | 'verse' | 'close', Readonly<Ref<HTMLElement | null>>>

export function useRecord({ card, art, deck, title, verse, close }: Anchors) {
  const browse = useBrowseStore()
  const player = usePlayerStore()
  let narrow = false
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  let geom: ReturnType<typeof geometry> | undefined
  let prevZ = -1
  let prevL = -1
  const scene = useScene({
    measure(width) {
      narrow = width < 700
      if (!card.value || !art.value || !verse.value || !title.value)
        return
      geom = geometry(card.value, art.value, title.value, verse.value, narrow, width)
      prevZ = prevL = -1
    },
    draw({ gallery: z, lyrics: t }) {
      if (!geom || (z === prevZ && t === prevL))
        return
      prevZ = z
      prevL = t
      const { start, to, from, mat, board, info, words, endTitle, endWords } = geom
      const l = curve(t)
      const desktop = !narrow
      const lift = desktop
        ? 24 * l * (1 - l)
        : 0
      const takeoff = desktop
        ? l
        : phase(t, 0, 0.91)
      const leaving = phase(z, 0.04, 0.64) * (1 - l)
      const root = card.value!
      const disc = deck.value!
      root.style.opacity = desktop
        ? String(1 - leaving)
        : ''
      root.style.visibility = desktop
        ? (leaving === 1 && !browse.expanded
            ? 'hidden'
            : 'visible')
        : (t || browse.expanded
            ? 'visible'
            : 'hidden')
      root.style.transform = desktop && leaving
        ? translate(44 * leaving, -11 * leaving, 1 - leaving * 0.054)
        : ''
      const x = mix(start.x, to.x, takeoff) - from.x
      const y = mix(start.y, to.y, takeoff) - from.y - lift
      disc.style.transform = translate(x - 150, y - 150, mix(start.w, to.w, takeoff) / 300)
      disc.style.opacity = desktop
        ? '1'
        : String(phase(t, 0, 0.17))
      close.value!.style.opacity = String(phase(t, 0.46, 0.94))
      if (desktop) {
        const scale = mix(1, board.w / mat.w, phase(t, 0.012, 0.81))
        root.style.setProperty('--open-x', String(scale))
        root.style.setProperty('--cx', `${22 / scale}px`)
        title.value!.style.opacity = ''
        title.value!.style.transform = translate((endTitle.x - info.x) * l, (endTitle.y - info.y) * l - lift, mix(1, 24 / (board.w <= 790
          ? 17
          : 20), l))
        // 文字使用独立裁剪层，滚动容器的位移只由歌词时间轴更新。
        const k = phase(t, 0.333, 0.977)
        const size = mix(1, clamp(geom.width * 0.02, 17, 23) / 14, k)
        const holder = verse.value!
        holder.style.opacity = ''
        holder.style.transform = translate((endWords.x - words.x) * k, (endWords.y - words.y) * k, size)
        holder.style.setProperty('--word-w', `${mix(words.w, endWords.w, k) / size}px`)
        holder.style.setProperty('--word-h', `${mix(words.h, endWords.h, k) / size}px`)
        holder.style.setProperty('--pitch-x', `${mix(32, 56, k) / size}px`)
        holder.style.setProperty('--tint', `${k * 100}%`)
      }
      else {
        root.style.setProperty('--sheet', String(phase(t, 0.16, 0.75)))
        title.value!.style.opacity = String(phase(t, 0.662, 0.951))
        verse.value!.style.opacity = String(phase(t, 0.62, 0.956))
        title.value!.style.transform = verse.value!.style.transform = translate(0, (1 - l) * 34)
      }
    },
  })
  useResizeObserver([art, verse, title], scene.invalidate)
  watch(() => player.current?.id, scene.invalidate, { flush: 'post' })
  watch(() => browse.expanded, (expanded) => {
    if (browse.pane || (!expanded && browse.gallery))
      return
    if (card.value)
      card.value.style.visibility = 'visible'
    const target = expanded
      ? close.value
      : narrow
        ? document.querySelector<HTMLElement>('.textKey')
        : verse.value
    target?.focus({ preventScroll: true })
  }, { flush: 'post' })

  const animations: Animation[] = []
  function stop() {
    for (const animation of animations) animation.cancel()
    animations.length = 0
  }
  watch(reduced, stop)
  onScopeDispose(stop)
  watch(() => player.current?.id, (id, last) => {
    stop()
    if (!last || !id || reduced.value || document.hidden)
      return
    const direction = player.state.queue
    const previous = direction?.ids.indexOf(last) ?? -1
    const turn = direction && previous > direction.index
      ? -38
      : 38
    function start(selector: string, frames: Keyframe[], duration: number) {
      const node = card.value?.querySelector(selector)
      if (node)
        animations.push(node.animate(frames, { duration, easing: 'cubic-bezier(.2,.78,.16,1)' }))
    }
    start('.spin', [
      { transform: 'rotate(0deg)' },
      { transform: `rotate(${turn}deg)`, offset: 0.57 },
      { transform: 'rotate(0deg)' },
    ], 870)
    start('.vinyl', [
      { scale: 1 },
      { scale: 0.93, offset: 0.22 },
      { scale: 1.025, offset: 0.65 },
      { scale: 1 },
    ], 760)
    start('.tonearm svg', [
      { rotate: '0deg' },
      { rotate: '-18deg', offset: 0.24 },
      { rotate: '-17deg', offset: 0.57 },
      { rotate: '0deg' },
    ], 820)
    start('.halo', [
      { opacity: 0.2, scale: 0.72 },
      { opacity: 1, scale: 1.24, offset: 0.4 },
      { opacity: 0.65, scale: 1 },
    ], 1050)
    start('.wordFrame', [
      { opacity: 0, translate: '0 12px' },
      { opacity: 1, translate: '0 0' },
    ], 515)
  }, { flush: 'post' })
}
