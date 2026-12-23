<script setup lang="ts">
import { Moon, Search, Sun } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { usePlaybackMemory } from './app/restore'
import { useShortcuts } from './app/shortcuts'
import AlbumCard from './features/AlbumCard.vue'
import { albumColor } from './features/albumColor'
import Atmosphere from './features/Atmosphere.vue'
import ListeningDrawer from './features/drawers/ListeningDrawer.vue'
import NowPlaying from './features/NowPlaying.vue'
import PlaybackStatus from './features/PlaybackStatus.vue'
import PlayerBar from './features/PlayerBar.vue'
import PulseMark from './features/PulseMark.vue'
import SkyLandscape from './features/SkyLandscape.vue'
import TrackList from './features/TrackList.vue'
import WeatherCard from './features/WeatherCard.vue'
import { provideScene } from './motion/scene'
import { useAppearanceStore } from './stores/appearance'
import { useBrowseStore } from './stores/browse'
import { usePlayerStore } from './stores/player'

const p = usePlayerStore()
usePlaybackMemory()
const browse = useBrowseStore()
useShortcuts()
const board = useTemplateRef('board')
const { weatherLocked, listLocked } = provideScene(board)
// 先让抽屉聚焦，再锁定背景以免同步重排整页。退出需立即解锁，歌词收起键同轮就要接管焦点。
const drawerMounted = ref(false)
const backgroundLocked = computed(() => drawerMounted.value && !!browse.pane)
watch(() => !!browse.pane, (open) => {
  drawerMounted.value = open
}, { flush: 'post' })
const appearance = useAppearanceStore()
const { sky, dark, palette } = storeToRefs(appearance)
const tone = computed(() => albumColor(p.current))
const sprite = import.meta.env.DEV && import.meta.env.MODE === 'fixture'
  ? 'url(/tests/fixtures/artwork.jpg)'
  : 'none'
</script>

<template>
  <div class="music" :class="{ dark, playing: p.playing, active: p.active }" :style="[palette, { '--sprite': sprite }]">
    <div class="room" :class="{ inGallery: browse.gallery, inLyrics: browse.expanded }" :style="{ '--tone': tone }">
      <div class="air" /><div class="airAlt" /><SkyLandscape />
      <Atmosphere />
      <header :inert="backgroundLocked">
        <div class="mark">
          <PulseMark brand /><strong>Hubery<span> Music</span></strong>
        </div>
        <div class="tools">
          <button class="ic theme" :aria-label="dark ? '切换到亮色' : '切换到暗色'" @click="appearance.toggleDark">
            <Moon :size="17" /><Sun :size="18" />
          </button>
          <button class="find" aria-label="搜索歌曲" @click="browse.open('search')">
            <Search :size="17" /><span>歌曲、歌手或专辑</span>
          </button>
        </div>
      </header>
      <main ref="board" :inert="backgroundLocked">
        <div class="grid">
          <div class="left">
            <WeatherCard :disabled="weatherLocked" :aria-hidden="weatherLocked || undefined" :sky="sky" @change="appearance.weather" />
            <AlbumCard />
          </div>
          <TrackList :inert="listLocked" />
          <NowPlaying />
        </div>
      </main>
      <ListeningDrawer />
      <PlayerBar />
      <PlaybackStatus />
    </div>
  </div>
</template>
