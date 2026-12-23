<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { useBrowseStore } from '../../stores/browse'
import { usePlayerStore } from '../../stores/player'
import { formatTime } from '../time'
import ProgressWave from './ProgressWave.vue'

const player = usePlayerStore()
const browse = useBrowseStore()
const duration = computed(() => player.duration || player.current?.duration || 0)
const label = computed(() => formatTime(player.displayTime))
const progressStyle = computed(() => ({ '--pct': `${player.progress * 100}%` }))
const slider = useTemplateRef('slider')
let dragging = false
let cancelled = false
function begin() {
  dragging = true
  cancelled = false
}
function preview(event: Event) {
  if (!cancelled)
    player.preview = (event.target as HTMLInputElement).valueAsNumber
}
function commit() {
  if (!cancelled && player.preview !== undefined)
    player.seek(player.preview)
  player.preview = undefined
  dragging = false
}
function cancel() {
  if (dragging) {
    dragging = false
    cancelled = true
    player.preview = undefined
    if (slider.value)
      slider.value.value = String(player.position)
  }
}
useEventListener(window, 'blur', cancel)
watch(() => player.state.queue, cancel, { flush: 'sync' })
onScopeDispose(cancel)
</script>

<template>
  <div class="meter">
    <time>{{ label }}</time>
    <label class="rail seek">
      <span class="line" :style="progressStyle">
        <i v-for="range in player.buffered" :key="range.start" class="buffer" :style="{ left: `${range.start}%`, width: `${range.width}%` }" />
      </span>
      <Transition>
        <ProgressWave v-if="browse.gallery" />
      </Transition>
      <input
        ref="slider"
        type="range"
        aria-label="播放进度"
        :aria-valuetext="label"
        :value="player.displayTime"
        min="0" :max="duration" step=".1"
        :disabled="!player.duration"
        @pointerdown="begin"
        @pointercancel="cancel"
        @keydown="cancelled = false"
        @input="preview"
        @change="commit"
        @pointerup="commit"
      >
      <span class="readout" :style="progressStyle">{{ label }}</span>
    </label>
    <time>{{ formatTime(duration || -1) }}</time>
  </div>
</template>

<style>
.music .seek .buffer{position:absolute;inset-block:0;border-radius:inherit;background:color-mix(in srgb,var(--accent) 34%,transparent);pointer-events:none}
.music .seek .line:before,.music .seek .line:after{z-index:1}
.music .seek input{z-index:2}
.music .meter time{font-variant-numeric:tabular-nums}
</style>
