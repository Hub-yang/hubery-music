<script setup lang="ts">
import type { Track } from '../../catalog/types'
import { ArrowLeft, ChevronRight, LocateFixed, Search, X } from '@lucide/vue'
import { useMediaQuery } from '@vueuse/core'
import { createSearch } from '../../catalog/search'
import { useBrowseStore } from '../../stores/browse'
import { useCatalogStore } from '../../stores/catalog'
import { usePlayerStore } from '../../stores/player'
import CoverPic from '../CoverPic.vue'
import { useSongList } from '../locate'
import TrackRow from '../TrackRow.vue'

const browse = useBrowseStore()
const catalog = useCatalogStore()
const player = usePlayerStore()
const narrow = useMediaQuery('(max-width:699px)')
const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
const query = useTemplateRef('query')
const exit = useTemplateRef('exit')
const list = useTemplateRef('list')
const searchReady = ref(false)
const search = computed(() => createSearch(catalog.index.tracks))
const artists = computed(() => [...catalog.index.tracksByArtist])
const title = computed(() => {
  switch (browse.pane) {
    case 'artists': return '歌手'
    case 'person': return browse.person
    case 'search': return '搜索'
    case 'queue': return '播放队列'
    default: return ''
  }
})
const tracks = computed<readonly Track[]>(() => {
  const index = catalog.index
  if (browse.pane === 'search')
    return search.value(browse.query)
  if (browse.pane === 'person')
    return index.tracksByArtist.get(browse.person) ?? []
  if (browse.pane !== 'queue')
    return []
  const queue = player.state.queue
  if (!queue)
    return index.tracks
  return queue.ids.flatMap(id => index.trackById.get(id) ?? (player.state.track?.id === id
    ? player.state.track
    : []))
})
function choose(artist: string) {
  browse.person = artist
  browse.open('person')
}
function deactivate(element: Element) {
  // 快捷键打开时可能没有可恢复的按钮。inert 到下一次布局才会移走焦点。
  const active = document.activeElement
  if (active instanceof HTMLElement && element.contains(active))
    active.blur()
  if (element instanceof HTMLElement)
    element.inert = true
}
function play(index: number) {
  const source = browse.pane === 'person'
    ? `artist:${browse.person}`
    : browse.pane
  if (source)
    player.select(source, tracks.value, index)
}
const { rows, start, end, style, reset, locate } = useSongList(
  list,
  () => tracks.value,
  () => player.current?.id,
  () => browse.pane === 'artists'
    ? artists.value.length
    : 0,
)
watch(() => browse.query, reset, { flush: 'post' })
watch(() => browse.pane, (pane, previous, cleanup) => {
  reset()
  searchReady.value = false
  if (!pane)
    return
  if (pane === 'search') {
    // 同步聚焦以保留触屏键盘和首个输入。只有从屏外入场时才有一帧留给列表测量。
    query.value?.focus({ preventScroll: true })
    if (reduced.value || previous) {
      searchReady.value = true
      return
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        searchReady.value = true
      })
    })
    cleanup(() => cancelAnimationFrame(frame))
    return
  }
  exit.value?.focus({ preventScroll: true })
  if (pane === 'queue')
    locate(false)
}, { flush: 'post' })
</script>

