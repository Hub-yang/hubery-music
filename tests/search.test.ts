import { expect, it } from 'vitest'
import { createSearch } from '../src/catalog/search'
import { fixtureTracks } from './fixtures/catalog'

it('按原序匹配专辑、歌手与歌名，忽略边界空白和全半角大小写', () => {
  const all = [
    ...fixtureTracks,
    { ...fixtureTracks[0]!, id: '11', title: 'BLUE' },
  ]
  const query = createSearch(all)
  expect(query(' ｂｌｕｅ ')).toEqual([
    all.at(-1),
  ])
  expect(query('启示录')).toEqual(all.slice(6, 9))
  expect(query('林俊杰')).toEqual(all.slice(3, 6))
  expect(query('')).toBe(all)
  expect(query('无匹配')).toEqual([])
})

it('仅打开抽屉不扫描曲库，首次有效输入后复用同一份索引', () => {
  let reads = 0
  const tracks = [
    {
      ...fixtureTracks[0]!,
      get title() {
        reads++
        return '初雪'
      },
    },
  ]
  const query = createSearch(tracks)
  expect(query(' ')).toBe(tracks)
  expect(reads).toBe(0)
  expect(query('雪')).toHaveLength(1)
  expect(query('初')).toHaveLength(1)
  expect(reads).toBe(1)
})
