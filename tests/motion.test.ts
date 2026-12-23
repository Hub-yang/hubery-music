import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { advance, curve, phase } from '../src/motion/timing'
import { useBrowseStore } from '../src/stores/browse'
import { useCatalogStore } from '../src/stores/catalog'
import { fixtureTracks } from './fixtures/catalog'

vi.mock('../src/stores/library', () => ({
  useLibraryStore: () => ({
    likes: new Set(),
    recent: [],
  }),
}))

it('从任意位置按同一时间轴折返，连续两次反向不跳回端点', () => {
  for (const x of [0.2, 0.5, 0.8]) {
    const p = advance(x, 0, 16)
    expect(p).toBeCloseTo(x - 16 / 1010)
    expect(advance(p, 1, 16)).toBeCloseTo(x)
    expect(curve(x)).toBeCloseTo(1 - curve(1 - x))
  }
  expect(advance(0.99, 1, 30)).toBe(1)
  expect(advance(0, 1, 500)).toBeLessThan(0.05)
  expect(phase(0.2, 0.21, 0.8)).toBe(0)
  expect(phase(0.9, 0.21, 0.8)).toBe(1)
})
it('抽屉、歌词、画廊逐层返回，单纯开合不修改筛选，翻页才选专辑', async () => {
  setActivePinia(createPinia())
  const store = useBrowseStore()
  await useCatalogStore().refresh(fixtureTracks)
  store.tab = '我喜欢'
  store.toggleGallery()
  store.back()
  expect(store.tab).toBe('我喜欢')
  store.toggleGallery()
  store.turn(-1)
  store.toggleLyrics()
  expect(store.gallery).toBe(true)
  expect(store.expanded).toBe(true)
  store.back()
  expect(store.expanded).toBe(false)
  expect(store.gallery).toBe(true)
  store.back()
  expect(store.gallery).toBe(false)
  expect(store.source).toBe('album:2')
})

it('封套在首尾跨界保持唯一，四张最远一张跟随方向，长曲库限制节点数量', async () => {
  const { nearby, distance } = await import('../src/motion/album')
  for (const n of [0, 1, 2, 3, 4, 5, 9, 1000]) {
    for (const slot of [-1, 0, 1, 3, 100]) {
      const indices = nearby(slot, n, 2)
      expect(new Set(indices).size).toBe(Math.min(n, 5))
      expect(indices.every(i => i >= 0 && i < n)).toBe(true)
    }
  }
  expect(distance(2, 4, 1)).toBe(2)
  expect(distance(2, 4, -1)).toBe(-2)
  expect(distance(2, 3, 1)).toBe(-1)
})

it('波形缓冲识别不连续区间，播放覆盖缓冲，零进度不误亮', async () => {
  const { waveState } = await import('../src/motion/wave')
  const ranges = [
    { start: 0, width: 30 },
    { start: 60, width: 20 },
  ]
  expect(waveState(0, 0, [])).toBe('')
  expect(waveState(5, 0.1, ranges)).toBe('on')
  expect(waveState(12, 0.1, ranges)).toBe('buffered')
  expect(waveState(37, 0.1, ranges)).toBe('')
  expect(waveState(60, 0.1, ranges)).toBe('buffered')
  expect(waveState(84, 1, ranges)).toBe('on')
})
