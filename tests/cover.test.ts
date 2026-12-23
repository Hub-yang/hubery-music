import { expect, it, vi } from 'vitest'
import { createCoverCache } from '../src/features/coverCache'

it('相同地址共享解码，缓存有上限，失败的请求可以重新加载', async () => {
  const decode = vi.fn(async (url: string) => url)
  const load = createCoverCache(decode, 2)
  await Promise.all([
    load('a'),
    load('a'),
  ])
  expect(decode).toHaveBeenCalledTimes(1)
  await load('b')
  await load('a')
  await load('c')
  await load('b')
  expect(decode).toHaveBeenCalledTimes(4)
  decode.mockRejectedValueOnce(new Error('坏图'))
  await expect(load('d')).rejects.toThrow('坏图')
  await expect(load('d')).resolves.toBe('d')
})
