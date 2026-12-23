import assert from 'node:assert/strict'

export interface MediaSample {
  event: string
  ms: number
  track: string
  time: number
  paused: boolean
  ended: boolean
  ready: number
  error: number
  hidden: boolean
  session: string
}

// 合成曲库按编号自然接续。仅数 ended 不能识别播完最后一个完整样本后停住的情况。
export function verifyPlayback(events: MediaSample[], count: number, duration: number) {
  let ends = 0
  let started = false
  let loaded = false
  let atEnd = false
  let last = 0
  for (const e of events) {
    const source = `${ends % count}.wav`
    assert(!e.hidden && !e.error && e.event !== 'error', '隐藏或音频错误')
    switch (e.event) {
      case 'loadstart':
        assert(!loaded && e.track === source, '意外换源或重复加载')
        loaded = true
        break
      case 'playing':
        assert(loaded && e.track === source && !e.paused, '起播音源或状态异常')
        started = true
        break
      case 'pause':
        assert(e.ended && started && e.track === source && !atEnd, '出现非自然暂停')
        atEnd = true
        break
      case 'ended':
        assert(atEnd && e.track === source && Math.abs(e.time - duration) < 0.1, '曲目提前结束或漏记暂停')
        ends++
        atEnd = started = loaded = false
        break
      case 'sample': {
        const position = duration * ends + e.time
        assert(started && e.track === source && !e.paused && position > last, '跨曲后的进度未前进')
        last = position
      }
    }
  }
  assert(started && !atEnd && events.at(-1)?.event === 'sample', '结束后未续播或缺少最终采样')
  return { ends, last }
}
