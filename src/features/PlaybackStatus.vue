<script setup lang="ts">
import { useTimeoutFn } from '@vueuse/core'
import { usePlayerStore } from '../stores/player'

const player = usePlayerStore()
const shown = ref(false)
const { start } = useTimeoutFn(() => {
  shown.value = false
}, 1200, { immediate: false })

watch(() => player.notice, () => {
  shown.value = true
  start()
})
</script>

<template>
  <div role="status" class="toast" :class="{ show: shown }">
    {{ player.notice?.text }}
  </div>
</template>
