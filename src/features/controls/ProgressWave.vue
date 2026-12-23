<script setup lang="ts">
import { barCount, waveHeights, waveState } from '../../motion/wave'
import { usePlayerStore } from '../../stores/player'

const player = usePlayerStore()
const heights = computed(() => waveHeights(player.current?.id ?? ''))
// 把逐帧播放时间折算为柱位，跨柱或缓冲区间变化才更新。
const played = computed(() => Math.round(player.progress * barCount))
const states = computed(() => heights.value.map((_, i) => waveState(i, played.value / barCount, player.buffered)))
</script>

<template>
  <span class="wave" aria-hidden="true">
    <i v-for="(height, i) in heights" :key="i" :style="{ height }" :class="[states[i], { beating: player.playing && Math.abs(i - played) < 3 }]" />
  </span>
</template>

<style>
.music .wave{pointer-events:none;position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;opacity:0;scale:1 .1;transition:opacity .48s,scale .71s var(--ease)}
.music .wave i{width:min(2.5px,.92%);background:color-mix(in srgb,var(--muted) 25%,transparent);border-radius:3px;transition:height .54s var(--ease),background-color var(--paint-time)}
.music .wave .buffered{background:color-mix(in srgb,var(--accent) 48%,transparent)}
.music .wave .on{background:var(--accent)}
.music .inGallery .wave{opacity:1;scale:1}
@starting-style{.music .inGallery .wave{opacity:0;scale:1 .1}}
.music .inGallery .seek .line{opacity:0}
.music .inGallery .wave i.beating{animation:hr-eq .4s ease-in-out alternate infinite}
.music .inGallery footer.pane{margin-inline:5%;border-radius:34px;background:color-mix(in srgb,var(--panel) 78%,transparent);box-shadow:inset 0 0 0 1px var(--rim),0 12px 44px -19px #1a295244}
@container(max-width:1040px){.music .inGallery footer.pane{margin-inline:2.8%}}
@container(max-width:844px){.music .inGallery footer.pane{margin-inline:1.6%}}
@container(max-width:699px){.music .inGallery footer.pane{margin-inline:1.4%;border-radius:24px}.music .wave i{width:min(1.5px,.9%)}}
</style>
