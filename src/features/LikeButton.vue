<script setup lang="ts">
import type { Track } from '../catalog/types'
import { Heart } from '@lucide/vue'
import { feedback, heartBurst } from '../motion/feedback'
import { useLibraryStore } from '../stores/library'

const props = defineProps<{ track: Track }>()
const library = useLibraryStore()
const button = useTemplateRef('button')
const liked = computed(() => library.likes.has(props.track.id))
function favorite() {
  if (button.value)
    heartBurst(button.value, !liked.value)
  library.favorite(props.track.id)
}
watch(liked, (on) => {
  feedback(button.value?.querySelector('svg') ?? null, on
    ? [
        { scale: 0.59, rotate: '-17deg' },
        { scale: 1.32, rotate: '8deg', offset: 0.36 },
        { scale: 0.9, rotate: '-4deg', offset: 0.64 },
        { scale: 1, rotate: '0deg' },
      ]
    : [
        { scale: 1.12, rotate: '4deg' },
        { scale: 0.68, rotate: '-19deg', offset: 0.43 },
        { scale: 1, rotate: '0deg' },
      ], on ? 540 : 420)
})
</script>

<template>
  <button ref="button" class="ic love" :aria-pressed="liked" :aria-label="`收藏 ${track.title}`" @click.stop="favorite" @dblclick.stop>
    <Heart :size="18" />
  </button>
</template>
