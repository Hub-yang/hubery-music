import { expect, it, vi } from 'vitest'
import { createPlayer } from '../src/player/controller'
import { makeQueue } from '../src/player/queue'
import { fixtureTracks } from './fixtures/catalog'

class Media extends EventTarget {
  src = ''
  currentTime = 0
  duration = 64
  readyState = 1
  paused = true
  ended = false
  error: unknown = null
  volume = 1
  muted = false
  get currentSrc() { return this.src }
  fire(name: string) { this.dispatchEvent(new Event(name)) }
  play = vi.fn(async () => {
    this.paused = false
    this.fire('playing')
  })

  pause() { this.paused = true }
  removeAttribute() { this.src = '' }
  load() {
    this.currentTime = 0
    this.error = null
  }

  fail() {
    this.error = { code: 3 }
    this.fire('error')
  }
}
const tracks = fixtureTracks.slice(0, 5)
const queue = makeQueue('all', tracks.map(t => t.id))
const first = tracks[0]!
function setup(resolve = async (id: string) => tracks.find(t => t.id === id) ?? null) {
  const media = new Media()
  const lookup = vi.fn(resolve)
  const p = createPlayer(media as unknown as HTMLAudioElement, lookup)
  // P1 基线为顺序播放，其他模式的用例显式指定。
  p.mode.value = 'sequence'
  return {
    media,
    p,
    lookup,
    attempts: () => lookup.mock.calls.map(([id]) => id),
  }
}
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))
it('连续四首请求失败仍播放第五首', async () => {
  const { p, attempts } = setup(async (id) => {
    if (id !== '4')
      throw new Error('404')
    return tracks[4]!
  })
  p.start(queue, 'play', 0)
  await flush()
  expect(attempts()).toEqual(['0', '1', '2', '3', '4'])
  expect(p.state.value).toMatchObject({
    status: 'playing',
    track: { id: '4' },
  })
})
it('全部失败时停止，不重复请求', async () => {
  const { p, attempts } = setup(async () => null)
  p.start(queue, 'play', 0)
  await flush()
  expect(attempts()).toEqual(['0', '1', '2', '3', '4'])
  expect(p.state.value.status).toBe('failed')
  expect(p.notice.value?.text).toContain('暂无可播放')
})
it('同一媒体错误事件与播放拒绝只切一次', async () => {
  const { media, p, attempts } = setup()
  media.play.mockImplementationOnce(async () => {
    media.fail()
    throw new DOMException('invalid', 'NotSupportedError')
  })
  p.start(queue, 'play', 0)
  await flush()
  expect(attempts()).toEqual(['0', '1'])
  expect(p.state.value).toMatchObject({
    status: 'playing',
    track: { id: '1' },
  })
})
it('缓冲时不切歌，拖动按有效时长限制，正常结束接下一首', async () => {
  const { media, p } = setup()
  p.start(queue, 'play', 0)
  await flush()
  media.fire('waiting')
  expect(p.state.value.status).toBe('buffering')
  p.seek(90)
  expect(media.currentTime).toBe(64)
  media.ended = true
  media.fire('ended')
  await flush()
  expect(p.state.value.track?.id).toBe('1')
})
it('权限不足时暂停，用户操作后可继续', async () => {
  const { media, p, attempts } = setup()
  media.play.mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'))
  p.start(queue, 'play', 0)
  await flush()
  expect(p.state.value.status).toBe('paused')
  p.resume()
  await flush()
  expect(p.state.value.status).toBe('playing')
  expect(attempts()).toEqual(['0'])
})
it('已知断网保留当前队列，停止尝试其他歌曲', async () => {
  vi.stubGlobal('navigator', { onLine: false })
  try {
    const {
      p,
      attempts,
    } = setup(async () => {
      throw new Error('network')
    })
    p.start(queue, 'play', 0)
    await flush()
    expect(p.state.value).toMatchObject({
      status: 'paused',
      queue: { index: 0 },
    })
    expect(attempts()).toEqual(['0'])
  }
  finally { vi.unstubAllGlobals() }
})
it('检查模式静默恢复有效进度，未知时长等待元数据', async () => {
  const { p, media } = setup()
  media.readyState = 0
  p.start(queue, 'check', 42)
  await flush()
  expect(media.currentTime).toBe(0)
  media.readyState = 1
  media.fire('loadedmetadata')
  media.fire('canplay')
  expect(p.state.value.status).toBe('paused')
  expect(media.currentTime).toBe(42)
  expect(media.play).not.toHaveBeenCalled()
})
it('静默恢复时原曲缺失、下一首解码失败，停在第三首开头', async () => {
  const { p, media, attempts } = setup(async id => id === '0'
    ? null
    : tracks[Number(id)]!)
  p.start(queue, 'check', 42)
  await flush()
  media.fail()
  await flush()
  media.fire('canplay')
  expect(p.state.value).toMatchObject({
    status: 'paused',
    track: { id: '2' },
  })
  expect(attempts()).toEqual(['0', '1', '2'])
  expect(media.currentTime).toBe(0)
  expect(media.play).not.toHaveBeenCalled()
})
it('失败后正在找下一首时暂停可阻止迟到的起播', async () => {
  const { p, media } = setup()
  p.start(queue, 'play', 0)
  await flush()
  media.fail()
  p.pause()
  await flush()
  expect(p.state.value.status).toBe('paused')
  expect(media.paused).toBe(true)
  expect(media.play).toHaveBeenCalledTimes(1)
})
it('a→B→A 按操作次序丢弃旧的加载结果，销毁后不再处理媒体事件', async () => {
  const late = Promise.withResolvers<typeof first>()
  const { p, media, lookup } = setup()
  lookup.mockReturnValueOnce(late.promise)
  p.start(queue, 'play', 0)
  p.start({ ...queue, index: 1 }, 'play', 0)
  p.start(queue, 'play', 0)
  late.resolve({ ...first, url: 'stale' })
  await flush()
  expect(media.src).toBe(first.url)
  expect(media.play).toHaveBeenCalledTimes(1)
  p.dispose()
  media.fail()
  await flush()
  expect(media.src).toBe('')
  expect(media.paused).toBe(true)
})
it('音量有边界，静音和取消静音保留原值', () => {
  const { p, media } = setup()
  p.setVolume(2)
  expect(media.volume).toBe(1)
  p.setVolume(0.42)
  p.setMuted(true)
  expect(media.muted).toBe(true)
  p.setMuted(false)
  expect(media.volume).toBe(0.42)
})

