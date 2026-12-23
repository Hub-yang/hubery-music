import { expect, it } from 'vitest'
import { candidates } from '../src/player/attempt'
import { makeQueue } from '../src/player/queue'

it('末曲失效可补查队首且不会重复', () => {
  expect([
    ...candidates(makeQueue('all', ['a', 'b', 'c'], 2)),
  ]).toEqual(['c', 'a', 'b'])
  expect([
    ...candidates(makeQueue('all', ['a', 'b', 'c', 'a'], 1)),
  ]).toEqual(['b', 'c', 'a'])
})
it('空队列和单曲均可有限结束', () => {
  expect([
    ...candidates(makeQueue('all', [])),
  ]).toEqual([])
  expect([
    ...candidates(makeQueue('all', ['a'])),
  ]).toEqual(['a'])
})
