import type { PlaybackMode } from '../player/mode'
import type { Queue } from '../player/queue'
import { validId } from '../catalog/validate'
import { modes } from '../player/mode'

interface Session { queue: Queue, position: number, mode: PlaybackMode }

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function validMode(value: unknown): value is PlaybackMode {
  return (modes as readonly unknown[]).includes(value)
}
function level(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1
}
export function createStorage(target?: Pick<Storage, 'getItem' | 'setItem'>, fixture = false) {
  const prefix = fixture ? 'hubery-music:fixture:v1:' : 'hubery-music:v1:'
  const valid = (id: unknown): id is string => validId(id) || (fixture && typeof id === 'string' && /^\d+$/.test(id))
  let lastQueue: readonly string[] | undefined
  let version = ''
  function read(key: string): unknown {
    try {
      const data = (target ?? window.localStorage).getItem(prefix + key)
      return data && JSON.parse(data)
    }
    catch {
      return null
    }
  }
  function write(key: string, value: unknown) {
    try {
      (target ?? window.localStorage).setItem(prefix + key, JSON.stringify(value))
      return true
    }
    catch {
      return false
    }
  }
  function ids(key: 'recent' | 'favorites') {
    const data = read(key)
    return Array.isArray(data)
      ? [
          ...new Set(data.filter(valid)),
        ]
      : []
  }
  function session(): Session | null {
    const queue = read('queue')
    const record = read('playback')
    if (!isObject(queue) || !isObject(record) || !Array.isArray(queue.ids)
      || !queue.ids.length || !queue.ids.every(valid) || new Set(queue.ids).size !== queue.ids.length
      || typeof queue.sourceId !== 'string' || !queue.sourceId
      || typeof queue.version !== 'string' || !queue.version || queue.version !== record.version
      || typeof record.index !== 'number' || !Number.isSafeInteger(record.index)
      || !valid(record.id) || queue.ids[record.index] !== record.id || typeof record.ended !== 'boolean'
      || typeof record.position !== 'number' || !Number.isFinite(record.position) || record.position < 0
      || !validMode(record.mode)) {
      return null
    }
    version = queue.version
    lastQueue = queue.ids
    return {
      queue: {
        sourceId: queue.sourceId,
        ids: queue.ids,
        index: record.index,
        ended: record.ended,
      },
      position: record.position,
      mode: record.mode,
    }
  }
  function savePlayback(queue: Queue, position: number, mode: PlaybackMode) {
    if (queue.ids !== lastQueue) {
      const id = `${Date.now()}-${Math.random()}`
      if (!write('queue', { sourceId: queue.sourceId, ids: queue.ids, version: id }))
        return
      version = id
      lastQueue = queue.ids
    }
    write('playback', {
      version,
      id: queue.ids[queue.index],
      index: queue.index,
      ended: queue.ended,
      position,
      mode,
    })
  }
  function audio() {
    const item = read('audio')
    if (isObject(item) && level(item.volume) && level(item.lastVolume) && typeof item.muted === 'boolean')
      return { volume: item.volume, muted: item.muted, lastVolume: item.lastVolume }
  }
  function appearance() {
    const saved = read('appearance')
    if (isObject(saved) && typeof saved.dark === 'boolean' && typeof saved.sky === 'number'
      && Number.isInteger(saved.sky) && saved.sky >= 0 && saved.sky < 4) {
      return { sky: saved.sky, dark: saved.dark }
    }
    return { sky: 2, dark: false }
  }
  function mode() {
    const value = read('mode')
    return validMode(value)
      ? value
      : undefined
  }
  return {
    session,
    savePlayback,
    audio,
    appearance,
    mode,
    ids,
    write,
  }
}