it('静默检查后点击播放才发生解码错误，后续曲目按最新意图自动起播', async () => {
  const { p, media, attempts } = setup()
  p.start(queue, 'check', 42)
  await flush()
  media.play.mockRejectedValueOnce(new DOMException('invalid', 'NotSupportedError'))
  p.resume()
  await flush()
  expect(attempts()).toEqual(['0', '1'])
  expect(p.state.value).toMatchObject({
    status: 'playing',
    track: { id: '1' },
  })
  expect(media.currentTime).toBe(0)
})

it('缓冲期间系统暂停后停止等待，恢复时沿用已加载音源', async () => {
  const { p, media, attempts } = setup()
  p.start(queue, 'play', 0)
  await flush()
  media.fire('waiting')
  media.pause()
  media.fire('pause')
  expect(p.state.value.status).toBe('paused')
  p.resume()
  await flush()
  expect(attempts()).toEqual(['0'])
  expect(p.state.value.status).toBe('playing')
})

it('主动选择损坏的末曲会补查队首，顺播结束时不再次绕回', async () => {
  const { p, media, attempts } = setup(async id => id === '2'
    ? null
    : tracks[Number(id)]!)
  p.start(makeQueue('album:A', ['0', '1', '2'], 2), 'play', 0)
  await flush()
  expect(p.state.value.track?.id).toBe('0')
  for (const id of ['0', '1']) {
    expect(p.state.value.track?.id).toBe(id)
    media.ended = true
    media.fire('ended')
    await flush()
  }
  expect(attempts()).toEqual(['2', '0', '1'])
  expect(p.state.value).toMatchObject({
    status: 'ended',
    queue: { ended: true },
  })
})

it('原曲检查尚未返回时点播放，只发一次请求且保留进度', async () => {
  const { p, media, lookup, attempts } = setup()
  const response = Promise.withResolvers<typeof first>()
  lookup.mockReturnValueOnce(response.promise)
  p.start(queue, 'check', 42)
  p.resume()
  response.resolve(first)
  await flush()
  expect(attempts()).toEqual(['0'])
  expect(p.state.value.status).toBe('playing')
  expect(media.currentTime).toBe(42)
})

it('顺播末尾失效时只跳过一次，不能错误提示整队都失效', async () => {
  const { p, media, attempts } = setup(async id => id === '0'
    ? first
    : null)
  p.start(makeQueue('album:A', ['0', '1']), 'play', 0)
  await flush()
  media.ended = true
  media.fire('ended')
  await flush()
  expect(p.state.value.status).toBe('ended')
  expect(attempts()).toEqual(['0', '1'])
  expect(p.notice.value?.text).not.toContain('暂无可播放')
})

it.each([false, true])('末曲失效时恢复上一首实测时长，损坏曲先读到时长 %s', async (decoded) => {
  const { p, media } = setup(async id => id === '0' || decoded
    ? {
        ...tracks[Number(id)]!,
        duration: null,
      }
    : null)
  p.start(makeQueue('all', ['0', '1']), 'play', 0)
  await flush()
  media.ended = true
  media.duration = 90
  media.fire('ended')
  await flush()
  if (decoded)
    media.fail()
  await flush()
  expect(p.state.value.status).toBe('ended')
  expect([p.duration.value, p.position.value]).toEqual([64, 64])
})

