import { expect, it, vi } from 'vitest'
import { makeQueue } from '../src/player/queue'
import { createStorage } from '../src/storage/repository'

const longId = (n: number) => String(n).padStart(64, '0')
const queue = makeQueue('all', [
  longId(1),
  longId(2),
], 1)
function setup() {
  const data = new Map<string, string>()
  const setItem = vi.fn((key: string, value: string) => data.set(key, value))
  const store = createStorage({
    getItem: key => data.get(key) ?? null,
    setItem,
  })
  return { store, data, setItem }
}
it('仅在队列改变时写入完整 ID 序列，快照保留原索引', () => {
  const { store, setItem } = setup()
  store.savePlayback(queue, 42, 'shuffle')
  store.savePlayback(queue, 43, 'shuffle')
  expect(store.session()).toEqual({ queue, position: 43, mode: 'shuffle' })
  expect(setItem.mock.calls.filter(([key]) => key.endsWith(':queue'))).toHaveLength(1)
})
it('中断写入、错误索引、损坏数据不能恢复成另一首歌', () => {
  const { store, data } = setup()
  store.savePlayback(queue, 42, 'sequence')
  const key = 'hubery-music:v1:playback'
  const record = JSON.parse(data.get(key)!)
  for (const patch of [
    { version: 'wrong' },
    { index: 0 },
    { position: -2 },
    { mode: 'bogus' },
  ]) {
    data.set(key, JSON.stringify({
      ...record,
      ...patch,
    }))
    expect(store.session()).toBeNull()
  }
  data.set(key, 'invalid')
  expect(store.session()).toBeNull()
})
it('浏览器拒绝本地存储时不抛出异常', () => {
  const deny = () => {
    throw new Error('storage disabled')
  }
  const store = createStorage({ getItem: deny, setItem: deny })
  expect(store.session()).toBeNull()
  expect(() => store.savePlayback(queue, 32, 'sequence')).not.toThrow()
})

it('天气与亮暗独立于播放保存，越界和损坏的偏好回到亮色小雪', () => {
  const { store } = setup()
  expect(store.appearance()).toEqual({ sky: 2, dark: false })
  store.write('appearance', { sky: 1, dark: true })
  expect(store.appearance()).toEqual({ sky: 1, dark: true })
  for (const sky of [-1, 4, 1.5, '3', null]) {
    store.write('appearance', { sky, dark: true })
    expect(store.appearance()).toEqual({ sky: 2, dark: false })
  }
  expect(store.session()).toBeNull()
})
