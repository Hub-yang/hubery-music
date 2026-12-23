import { expect, it } from 'vitest'
import { afterEnd } from '../src/player/mode'
import { albumAction, makeQueue, nextOnEnd } from '../src/player/queue'

it('浏览顺序变化不改变已在播放的队列', () => {
  const source = ['a', 'b', 'c']
  const queue = makeQueue('all', source, 1)
  source.reverse()
  expect(queue.ids).toEqual(['a', 'b', 'c'])
  expect(nextOnEnd(queue)).toMatchObject({ index: 2, ended: false })
})
it('顺序播放自然到末尾停止，重按专辑才从头开始', () => {
  const final = nextOnEnd(makeQueue('album:A', ['a', 'b'], 1))
  expect(final).toMatchObject({ index: 1, ended: true })
  expect(albumAction(final, 'A', false)).toBe('start')
})
it('按实际队列识别重复点击和暂停续播', () => {
  const current = makeQueue('album:A', ['a', 'b'], 1)
  expect(albumAction(current, 'A', false)).toBe('keep')
  expect(albumAction(current, 'A', true)).toBe('resume')
  expect(albumAction(current, 'B', false)).toBe('start')
  expect(albumAction(makeQueue('all', ['a', 'b'], 1), 'A', false)).toBe('start')
  expect(albumAction(null, 'A', false)).toBe('start')
})

it('随机模式跨过当前曲，只有一首时保留原曲', () => {
  for (const size of [1, 2, 9]) {
    for (let i = 0; i < size; i++) {
      const queue = makeQueue('all', Array.from({ length: size }, (_, j) => String(j)), i)
      const next = afterEnd(queue, 'shuffle')
      expect(next.ids[next.index]).toBeDefined()
      expect(next.index === i).toBe(size === 1)
    }
  }
})
