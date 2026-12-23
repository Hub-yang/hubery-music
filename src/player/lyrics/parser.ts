export interface LyricLine {
  time: number
  texts: string[]
}
export interface ParsedLyrics {
  type: 'timed' | 'plain' | 'empty'
  lines: LyricLine[]
  plainText?: string
}

const timestamp = /\[(\d{1,4}):([0-5]?\d)(?:[.:](\d{1,3}))?\]/g
const metadata = /^\[(?:ar|al|ti|au|by|length|offset|re|ve|tool|id|language):.*\]$/i
export function parseLyrics(raw: string): ParsedLyrics {
  const offset = Number(raw.match(/\[offset:\s*([+-]?\d{1,9})\s*\]/i)?.[1] ?? 0)
  const grouped = new Map<number, string[]>()
  const plain: string[] = []
  for (const line of raw.split(/\r\n?|\n/)) {
    const text = line.replace(timestamp, '').trim()
    if (!text || metadata.test(text))
      continue
    plain.push(text)
    for (const [, minute, second, fraction] of line.matchAll(timestamp)) {
      const ms = Number((fraction ?? '').padEnd(3, '0'))
      const time = Math.max(0, (Number(minute) * 60 + Number(second)) * 1000 + ms - offset)
      const group = grouped.get(time) ?? []
      if (!group.includes(text))
        group.push(text)
      grouped.set(time, group)
    }
  }
  if (!grouped.size) {
    return {
      type: plain.length ? 'plain' : 'empty',
      plainText: plain.join('\n'),
      lines: [],
    }
  }
  const lines = Array.from(grouped, ([time, texts]) => ({ time, texts })).sort((a, b) => a.time - b.time)
  return { type: 'timed', lines }
}
