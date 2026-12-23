<script setup lang="ts">
import { ArrowLeft, LocateFixed, UserRound } from '@lucide/vue'
import { useMediaQuery, useResizeObserver } from '@vueuse/core'
import { tabs, useBrowseStore } from '../stores/browse'
import { useCatalogStore } from '../stores/catalog'
import { usePlayerStore } from '../stores/player'
import CatalogState from './CatalogState.vue'
import { useSongList } from './locate'
import TrackRow from './TrackRow.vue'

const catalog = useCatalogStore()
const player = usePlayerStore()
const browse = useBrowseStore()
const mobile = useMediaQuery('(max-width:699px)')
const menu = useTemplateRef('menu')
const list = useTemplateRef('list')
const slider = shallowRef({})
function measure() {
  const active = menu.value?.querySelector<HTMLElement>('[aria-pressed=true]')
  if (active)
    slider.value = { width: `${active.offsetWidth}px`, transform: `translateX(${active.offsetLeft}px)` }
}
useResizeObserver(menu, measure)
watch(() => browse.tab, measure, { flush: 'post' })
const { rows, start, style, reset, locate: reveal } = useSongList(list, () => browse.visible, () => player.current?.id)
watch(() => browse.source, reset, { flush: 'post' })
async function locate() {
  if (!player.current)
    return
  if (!catalog.index.trackById.has(player.current.id)) {
    browse.open('queue')
    return
  }
  if (!browse.visible.some(t => t.id === player.current?.id)) {
    browse.filtered = false
    browse.tab = '列表'
    await nextTick()
  }
  reveal()
}
</script>

<template>
  <section class="pane library">
    <div class="libHead">
      <div ref="menu" class="tabs">
        <button v-for="tab in tabs" :key="tab" :aria-pressed="browse.tab === tab" @click="browse.tab = tab">
          {{ tab }}
        </button>
        <i :style="slider" />
      </div>
      <span class="count">{{ browse.visible.length }} 首</span>
      <div class="libTools">
        <button class="ic artistKey" aria-label="按歌手浏览" @click="browse.open('artists')">
          <UserRound :size="18" />
        </button>
        <button class="ic locate" aria-label="定位当前歌曲" @click="locate">
          <LocateFixed :size="18" />
        </button>
      </div>
    </div>
    <div v-if="browse.filtered && browse.tab === '列表'" class="filter">
      <span>{{ browse.album?.cover.album }}&emsp;·&emsp;{{ browse.album?.cover.artist }}</span>
      <button @click="browse.filtered = false">
        <ArrowLeft :size="14" />全部歌曲
      </button>
    </div>
    <div ref="list" class="rows catalog" aria-label="歌曲列表" :style="style">
      <TrackRow v-for="(track, index) in rows" :key="track.id" :current="track.id === player.current?.id" :track="track" :mobile="mobile" @select="player.select(browse.source, browse.visible, start + index)" />
      <CatalogState v-if="!browse.visible.length" :status="catalog.status" :tab="browse.tab" @retry="catalog.refresh()" />
    </div>
  </section>
</template>
