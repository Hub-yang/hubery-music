<script setup lang="ts">
import { CloudOff, Music2 } from '@lucide/vue'
import { useMediaQuery, useResizeObserver } from '@vueuse/core'
import { useLyricsStore } from '../../stores/lyrics'
import { usePlayerStore } from '../../stores/player'

const lyrics = useLyricsStore()
const player = usePlayerStore()
const root = useTemplateRef('root')
const body = useTemplateRef('body')
const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
let motion: Animation | undefined
function center(previous?: number) {
  const box = root.value
  const stack = body.value
  const line = stack?.children[Math.max(0, lyrics.active)] as HTMLElement | undefined
  if (!box || !stack || !line || !box.clientHeight)
    return
  const midpoint = (el: HTMLElement) => el.offsetTop + el.offsetHeight / 2
  const top = box.clientHeight / 2 - midpoint(line)
  // 尺寸变化只更新居中坐标。跨行的相对位移单独插值，不被转场的逐帧测量打断。
  stack.style.transform = `translate3d(0,${top}px,0)`
  if (previous === undefined)
    return
  const last = stack.children[previous] as HTMLElement | undefined
  const roll = last && lyrics.active === previous + 1 && !reduced.value && player.preview === undefined
  const from = roll && motion?.playState === 'running'
    ? getComputedStyle(stack).translate
    : 'none'
  motion?.cancel()
  if (roll && last) {
    const remaining = Number.parseFloat(from.split(' ')[1] ?? '0')
    const offset = midpoint(line) - midpoint(last) + remaining
    motion = stack.animate([
      { translate: `0 ${offset}px` },
      { translate: '0 0' },
    ], { duration: 600, easing: 'cubic-bezier(.21,.73,.18,1)' })
  }
}
watch(() => lyrics.active, (_, last) => center(last), { flush: 'post' })
watch(() => lyrics.lyrics, () => {
  motion?.cancel()
  center()
}, { flush: 'post' })
watch(reduced, () => motion?.cancel())
useResizeObserver([root, body], () => center())
onScopeDispose(() => motion?.cancel())
</script>

<template>
  <div v-if="lyrics.status === 'timed'" ref="root" class="lyrics">
    <div ref="body" class="verseLines">
      <div v-for="(line, i) in lyrics.lines" :key="line.time" :class="{ lit: i === lyrics.active }">
        {{ line.texts.join('\n') }}
      </div>
    </div>
  </div>
  <div v-else-if="lyrics.status === 'plain'" :key="player.current?.id" class="plainWords" tabindex="0">
    {{ lyrics.lyrics?.plainText }}
  </div>
  <span v-else-if="lyrics.status === 'loading'" class="emptyLyric" role="status">
    <i class="waitingBars" aria-hidden="true"><i /><i /><i /><i /></i>正在加载歌词
  </span>
  <span v-else-if="lyrics.status === 'unavailable'" class="emptyLyric"><CloudOff :size="24" />歌词暂不可用</span>
  <span v-else-if="lyrics.status === 'empty'" class="emptyLyric"><Music2 :size="23" />暂无歌词</span>
</template>

<style>
.music .lyrics,.music .plainWords{height:100%;width:100%;overflow:clip;mask-image:linear-gradient(transparent,black 19% 81%,transparent);text-align:center;white-space:pre-line;overflow-wrap:anywhere}
.music .verseLines{position:relative;will-change:transform}
.music .verseLines>div{padding:4px 7%;font-size:14px;line-height:24px;color:var(--muted);opacity:.75;transition:opacity .5s,color var(--paint-time,.23s),scale .56s var(--ease)}
.music .verseLines>.lit{color:var(--ink);scale:1.09;opacity:1;font-weight:630}
.music .plainWords{overflow-y:auto;overscroll-behavior:contain;user-select:text;line-height:32px;padding:15px 5%;scrollbar-width:thin;scrollbar-color:var(--hair) transparent;mask-image:linear-gradient(transparent,black 12% 84%,transparent)}
.music .waitingBars{display:flex;gap:4px;height:24px;align-items:center}
.music .waitingBars i{height:19px;width:3px;background:var(--accent);border-radius:5px;animation:listen-wait 1.15s ease-in-out infinite alternate}
.music .waitingBars i:nth-child(2){animation-delay:-.6s;height:24px}
.music .waitingBars i:nth-child(3){animation-delay:-1s;height:14px}
.music .waitingBars i:last-child{animation-delay:-.3s;height:10px}
@keyframes listen-wait{to{transform:scaleY(.34);opacity:.5}}
@container(min-width:700px){
.music .verseLines>div{line-height:calc(var(--pitch-x,32px) - 8px)}
.music .nowCard .verseLines>.lit{color:color-mix(in srgb,var(--accent) var(--tint,0%),var(--ink))}
}

@container(max-width:699px){.music .nowCard .verseLines>div{font-size:16px;padding-block:8px}.music .nowCard .plainWords{font-size:15px}.music .nowCard .lit{color:var(--accent)}}
@media(prefers-reduced-motion:reduce){.music .waitingBars i{animation:none}}
</style>
