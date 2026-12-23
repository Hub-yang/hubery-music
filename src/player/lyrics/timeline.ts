import type { LyricLine } from './parser'

export function lineAt(lines: readonly LyricLine[], time: number) {
  let low = 0
  let high = lines.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (lines[mid]!.time <= time)
      low = mid + 1
    else high = mid
  }
  return low - 1
}
