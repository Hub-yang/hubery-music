<script setup lang="ts">
import { useEventListener, useMediaQuery, useResizeObserver } from '@vueuse/core'
import { box } from '../motion/geometry'
import { createWeather } from '../motion/weather'
import { useAppearanceStore } from '../stores/appearance'
import { usePlayerStore } from '../stores/player'

const sky = useTemplateRef('sky')
const veil = useTemplateRef('veil')
const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
const appearance = useAppearanceStore()
const player = usePlayerStore()
let engine: ReturnType<typeof createWeather> | undefined
let width = 0
let height = 0
let quality = 1
let pressure = 0
let frame = 0
let last = 0
let lastDraw = 0
let origin = { x: 0, y: 0 }

function resize() {
  const ratio = Math.min(1.35, devicePixelRatio, Math.sqrt(2300000 / (width * height))) * quality
  for (const el of [sky.value, veil.value]) {
    if (!el)
      continue
    el.width = Math.round(width * ratio)
    el.height = Math.round(height * ratio)
    el.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0)
  }
}
function render(now: number) {
  if (!engine || document.hidden || reduced.value || width < 48 || !height) {
    frame = 0
    return
  }
  frame = requestAnimationFrame(render)
  // 以连续样本判别负载，恢复窗口更长，避免反复调整画布。
  if (last) {
    pressure = Math.max(quality === 1
      ? 0
      : -180, Math.min(24, pressure + (now - last > 26
      ? 4
      : -1)))
  }
  last = now
  if ((pressure === 24 && quality === 1) || (pressure === -180 && quality < 1)) {
    quality = quality === 1
      ? 0.72
      : 1
    pressure = 0
    resize()
  }
  if (now - lastDraw < 32)
    return
  const pulse = player.playing
    ? (0.5 + 0.5 * Math.cos(player.position * 2.6 * Math.PI)) ** 4
    : 0
  engine.draw(width, height, now / 1000, Math.min(0.06, (now - lastDraw) / 1000), appearance.dark, pulse, quality)
  lastDraw = now
}
function sync() {
  if (frame)
    cancelAnimationFrame(frame)
  frame = last = lastDraw = 0
  if (reduced.value || document.hidden) {
    if (reduced.value)
      engine = undefined
    return
  }
  if (!engine) {
    const back = sky.value?.getContext('2d')
    const front = veil.value?.getContext('2d')
    if (!back || !front)
      return
    engine = createWeather(back, front, appearance.sky)
    resize()
  }
  frame = requestAnimationFrame(render)
}
useResizeObserver(sky, ([entry]) => {
  if (!entry)
    return
  width = entry.contentRect.width
  height = entry.contentRect.height
  const card = sky.value?.parentElement?.querySelector<HTMLElement>('.weather')
  if (card) {
    const tile = box(card)
    origin = { x: tile.x + tile.w * 0.245, y: tile.y - tile.h * 0.236 }
  }
  if (engine)
    resize()
  sync()
})
watch(() => appearance.sky, next => engine?.change(next, performance.now() / 1000, origin))
watch(reduced, sync)
useEventListener(document, 'visibilitychange', sync)
onScopeDispose(() => cancelAnimationFrame(frame))
</script>

<template>
  <canvas ref="sky" class="weatherCanvas" aria-hidden="true" />
  <canvas ref="veil" class="rippleSky" aria-hidden="true" />
</template>

<style>
.music .weatherCanvas,.music .rippleSky{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-2}
.music .rippleSky{z-index:5}
@media(prefers-reduced-motion:reduce){.music .weatherCanvas,.music .rippleSky{display:none}}
</style>
