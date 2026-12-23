<script setup lang="ts">
import type { useCatalogStore } from '../stores/catalog'
import { CloudOff, Music2 } from '@lucide/vue'

defineProps<{ status: ReturnType<typeof useCatalogStore>['status'], tab: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="status === 'loading' || status === 'idle'" class="skeleton" role="status" aria-label="正在加载曲库">
    <div v-for="n in 4" :key="n" aria-hidden="true">
      <i /><b />
    </div>
  </div>
  <div v-else-if="status === 'error'" class="empty" role="alert">
    <CloudOff :size="32" :stroke-width="1.5" />曲库加载失败
    <button class="reload" @click="$emit('retry')">
      重新加载
    </button>
  </div>
  <div v-else class="empty">
    <Music2 :size="32" :stroke-width="1.5" />
    {{ tab === '我喜欢' ? '还没有喜欢的歌曲' : tab === '最近播放' ? '暂无播放记录' : '暂无歌曲' }}
  </div>
</template>
