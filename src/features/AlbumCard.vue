<script setup lang="ts">
import { Disc3, Maximize2, Minimize2, Play } from '@lucide/vue'
import { useShelf } from '../motion/useShelf'
import { useBrowseStore } from '../stores/browse'
import { useCatalogStore } from '../stores/catalog'
import { usePlayerStore } from '../stores/player'
import AlbumCaption from './AlbumCaption.vue'
import { albumColor } from './albumColor'
import CoverPic from './CoverPic.vue'

const player = usePlayerStore()
const browse = useBrowseStore()
const catalog = useCatalogStore()
const { indices, down, choose, cancel } = useShelf({
  small: useTemplateRef<HTMLElement>('small'),
  big: useTemplateRef<HTMLElement>('big'),
  layer: useTemplateRef<HTMLElement>('layer'),
  gallery: useTemplateRef<HTMLElement>('gallery'),
  light: useTemplateRef<HTMLElement>('light'),
  caption: useTemplateRef<HTMLElement>('caption'),
  close: useTemplateRef<HTMLElement>('close'),
  open: useTemplateRef<HTMLElement>('open'),
})
const plates = computed(() => indices.value.map(index => ({ index, album: browse.albums[index]! })))
const ink = computed(() => albumColor(browse.album?.cover))
const counter = (n: number) => String(n).padStart(2, '0')
const count = computed(() => `${counter(browse.albumIndex + 1)} / ${counter(browse.albums.length)}`)
function play() {
  const album = browse.album
  if (!album)
    return
  browse.browse(browse.albumIndex)
  player.playAlbum(album.id, album.items)
}
function tilt(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || e.buttons)
    return
  const el = e.currentTarget as HTMLElement
  const r = el.getBoundingClientRect()
  el.style.setProperty('--a', String((e.clientX - r.left) / r.width * 2 - 1))
  el.style.setProperty('--b', String((e.clientY - r.top) / r.height * 2 - 1))
}
</script>

<template>
  <template v-if="browse.album">
    <section class="shelf pane" :inert="browse.expanded || browse.gallery" :style="{ '--albumInk': ink }">
      <div class="groove" /><div class="haze">
        <CoverPic album :track="browse.album.cover" />
      </div>
      <div class="sides">
        <h3>专辑</h3><small class="edition">{{ count }}</small>
        <button ref="open" class="ic blow" aria-label="展开专辑画廊" @click="browse.toggleGallery">
          <Maximize2 :size="16" />
        </button>
      </div>
      <div ref="small" class="anchor small" />
      <AlbumCaption />
    </section>
    <div ref="light" class="stageLight" :style="{ '--albumInk': ink }" aria-hidden="true">
      <i /><i /><i />
    </div>
    <section ref="gallery" class="gallery" :inert="!browse.gallery || browse.expanded">
      <div class="galleryTop">
        <h3>专辑画廊</h3><small class="number">{{ count }}</small>
        <button ref="close" class="ic exit" aria-label="收起专辑画廊" @click="browse.toggleGallery">
          <Minimize2 :size="19" />
        </button>
      </div>
      <div ref="big" class="gAnchor" @pointerdown="down" />
      <div ref="caption">
        <AlbumCaption full />
      </div>
    </section>
    <div ref="layer" class="albumLayer" :inert="browse.expanded" @pointerdown="down" @lostpointercapture.self="cancel">
      <div v-for="{ album, index } in plates" :key="album.id" :data-index="index" class="plate" :class="{ lead: index === browse.albumIndex }" @pointermove="tilt">
        <button class="jacket" :aria-label="`浏览专辑 ${album.cover.album}`" @click="choose($event, index)">
          <CoverPic album :track="album.cover" /><span class="disc"><CoverPic album :track="album.cover" /></span>
        </button>
        <button v-if="index === browse.albumIndex" class="cue" :aria-label="`播放专辑 ${album.cover.album}`" @click="play">
          <Play :size="22" />
        </button>
      </div>
    </div>
  </template>
  <section v-else class="shelf pane missing-album">
    <Disc3 :size="36" :stroke-width="1.25" />
    <span v-if="catalog.status === 'ready' || catalog.status === 'empty'">暂无专辑</span>
  </section>
</template>