<template>
  <Transition name="panel" @before-leave="deactivate">
    <div v-if="browse.pane" class="scrim" @click.self="browse.close">
      <aside class="drawer" role="dialog" :aria-label="title">
        <div class="drawerHead">
          <button v-if="browse.pane === 'person'" class="ic" aria-label="返回歌手" @click="browse.back">
            <ArrowLeft :size="18" />
          </button>
          <h2>{{ title }}</h2>
          <span class="sideCount">{{ browse.pane === 'artists' ? `${artists.length} 位` : `${tracks.length} 首` }}</span>
          <button v-if="browse.pane === 'queue'" class="ic locate" aria-label="定位队列当前歌曲" @click="locate()">
            <LocateFixed :size="18" />
          </button>
          <button ref="exit" class="ic exit" aria-label="关闭" @click="browse.close">
            <X :size="18" />
          </button>
        </div>
        <label v-if="browse.pane === 'search'" class="query">
          <Search :size="18" />
          <input ref="query" v-model="browse.query" type="search" aria-label="搜索" placeholder="歌曲、歌手或专辑" autocomplete="off">
        </label>
        <div ref="list" class="rows sideRows" :style="style">
          <template v-if="browse.pane === 'artists'">
            <button v-for="[artist, songs] in artists.slice(start, end)" :key="artist" class="artistItem" @click="choose(artist)">
              <CoverPic :track="songs[0]!" lazy /><span>{{ artist }}</span>
              <small>{{ songs.length }} 首</small><ChevronRight :size="16" />
            </button>
            <div v-if="!artists.length" class="empty">
              暂无歌手
            </div>
          </template>
          <template v-else-if="browse.pane !== 'search' || searchReady">
            <TrackRow v-for="(item, i) in rows" :key="item.id" :track="item" :current="item.id === player.current?.id" :mobile="narrow" @select="play(start + i)" />
            <div v-if="!tracks.length" class="empty" role="status">
              {{ browse.pane === 'queue' ? '播放队列为空' : '没有匹配的歌曲' }}
            </div>
          </template>
        </div>
      </aside>
    </div>
  </Transition>
</template>

<style>
.music .scrim{position:absolute;inset:0 0 calc(106px + max(24px,env(safe-area-inset-bottom)));z-index:7;display:flex;justify-content:flex-end;background:#14224341;transition:opacity .42s}
.music .drawer{width:min(100%,410px);padding:calc(20px + env(safe-area-inset-top)) 20px 20px;background:var(--paper);border-radius:20px 0 0 20px;display:flex;flex-direction:column;transition:transform .51s var(--ease),background-color var(--paint-time,.23s);box-shadow:-10px 0 70px #17213324}
/* 抽屉还在屏外时先显出一层很浅的遮罩，点击当帧已有反馈。 */
.music .panel-enter-from{opacity:.065}
.music .panel-leave-to{opacity:0}
.music .panel-leave-active{pointer-events:none}
.music .panel-enter-from .drawer,.music .panel-leave-to .drawer{transform:translateX(100%)}
.music .drawerHead,.music .query{display:flex;align-items:center;gap:8px;margin-bottom:12px}
.music .drawerHead h2{font-size:18px;margin-right:2px}
.music .drawerHead h2,.music .artistItem span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.music .sideCount{font-size:12px;color:var(--muted);white-space:nowrap}
.music .drawerHead .exit,.music .drawerHead .locate{margin-left:auto}
.music .drawerHead .locate+.exit{margin-left:0}
.music .query{border-radius:15px;background:var(--soft);padding:0 12px;color:var(--muted);margin:0 0 11px;gap:9px}
.music .query input{height:44px;font-size:16px;color:var(--ink);flex:1;cursor:text;outline:none}
.music .query:focus-within{box-shadow:inset 0 0 0 1px var(--foil)}
.music .artistItem{height:var(--pitch);width:100%;gap:14px;justify-content:flex-start;border-radius:14px;padding:8px;font-size:15px;font-weight:550}
.music .artistItem:hover{background:var(--wash)}
.music .artistItem .pic{height:43px;width:43px;border-radius:100%;flex:none}
.music .artistItem small{margin-left:auto;color:var(--muted);white-space:nowrap}
.music .artistItem svg{color:var(--muted);flex:none}
@media(max-width:699px){
  .music .scrim{bottom:calc(157px + max(12px,env(safe-area-inset-bottom)))}
  .music .drawer{border-radius:0;padding:calc(16px + env(safe-area-inset-top)) 12px 16px}
}
</style>
