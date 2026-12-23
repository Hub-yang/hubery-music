import type { Track } from '../catalog/types'
import { defineStore } from 'pinia'
import { onScopeDispose, ref, shallowReactive, shallowRef } from 'vue'
import { buildIndex } from '../catalog'
import { loadCatalog } from '../catalog/load'

type Status = 'idle' | 'loading' | 'ready' | 'empty' | 'error'
export const useCatalogStore = defineStore('catalog', () => {
  const index = shallowRef(buildIndex([]))
  const status = ref<Status>('idle')
  const durations = shallowReactive(new Map<string, number>())
  let pending: AbortController | undefined
  onScopeDispose(() => pending?.abort())

  async function refresh(samples?: readonly Track[]) {
    pending?.abort()
    const controller = new AbortController()
    pending = controller
    status.value = 'loading'
    try {
      const next = samples
        ? buildIndex(samples)
        : await loadCatalog(controller.signal)
      controller.signal.throwIfAborted()
      index.value = next
      status.value = next.tracks.length ? 'ready' : 'empty'
    }
    catch {
      if (!controller.signal.aborted)
        status.value = 'error'
    }
    finally {
      if (pending === controller)
        pending = undefined
    }
  }
  return { status, index, durations, refresh }
})
