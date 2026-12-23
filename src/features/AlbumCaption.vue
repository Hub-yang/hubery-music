<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { useBrowseStore } from '../stores/browse'

defineProps<{ full?: boolean }>()
const browse = useBrowseStore()
</script>

<template>
  <div :class="full ? 'gCaption' : 'caption'">
    <button v-if="!full || browse.albums.length > 1" :disabled="browse.albums.length < 2" class="ic turn" aria-label="上一张专辑" @click="browse.turn(-1)">
      <ChevronLeft :size="18" />
    </button>
    <div v-if="browse.album" :key="browse.album.id" class="ainfo">
      <strong>{{ browse.album.cover.album }}</strong>
      <small>{{ browse.album.cover.artist }}<template v-if="full">&emsp;·&emsp;{{ browse.album.items.length }} 首</template></small>
    </div>
    <button v-if="!full || browse.albums.length > 1" :disabled="browse.albums.length < 2" class="ic turn" aria-label="下一张专辑" @click="browse.turn(1)">
      <ChevronRight :size="18" />
    </button>
  </div>
</template>
