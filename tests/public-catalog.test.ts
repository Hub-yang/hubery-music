import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { buildIndex } from '../src/catalog'
import { loadCatalog, resolveTrack } from '../src/catalog/load'
import { useCatalogStore } from '../src/stores/catalog'

const id = (n: number) => n.toString(16).padStart(64, '0')
function song(i: number) {
  return {
    id: id(i),
    artist: '甲',
    title: `歌${i}`,
    album: '新',
    albumId: id(9999),
    albumCover: null,
    trackNumber: i + 1,
    discNumber: null,
    albumOrder: i + 1,
    format: 'FLAC',
    cover: '',
    url: `https://www.huberyyang.site/audios/a/${i}.flac`,
    duration: null,
  }
}
function page(n: number, total = 101) {
  return {
    page: n,
    pageSize: 100,
    snapshot: 'first-key',
    total,
    items: Array.from({
      length: Math.min(total - (n - 1) * 100, 100),
    }, (_, i) => song((n - 1) * 100 + i)),
  }
}
beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.unstubAllGlobals())
it('专辑保留首次出现顺序与首曲封面，穿插散曲不改变分组', () => {
  const first = song(0)
  const other = {
    ...song(2),
    albumId: id(7),
    album: '另一张',
    albumOrder: 1,
  }
  const single = {
    ...song(3),
    albumId: null,
    album: null,
    albumOrder: null,
    trackNumber: null,
  }
  const last = song(1)
  const catalog = buildIndex([first, single, other, last])
  expect(catalog.albums).toEqual([
    {
      id: first.albumId,
      cover: first,
      items: [first, last],
    },
    {
      id: other.albumId,
      cover: other,
      items: [other],
    },
  ])
  expect(catalog.trackById.get(single.id)).toBe(single)
})
it('101 首收齐才发布，详情仅在 ID 缺失时请求一次', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json(page(1))).mockResolvedValueOnce(Response.json(page(2))).mockResolvedValueOnce(Response.json(song(200))).mockResolvedValueOnce(new Response('', { status: 404 }))
  vi.stubGlobal('fetch', request)
  const catalog = await loadCatalog(new AbortController().signal)
  expect(catalog.albums[0]?.items).toHaveLength(101)
  expect(catalog.tracks[100]?.title).toBe('歌100')
  expect(catalog.tracksByArtist.get('甲')).toHaveLength(101)
  expect((await resolveTrack(catalog, id(99)))?.title).toBe('歌99')
  expect((await resolveTrack(catalog, id(200)))?.title).toBe('歌200')
  expect(await resolveTrack(catalog, id(201))).toBeNull()
  expect(request.mock.calls.map(c => c[0])).toEqual([
    '/public/v1/music/tracks?page=1&pageSize=100&snapshot=new',
    '/public/v1/music/tracks?page=2&pageSize=100&snapshot=first-key',
    `/public/v1/music/tracks/${id(200)}`,
    `/public/v1/music/tracks/${id(201)}`,
  ])
})
it.each([
  '409',
  'snapshot',
  'total',
  'size',
  'duplicate',
  'order',
])('分页 %s 错误丢弃整批，只重取一次', async (reason) => {
  const request = vi.fn(async (url: string) => {
    if (url.includes('snapshot=new'))
      return Response.json(page(1))
    const data = page(2)
    if (reason === '409')
      return new Response('', { status: 409 })
    if (reason === 'snapshot')
      data.snapshot = 'moved'
    if (reason === 'total')
      data.total = 102
    if (reason === 'size')
      data.pageSize = 50
    if (reason === 'duplicate')
      data.items[0]!.id = id(0)
    if (reason === 'order')
      data.items[0]!.albumOrder = 1
    return Response.json(data)
  })
  vi.stubGlobal('fetch', request)
  await expect(loadCatalog(new AbortController().signal)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(4)
})
it('失效后只使用新批次，普通服务错误不重刷，不清除已有索引', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json(page(1))).mockResolvedValueOnce(new Response('', { status: 409 })).mockResolvedValueOnce(Response.json(page(1, 2))).mockResolvedValueOnce(new Response('', { status: 502 }))
  vi.stubGlobal('fetch', request)
  const store = useCatalogStore()
  await store.refresh()
  expect(store.index.tracks).toHaveLength(2)
  await store.refresh()
  expect(store.status).toBe('error')
  expect(store.index.tracks).toHaveLength(2)
  expect(request).toHaveBeenCalledTimes(4)
})
it('旧请求晚到不能覆盖新结果，空列表和失败分开', async () => {
  const late = Promise.withResolvers<Response>()
  const request = vi.fn().mockReturnValueOnce(late.promise).mockResolvedValueOnce(Response.json(page(1, 0)))
  vi.stubGlobal('fetch', request)
  const store = useCatalogStore()
  const a = store.refresh()
  expect(store.status).toBe('loading')
  await store.refresh()
  late.resolve(Response.json(page(1, 3)))
  await a
  expect(store.status).toBe('empty')
  expect(request.mock.calls[0]![1].signal.aborted).toBe(true)
  expect(store.index.tracks).toHaveLength(0)
})
it('拒绝错误媒体来源及无快照旧数据，不猜测路径', async () => {
  const bad = page(1, 1)
  bad.items[0]!.url = 'https://www.huberyyang.site/audios/../wrong'
  const request = vi.fn(async () => Response.json(bad))
  vi.stubGlobal('fetch', request)
  const store = useCatalogStore()
  await store.refresh()
  expect(store.status).toBe('error')
  bad.items[0] = song(0)
  bad.snapshot = ''
  await store.refresh()
  expect(store.status).toBe('error')
})
