import type { Queue } from './queue'
import { nextOnEnd } from './queue'

export const modes = [
  'list-loop',
  'shuffle',
  'single-loop',
  'sequence',
] as const
export type PlaybackMode = typeof modes[number]
export const modeTitle = {
  'list-loop': '列表循环',
  'shuffle': '随机播放',
  'single-loop': '单曲循环',
  'sequence': '顺序播放',
} as const

export function stepIndex(q: Queue, mode: PlaybackMode, delta: 1 | -1) {
  const size = q.ids.length
  const advance = mode === 'shuffle' && size > 1
    ? 1 + Math.floor(Math.random() * (size - 1))
    : delta
  return (q.index + advance + size) % size
}

export function afterEnd(q: Queue, mode: PlaybackMode): Queue {
  if (mode === 'sequence')
    return nextOnEnd(q)
  if (mode === 'single-loop')
    return q
  return {
    ...q,
    index: stepIndex(q, mode, 1),
    ended: false,
  }
}
