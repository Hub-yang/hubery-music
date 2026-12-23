export interface Queue {
  readonly sourceId: string
  readonly ids: readonly string[]
  readonly index: number
  readonly ended: boolean
}

export function makeQueue(sourceId: string, ids: readonly string[], index = 0): Queue {
  return {
    sourceId,
    ids: [...ids],
    index: ids[index] === undefined
      ? 0
      : index,
    ended: false,
  }
}

export function albumAction(queue: Queue | null, albumId: string, paused: boolean) {
  if (!queue || queue.sourceId !== `album:${albumId}` || queue.ended)
    return 'start'
  return paused ? 'resume' : 'keep'
}

export function nextOnEnd(queue: Queue): Queue {
  return queue.index + 1 < queue.ids.length
    ? { ...queue, index: queue.index + 1 }
    : { ...queue, ended: true }
}
