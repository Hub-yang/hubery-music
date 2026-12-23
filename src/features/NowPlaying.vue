<script setup lang="ts">
import { Minimize2 } from '@lucide/vue'
import { useRecord } from '../motion/record'
import { useBrowseStore } from '../stores/browse'
import { usePlayerStore } from '../stores/player'
import CoverPic from './CoverPic.vue'
import VerseView from './lyrics/VerseView.vue'
import ToneArm from './ToneArm.vue'

const browse = useBrowseStore()
const player = usePlayerStore()
const track = computed(() => player.current)
useRecord({
  card: useTemplateRef<HTMLElement>('card'),
  art: useTemplateRef<HTMLElement>('art'),
  deck: useTemplateRef<HTMLElement>('deck'),
  title: useTemplateRef<HTMLElement>('title'),
  verse: useTemplateRef<HTMLElement>('verse'),
  close: useTemplateRef<HTMLElement>('closeKey'),
})
</script>

<template>
  <div class="focusLayout" inert aria-hidden="true">
    <div class="focusInfo">
      <div class="focusArt" /><div class="focusTitle" />
    </div>
    <div class="focusWords" />
  </div>
  <section ref="card" :inert="browse.gallery && !browse.expanded" class="pane nowCard" :class="{ expanded: browse.expanded }">
    <button ref="closeKey" :inert="!browse.expanded" class="ic collapseWords" aria-label="收起歌词" @click="browse.toggleLyrics">
      <Minimize2 :size="19" />
    </button>
    <div class="discInfo">
      <div ref="art" class="albumArt">
        <div ref="deck" class="deck" aria-hidden="true">
          <div class="halo" /><div class="orbital" /><div class="orbital second" />
          <div class="vinyl">
            <div class="spin">
              <div class="grooves" />
              <div class="covers">
                <CoverPic v-if="track" :track="track" />
              </div><i class="pin" />
            </div>
          </div>
          <div class="tonearm">
            <ToneArm />
          </div>
        </div>
      </div>
      <div ref="title" class="details">
        <div v-if="track" :key="track.id" class="nowText">
          <strong>{{ track.title }}</strong><small>{{ track.artist }}<template v-if="track.album">&emsp;·&emsp;{{ track.album }}</template></small>
        </div>
      </div>
    </div>
    <div
      ref="verse" class="verseBtn"
      :role="browse.expanded ? undefined : 'button'"
      :tabindex="browse.expanded ? undefined : 0"
      :aria-label="browse.expanded ? undefined : '查看完整歌词'"
      @click="!browse.expanded && browse.toggleLyrics()"
      @keydown.enter.self.prevent="!browse.expanded && browse.toggleLyrics()"
      @keydown.space.self.prevent="!browse.expanded && browse.toggleLyrics()"
    >
      <div class="wordFrame">
        <VerseView />
      </div>
    </div>
  </section>
</template>

<style>
.music .discInfo{display:contents}
.music .verseBtn[role=button]{cursor:pointer}
.music .verseBtn:focus-visible{outline:2px solid var(--accent)}
.music .grid .nowCard{overflow:visible;background:none;box-shadow:none;z-index:2}
.music .nowCard:after{content:"";position:absolute;pointer-events:none;inset:0;z-index:-2;border-radius:inherit;background:var(--panel);box-shadow:inset 0 0 0 1px var(--rim),var(--shade);transition:background-color var(--paint-time),box-shadow var(--paint-time)}
.music .focusLayout{position:absolute;inset:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:35px;visibility:hidden;pointer-events:none}
.music .focusInfo{display:flex;flex-direction:column;width:min(100%,292px);align-items:center;margin:auto}
.music .focusArt{width:min(93%,280px,38dvh);aspect-ratio:1}
.music .focusTitle{margin-top:35px;height:62px}
.music .nowCard .collapseWords{position:absolute;right:16px;top:16px;z-index:5;width:39px;height:39px;background:var(--soft)}
.music .nowCard .collapseWords{opacity:0;transition-property:background-color,color,scale,box-shadow}
.music .nowCard .verseBtn{overflow:visible}
.music .wordFrame{display:flex;align-items:center;justify-content:center;position:absolute;width:100%;height:100%}
.music .nowCard .details{min-width:0}
.music .nowCard .deck{transform:translate(-50%,-50%) scale(0)}
.music .nowCard .details .nowText{min-width:0;max-width:100%;grid-template-columns:minmax(0,1fr)}
@container(min-width:700px){
 .music .nowCard:after{transform:scaleX(var(--open-x,1));transform-origin:right center;border-radius:var(--cx,var(--round)) / var(--round)}
 .music .wordFrame{width:var(--word-w,100%);height:var(--word-h,100%)}
}
@container(min-width:700px) and (max-width:844px){.music .focusArt{width:82%}}
@container(max-width:699px){
 .music .focusLayout{display:none}
 .music .grid .nowCard{position:absolute;inset:0;visibility:hidden;z-index:5;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:10px;padding:26px 10px 12px}
 .music .nowCard:after{opacity:var(--sheet,0)}
 .music .nowCard .deck{visibility:inherit}
 .music .nowCard .discInfo{display:flex;flex-direction:column;width:min(100%,320px);align-items:center;margin:auto}
 .music .nowCard .discInfo .albumArt{width:min(47cqw,172px,25dvh)}
 .music .nowCard .details{margin:25px 0 0}
 .music .nowCard .details strong{font-size:19px}
 .music .nowCard .collapseWords{right:10px;top:10px}
 .music .nowCard .verseBtn{height:100%;min-width:0}
 .music main.inFlight{z-index:7;pointer-events:none}
 .music main.inFlight :is(.collapseWords,.gallery .exit){pointer-events:auto}
}
</style>
