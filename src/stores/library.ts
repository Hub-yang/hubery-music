import { defineStore } from 'pinia'
import { useRoom } from '../app/player'

export const useLibraryStore = defineStore('library', () => {
  const { storage } = useRoom()
  const likes = ref(new Set(storage.ids('favorites')))
  const recent = shallowRef(storage.ids('recent'))

  function favorite(id: string) {
    if (likes.value.has(id))
      likes.value.delete(id)
    else likes.value.add(id)
    storage.write('favorites', [...likes.value])
  }

  function played(id: string) {
    if (recent.value[0] === id)
      return
    recent.value = [
      id,
      ...recent.value.filter(other => other !== id),
    ]
    storage.write('recent', recent.value)
  }
  return { likes, recent, favorite, played }
})