it('列表循环跨过队尾，单曲循环自然结束复播，手动切歌能切走', async () => {
  const { p, media, attempts } = setup()
  p.mode.value = 'list-loop'
  p.start(makeQueue('all', ['0', '1'], 1))
  await flush()
  media.ended = true
  media.fire('ended')
  await flush()
  expect(attempts()).toEqual(['1', '0'])
  p.mode.value = 'single-loop'
  media.fire('ended')
  await flush()
  expect(p.state.value.track?.id).toBe('0')
  expect(media.play).toHaveBeenCalledTimes(3)
  p.step(1)
  await flush()
  expect(p.state.value.track?.id).toBe('1')
})

it.each([
  'single-loop',
  'list-loop',
  'shuffle',
  'sequence',
] as const)('模式 %s 下失败只查一轮', async (mode) => {
  const { p, attempts } = setup(async () => null)
  p.mode.value = mode
  p.start(queue, 'check', 45)
  await flush()
  expect(attempts().sort()).toEqual(['0', '1', '2', '3', '4'])
  expect(p.state.value.status).toBe('failed')
})

it('改模式不中断缓冲，顺播结束后底栏从首曲重播', async () => {
  const { p, media, attempts } = setup()
  p.start(makeQueue('all', ['0', '1'], 1))
  await flush()
  media.fire('waiting')
  p.mode.value = 'shuffle'
  expect(p.state.value.status).toBe('buffering')
  p.mode.value = 'sequence'
  media.ended = true
  media.fire('ended')
  await flush()
  expect(p.state.value.status).toBe('ended')
  p.resume()
  await flush()
  expect(attempts()).toEqual(['1', '0'])
})

it('连续坏曲间切换模式，更新后续策略但不重试本轮已跳过的 ID', async () => {
  const { p, media, attempts } = setup()
  p.start(makeQueue('all', ['0', '1', '2']))
  await flush()
  media.ended = true
  media.fire('ended')
  media.ended = false
  await flush()
  media.fail()
  await flush()
  p.mode.value = 'list-loop'
  media.fail()
  await flush()
  expect(attempts()).toEqual(['0', '1', '2', '0'])
  expect(p.state.value.status).toBe('playing')
  media.fail()
  await flush()
  expect(attempts()).toHaveLength(4)
  expect(p.state.value.status).toBe('failed')
})

it.each(['playing', 'waiting', 'loading'])('外部暂停发生在 %s 时，仅同步状态并保存原位，不重复调用暂停', async (phase) => {
  const { p, media, attempts } = setup()
  const pending = Promise.withResolvers<void>()
  if (phase === 'loading') {
    media.play.mockImplementationOnce(() => {
      media.paused = false
      return pending.promise
    })
  }
  p.start(queue)
  await flush()
  media.currentTime = 11.1
  if (phase === 'waiting')
    media.fire('waiting')
  const paused = vi.spyOn(media, 'pause')
  media.paused = true
  media.fire('pause')
  expect(p.state.value.status).toBe('paused')
  expect(paused).not.toHaveBeenCalled()
  if (phase !== 'loading')
    expect(p.position.value).toBe(11.1)
  if (phase === 'loading')
    pending.reject(new DOMException('interrupted', 'AbortError'))
  await flush()
  expect(p.state.value.status).toBe('paused')
  p.resume()
  await flush()
  expect(attempts()).toEqual(['0'])
  expect(p.state.value.status).toBe('playing')
  expect(media.currentTime).toBe(11.1)
})

it('外部暂停后从媒体控件恢复，保留原位并在结束时继续队列', async () => {
  const { p, media, attempts } = setup()
  p.start(queue)
  await flush()
  media.currentTime = 11
  media.pause()
  media.fire('pause')
  media.fire('playing')
  expect(p.state.value.status).toBe('paused')
  media.paused = false
  media.fire('play')
  media.fire('playing')
  expect(p.state.value.status).toBe('playing')
  expect(media.currentTime).toBe(11)
  expect(media.play).toHaveBeenCalledTimes(1)
  media.ended = true
  media.fire('ended')
  await flush()
  expect(attempts()).toEqual(['0', '1'])
})

it('续播请求尚未完成时被系统暂停，以媒体实际位置更新原进度', async () => {
  const { p, media, attempts } = setup()
  p.start(queue)
  await flush()
  media.currentTime = 11
  p.pause()
  const request = Promise.withResolvers<void>()
  media.play.mockImplementationOnce(() => {
    media.paused = false
    return request.promise
  })
  p.resume()
  media.currentTime = 11.1
  media.paused = true
  media.fire('pause')
  request.reject(new DOMException('interrupted', 'AbortError'))
  await flush()
  expect(p.state.value.status).toBe('paused')
  expect(p.canSave.value).toBe(true)
  expect(p.position.value).toBe(11.1)
  expect(attempts()).toEqual(['0'])
})
