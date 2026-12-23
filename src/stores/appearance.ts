import { useTimeoutFn } from '@vueuse/core'
import { defineStore } from 'pinia'
import { useRoom } from '../app/player'
import { themeColors } from '../features/palette'

export const useAppearanceStore = defineStore('appearance', () => {
  const { storage } = useRoom()
  const saved = storage.appearance()
  const sky = ref(saved.sky)
  const dark = ref(saved.dark)
  const weatherChange = ref(false)
  const { start } = useTimeoutFn(() => {
    weatherChange.value = false
  }, 600, { immediate: false })
  const palette = computed(() => ({
    ...themeColors(sky.value, dark.value),
    '--paint-time': weatherChange.value ? '460ms' : '230ms',
  }))
  function save() {
    storage.write('appearance', { sky: sky.value, dark: dark.value })
  }
  function toggleDark() {
    weatherChange.value = false
    dark.value = !dark.value
    save()
  }
  function weather() {
    weatherChange.value = true
    start()
    sky.value = (sky.value + 3) % 4
    save()
  }
  return {
    sky,
    dark,
    palette,
    weather,
    toggleDark,
  }
})
