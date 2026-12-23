<script setup lang="ts">
import { Cloud } from '@lucide/vue'
import { useIntervalFn } from '@vueuse/core'
import { weatherFeedback } from '../motion/feedback'
import { weatherColors } from './palette'
import WeatherArtwork from './WeatherArtwork.vue'

const props = defineProps<{ sky: number }>()
defineEmits<{ change: [] }>()
const card = useTemplateRef('card')
watch(() => props.sky, (sky, last) => {
  if (card.value)
    weatherFeedback(card.value, sky === 0 && last === 1)
}, { flush: 'post' })
function hover(e: PointerEvent) {
  if (!card.value || card.value.disabled || e.pointerType !== 'mouse')
    return
  const r = card.value.getBoundingClientRect()
  // 只让跟随指针的两层读取坐标，避免整张插画逐帧重算样式。
  const x = String((e.clientX - r.x) / r.width * 2 - 1)
  const emblem = card.value.querySelector<HTMLElement>('.emblem')
  card.value.querySelector<SVGGElement>('.peaks')?.style.setProperty('--weather-x', x)
  emblem?.style.setProperty('--weather-x', x)
  emblem?.style.setProperty('--weather-y', String((e.clientY - r.y) / r.height * 2 - 1))
}
const date = shallowRef(new Date())
useIntervalFn(() => {
  date.value = new Date()
}, 30000)
const names = ['晴天', '小雨', '小雪', '晴夜']
const titles = ['暖阳', '听雨', '初雪', '星夜']
const seasons = ['日光微醺', '檐下滴答', '静落无声', '晚风轻拂']
const vars = computed(() => weatherColors(props.sky))
</script>

<template>
  <button ref="card" class="weather pane" :data-sky="sky" :style="vars" :aria-label="`切换天气，当前${names[sky]}`" @pointermove="hover" @click="$emit('change')">
    <WeatherArtwork :sky="sky" />
    <span class="city"><Cloud :size="15" />{{ names[sky] }}</span>
    <span class="reading">
      <span v-for="(text, i) in titles" :key="text" class="dimension" :class="{ lit: i === sky }" aria-hidden="true">
        <span class="temp">{{ text }}</span><span class="season">{{ seasons[i] }}</span>
      </span>
    </span>
    <span class="stamp">{{ date.getMonth() + 1 }}月{{ date.getDate() }}日&emsp;周{{ '日一二三四五六'[date.getDay()] }}</span>
  </button>
</template>
