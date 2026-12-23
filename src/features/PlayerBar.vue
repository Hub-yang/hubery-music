<script setup lang="ts">
import { Captions, ListMusic, ListOrdered, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from '@lucide/vue'
import { modeTitle } from '../player/mode'
import { useBrowseStore } from '../stores/browse'
import { usePlayerStore } from '../stores/player'
import PlaybackMeter from './controls/PlaybackMeter.vue'
import CoverPic from './CoverPic.vue'
import LikeButton from './LikeButton.vue'

const modeIcons = {
  'list-loop': Repeat,
  'single-loop': Repeat1,
  'shuffle': Shuffle,
  'sequence': ListOrdered,
}
const p = usePlayerStore()
const browse = useBrowseStore()
const track = computed(() => p.current)
// 旧 ID 等待详情时尚无元数据，队列仍允许暂停和切歌。
const disabled = computed(() => !track.value && !p.state.queue?.ids.length)
function mute() {
  if (!p.volume)
    p.setVolume(p.lastVolume)
  else p.setMuted(!p.muted)
}
</script>

<template>
  <footer class="pane">
    <div class="current">
      <template v-if="track">
        <button class="thumb" :aria-expanded="browse.expanded" :aria-label="browse.expanded ? '关闭歌词' : '查看歌词'" @click="browse.toggleLyrics">
          <span class="covers"><CoverPic :track="track" /></span>
        </button>
        <div :key="track.id" class="nowText">
          <strong>{{ track.title }}</strong>
          <small class="artistMeta"><span>{{ track.artist }}</span><span v-if="track.format" class="audioFormat">{{ track.format }}</span></small>
        </div>
        <LikeButton :track="track" class="footFav" />
      </template>
    </div>
    <div class="centerControls">
      <div class="transport">
        <button class="ic mode" :aria-label="modeTitle[p.mode]" @click="p.cycleMode">
          <component :is="modeIcons[p.mode]" :size="18" />
        </button>
        <button class="ic solid" aria-label="上一首" :disabled="disabled" @click="p.step(-1)">
          <SkipBack :size="21" />
        </button>
        <button class="ic mainkey" :aria-label="p.active ? '暂停' : '播放'" :disabled="disabled" @click="p.toggle">
          <i class="glyph" />
        </button>
        <button class="ic solid" aria-label="下一首" :disabled="disabled" @click="p.step(1)">
          <SkipForward :size="21" />
        </button>
        <button class="ic qkey" aria-label="播放队列" :aria-expanded="browse.pane === 'queue'" @click="browse.pane === 'queue' ? browse.close() : browse.open('queue')">
          <ListMusic :size="18" />
        </button>
      </div>
      <PlaybackMeter />
    </div>
    <div class="footTools">
      <button class="ic sound" :aria-label="p.muted || !p.volume ? '取消静音' : '静音'" @click="mute">
        <VolumeX v-if="p.muted || !p.volume" :size="18" /><Volume2 v-else :size="18" />
      </button>
      <label v-if="p.adjustable" class="rail volume" :style="{ '--pct': `${(p.muted ? 0 : p.volume) * 100}%` }">
        <span class="line" />
        <input
          type="range"
          aria-label="音量"
          :value="p.muted ? 0 : p.volume"
          step=".01"
          min="0"
          max="1"
          @input="p.setVolume(($event.target as HTMLInputElement).valueAsNumber)"
        >
        <span class="readout">{{ Math.round(p.volume * 100) }}%</span>
      </label>
      <small v-else>系统音量键</small>
      <button class="ic textKey" :aria-expanded="browse.expanded" :aria-label="browse.expanded ? '返回播放器' : '展开歌词'" @click="browse.toggleLyrics">
        <Captions :size="18" />
      </button>
    </div>
  </footer>
</template>

<style>
.music .current .nowText{grid-template-columns:minmax(0,1fr)}
.music .artistMeta{display:flex;align-items:center;gap:7px;min-width:0}
.music .artistMeta span:first-child{overflow:hidden;text-overflow:ellipsis}
.music .audioFormat{flex:none;display:inline-block;padding:0 4px;font:600 9px/14px system-ui;letter-spacing:.35px;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 32%,transparent);border-radius:4px}
.music .qkey[aria-expanded=true]{color:var(--accent);background:var(--wash)}
</style>
