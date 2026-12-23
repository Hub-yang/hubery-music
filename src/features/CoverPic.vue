<script setup lang="ts">
import type { Track } from '../catalog/types'
import { Music2 } from '@lucide/vue'
import { useIntersectionObserver } from '@vueuse/core'
import { albumColor } from './albumColor'
import { loadCover } from './coverCache'

const props = defineProps<{ track: Track, album?: boolean, lazy?: boolean }>()
const root = useTemplateRef('root')
const visible = ref(!props.lazy || !props.track.cover)
if (!visible.value) {
  const { stop } = useIntersectionObserver(root, (entries) => {
    if (entries.some(e => e.isIntersecting)) {
      visible.value = true
      stop()
    }
  }, { rootMargin: '120px' })
}
const cover = ref('')
const url = computed(() => props.album ? props.track.albumCover : props.track.cover)
watch([url, visible], async ([next, show], _, cleanup) => {
  if (!show || !next) {
    cover.value = ''
    return
  }
  let current = true
  cleanup(() => {
    current = false
  })
  // 解码期间保留旧封面，快速切歌后不允许旧图覆盖新图。
  try {
    await loadCover(next)
    if (current)
      cover.value = next
  }
  catch {
    if (current)
      cover.value = ''
  }
}, { immediate: true })
const position = computed(() => {
  const index = props.track.artwork ?? 0
  const axis = ['.25%', '50%', '99.75%']
  return `${axis[index % 3]} ${axis[Math.floor(index / 3)]}`
})
</script>

<template>
  <span ref="root" aria-hidden="true" class="pic" :class="{ fallback: !cover && track.artwork === undefined }" :style="{ '--xy': position, '--cover-ink': albumColor(track) }">
    <img v-if="cover" :key="cover" :src="cover" alt="" draggable="false">
    <Music2 v-else-if="track.artwork === undefined" :stroke-width="1.35" />
  </span>
</template>
