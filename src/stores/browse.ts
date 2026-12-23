import { defineStore } from 'pinia'
import { useCatalogStore } from './catalog'
import { useLibraryStore } from './library'

type Pane = 'artists' | 'person' | 'search' | 'queue'
export const tabs = ['列表', '我喜欢', '最近播放'] as const
export const useBrowseStore = defineStore('browse', () => {
  const catalog = useCatalogStore()
  const library = useLibraryStore()
  const pane = ref<Pane>()
  // 歌词覆盖当前页面，关闭后回到原来浏览的专辑或列表。
  const gallery = ref(false)
  const expanded = ref(false)
  function toggleGallery() {
    if (!expanded.value && (gallery.value || catalog.index.albums.length))
      gallery.value = !gallery.value
  }
  function toggleLyrics() {
    if (pane.value)
      close()
    expanded.value = !expanded.value
  }
  const person = ref('')
  const query = ref('')
  let trigger: HTMLElement | null = null
  function open(next: Pane) {
    if (!pane.value) {
      trigger = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    }
    pane.value = next
  }
  function close() {
    pane.value = undefined
    const previous = trigger
    const parent = expanded.value
    trigger = null
    nextTick(() => {
      if (!pane.value && expanded.value === parent && previous?.isConnected)
        previous.focus({ preventScroll: true })
    })
  }
  function back() {
    if (pane.value === 'person')
      open('artists')
    else if (pane.value)
      close()
    else if (expanded.value)
      toggleLyrics()
    else if (gallery.value)
      toggleGallery()
  }

  const albums = computed(() => catalog.index.albums)
  const selected = ref<string>()
  const albumIndex = computed(() => Math.max(0, albums.value.findIndex(a => a.id === selected.value)))
  const album = computed(() => albums.value[albumIndex.value])
  const tab = ref<typeof tabs[number]>('列表')
  const filtered = ref(false)
  const visible = computed(() => {
    const { tracks, trackById } = catalog.index
    if (tab.value === '我喜欢')
      return tracks.filter(t => library.likes.has(t.id))
    if (tab.value === '最近播放')
      return library.recent.flatMap(id => trackById.get(id) ?? [])
    return filtered.value && album.value
      ? album.value.items
      : tracks
  })
  const source = computed(() => tab.value === '列表'
    ? (filtered.value && album.value
        ? `album:${album.value.id}`
        : 'all')
    : tab.value === '我喜欢'
      ? 'favorites'
      : 'recent')
  const turnBy = ref(0)
  function turn(steps: number) {
    browse(albumIndex.value + steps)
  }
  function browse(i: number) {
    const size = albums.value.length
    if (!size)
      return
    turnBy.value = i - albumIndex.value
    selected.value = albums.value[(i % size + size) % size]!.id
    tab.value = '列表'
    filtered.value = true
  }
  return {
    gallery,
    toggleGallery,
    turn,
    turnBy,
    expanded,
    toggleLyrics,
    pane,
    person,
    query,
    open,
    close,
    back,
    albums,
    album,
    albumIndex,
    tab,
    filtered,
    visible,
    source,
    browse,
  }
})
