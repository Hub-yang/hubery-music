export const barCount = 85
export function waveState(i: number, progress: number, ranges: readonly { start: number, width: number }[]) {
  const at = (i + 0.5) / barCount
  if (progress >= at)
    return 'on'
  return ranges.some(r => at * 100 >= r.start && at * 100 < r.start + r.width)
    ? 'buffered'
    : ''
}

export function waveHeights(id: string) {
  let seed = 0
  for (const ch of id)
    seed = (seed * 31 + ch.charCodeAt(0)) % 997
  return Array.from({ length: barCount }, (_, i) => `${3 + (0.5 + 0.5 * Math.sin((i + seed * 13) * 0.41)) ** 0.52 * (6 + 11 * Math.sin(i * 453.22 + seed) ** 2)}px`)
}
