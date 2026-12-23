import { expect, it } from 'vitest'
import { parseLyrics } from '../src/player/lyrics/parser'
import { lineAt } from '../src/player/lyrics/timeline'

it('标准化偏移、多时间戳、乱序和同刻原文译文', () => {
  const data = parseLyrics('\uFEFF[ti:测试]\r\n[00:04.321][00:01.20]第一句\n[00:01.2]译文\n[offset:+200]\n[01:70]坏数据')
  expect(data.type).toBe('timed')
  expect(data.lines).toEqual([
    {
      time: 1000,
      texts: ['第一句', '译文'],
    },
    {
      time: 4121,
      texts: ['第一句'],
    },
  ])
  expect([0, 1000, 4120, 4121, 9000, 1100].map(t => lineAt(data.lines, t))).toEqual([-1, 0, 0, 1, 1, 0])
})
it('无时间戳正文不伪造句子，元信息单独出现是空词', () => {
  expect(parseLyrics('[ar:甲]\n 一行 \n另一行')).toMatchObject({ type: 'plain', plainText: '一行\n另一行', lines: [] })
  expect(parseLyrics('[ti:标题]\n[00:03.32]  ').type).toBe('empty')
})
