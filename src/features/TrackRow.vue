<script setup lang="ts">
import type { Track } from '../catalog/types'
import { Pause, Play } from '@lucide/vue'
import { useCatalogStore } from '../stores/catalog'
import { usePlayerStore } from '../stores/player'
import CoverPic from './CoverPic.vue'
import LikeButton from './LikeButton.vue'
import PulseMark from './PulseMark.vue'
import { formatTime } from './time'

defineProps<{ track: Track, current: boolean, mobile: boolean }>()
const emit = defineEmits<{ select: [] }>()
const catalog = useCatalogStore()
const player = usePlayerStore()
function glow(event: PointerEvent) {
  if (event.pointerType !== 'mouse')
    return
  const row = event.currentTarget as HTMLElement
  const bounds = row.getBoundingClientRect()
  row.style.setProperty('--hx', `${event.clientX - bounds.left}px`)
  row.style.setProperty('--hy', `${event.clientY - bounds.top}px`)
}
</script>

<template>
  <div
    class="row"
    :class="{ act: current }"
    :aria-current="current ? 'true' : undefined"
    @pointermove="glow"
    @click="mobile && emit('select')"
    @dblclick="!mobile && emit('select')"
  >
    <span v-if="current" class="stream" aria-hidden="true"><i :style="{ transform: `scaleX(${player.progress})` }" /></span>
    <button class="entry" :aria-label="(current && player.active ? '暂停 ' : '播放 ') + track.title" @click.stop="emit('select')" @dblclick.stop>
      <CoverPic inert lazy :track="track" /><PulseMark v-if="current" />
      <i inert class="playhint"><Pause v-if="current && player.active" :size="16" /><Play v-else :size="16" /></i>
    </button>
    <div class="description">
      <strong>{{ track.title }}</strong><small>{{ track.artist }}</small>
    </div>
    <time>{{ formatTime(catalog.durations.get(track.id) ?? track.duration ?? -1) }}</time>
    <LikeButton :track="track" />
  </div>
</template>
