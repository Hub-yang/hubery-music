import type { Page } from '@playwright/test'
import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import { serveAudio } from '../fixtures/serveAudio'
import { makeWav } from '../fixtures/wav'

test.use({ baseURL: 'http://127.0.0.1:46123' })
const api = '**/public/v1/music/tracks?*'
const id = (i: number) => i.toString(16).padStart(64, '0')
function catalog(count: number) {
  const items = Array.from({ length: count }, (_, i) => ({
    title: `歌${i}`,
    artist: '甲',
    album: `新专辑${i}`,
    albumId: id(i + 1),
    id: id(i + 1000),
    albumCover: null,
    discNumber: null,
    albumOrder: 1,
    trackNumber: null,
    format: 'WAV',
    duration: null,
    cover: '',
    url: `https://www.huberyyang.site/audios/${i}.wav`,
  }))
  return {
    snapshot: 'page-token',
    page: 1,
    pageSize: 100,
    items,
    total: count,
  }
}
async function open(page: Page) {
  await page.goto('/')
  await expect(page.locator('.library')).toBeVisible({ timeout: 1600 })
}
test('等待期间、失败重载和成功空库分别呈现', async ({ page }) => {
  const start = Promise.withResolvers<void>()
  let calls = 0
  await page.route(api, async (r) => {
    calls++
    await start.promise
    if (calls === 1) {
      await r.fulfill({ status: 502 })
    }
    else {
      await r.fulfill({
        json: catalog(0),
      })
    }
  })
  await open(page)
  await expect(page.getByLabel('正在加载曲库')).toBeVisible({ timeout: 1400 })
  start.resolve()
  await page.getByRole('button', { name: '重新加载' }).click()
  await expect(page.getByText('暂无歌曲')).toBeVisible()
  await expect(page.getByRole('button', { name: '播放', exact: true })).toBeDisabled()
  expect(calls).toBe(2)
})
test('100 张专辑只挂载相邻唱片，浏览不预读，按实际时长回填，真实曲库不含样本收藏', async ({ page }) => {
  const requests: string[] = []
  await page.route(api, r => r.fulfill({
    json: catalog(100),
  }))
  await page.route('**/audios/*.wav', (r) => {
    requests.push(r.request().url())
    return r.fulfill({
      contentType: 'audio/wav',
      body: Buffer.from(makeWav(0)),
    })
  })
  await open(page)
  await expect(page.locator('.edition')).toHaveText('01 / 100', { timeout: 1400 })
  await expect(page.locator('.plate')).toHaveCount(3)
  await page.getByRole('button', { name: '上一张专辑' }).click()
  await expect(page.locator('.edition')).toHaveText('100 / 100')
  await expect(page.locator('.row time')).toHaveText('--:--')
  expect(requests).toHaveLength(0)
  await page.getByRole('button', { name: '播放专辑 新专辑99' }).click()
  await expect(page.locator('.row time')).toHaveText('01:04')
  await page.getByRole('button', { name: '我喜欢' }).click()
  await expect(page.locator('.row')).toHaveCount(0)
  await page.getByRole('button', { name: '最近播放' }).click()
  await expect(page.locator('.row strong')).toHaveText('歌99')
  expect(requests[0]).toContain('/99.wav')
})
test('单张专辑缺图可用，长名不撑开页面，刷新后移除专辑只剩散曲', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 724 })
  let n = 0
  await page.route(api, (r) => {
    const data = catalog(1)
    if (n++) {
      Object.assign(data.items[0]!, { album: null, albumId: null, albumOrder: null })
    }
    else {
      Object.assign(data.items[0]!, {
        album: '长标题'.repeat(25),
        albumCover: 'https://www.huberyyang.site/covers/fail.jpg',
      })
    }
    return r.fulfill({ json: data })
  })
  await page.route('**/covers/fail.jpg', r => r.fulfill({ status: 404 }))
  await open(page)
  await expect(page.locator('.edition')).toHaveText('01 / 01', { timeout: 1400 })
  await expect(page.getByRole('button', { name: '下一张专辑' })).toBeDisabled()
  await expect(page.locator('.jacket .pic').first()).toHaveClass(/fallback/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.reload()
  await expect(page.locator('.shelf')).toContainText('暂无专辑')
  await expect(page.locator('.row')).toHaveCount(1)
})

test.describe('移动端减少动态效果', () => {
  test.use({
    viewport: { width: 375, height: 724 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })

  test('十张专辑触控翻页跨过首尾，浏览不触发播放', async ({ page }) => {
    await page.route(api, r => r.fulfill({
      json: catalog(10),
    }))
    await open(page)
    const counter = page.locator('.edition')
    await expect(counter).toHaveText('01 / 10')
    await page.getByRole('button', { name: '上一张专辑' }).tap()
    await expect(counter).toHaveText('10 / 10')
    await expect(page.locator('.row strong')).toHaveText('歌9')
    const next = page.getByRole('button', { name: '下一张专辑' })
    for (let i = 0; i < 3; i++)
      await next.tap()
    await expect(counter).toHaveText('03 / 10')
    await expect(page.locator('.row strong')).toHaveText('歌2')
    await expect(page.locator('.plate')).toHaveCount(3)
    await expect(page.locator('audio')).toHaveJSProperty('currentSrc', '')
  })
})

test('匹配到歌词不误报无词，封面晚到不覆盖最新歌曲', async ({ page }) => {
  const data = catalog(3)
  const origin = 'https://www.huberyyang.site'
  data.items.forEach((t, i) => Object.assign(t, {
    cover: `${origin}/covers/${i}.jpg`,
    albumCover: `${origin}/covers/${i}.jpg`,
    lyricsUrl: i === 2
      ? `${origin}/lrcs/test.lrc`
      : undefined,
  }))
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/lrcs/test.lrc', r => r.fulfill({ body: '[00:00]新歌' }))
  const upload = Promise.withResolvers<void>()
  await page.route('**/covers/*.jpg', async (r) => {
    if (r.request().url().endsWith('/1.jpg'))
      await upload.promise
    await r.fulfill({ path: 'tests/fixtures/artwork.jpg', contentType: 'image/jpeg' })
  })
  await page.route('**/audios/*.wav', r => r.fulfill({
    contentType: 'audio/wav',
    body: Buffer.from(makeWav(0)),
  }))
  await open(page)
  const cover = page.locator('footer .thumb img')
  await expect(cover).toHaveAttribute('src', /0\.jpg$/)
  await page.getByRole('button', { name: '播放 歌1', exact: true }).click()
  await page.getByRole('button', { name: '播放 歌2', exact: true }).click()
  await expect(cover).toHaveAttribute('src', /2\.jpg$/)
  const delayed = page.waitForResponse(r => r.url().endsWith('/1.jpg'))
  upload.resolve()
  await delayed
  await expect(page.locator('.nowCard .nowText strong')).toHaveText('歌2')
  await expect(cover).toHaveAttribute('src', /2\.jpg$/)
  await expect(page.locator('.verseBtn')).not.toHaveText('暂无歌词', { timeout: 1000 })
})

test('重访保留原队列，当前歌曲缺失查详情，替代曲零进度保持暂停，重新出现时恢复收藏', async ({ page }) => {
  const data = catalog(3)
  const initial = [...data.items]
  const lookups: string[] = []
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/public/v1/music/tracks/*', (r) => {
    lookups.push(r.request().url())
    return r.fulfill({ status: 404 })
  })
  await page.route('**/audios/*.wav', serveAudio)
  await open(page)
  await page.locator('.row .entry').nth(1).click()
  const audio = page.locator('audio')
  await expect(audio).toHaveJSProperty('paused', false)
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0)
  await page.locator('.footFav').click()
  await audio.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 32
  })
  await expect(page.locator('.meter time').first()).toHaveText('00:32')
  await page.locator('.mainkey').click()
  await page.reload()
  await expect(page.locator('.meter time').first()).toHaveText('00:32', { timeout: 2500 })
  await expect(audio).toHaveJSProperty('paused', true)
  await expect(page.locator('.footFav')).toHaveAttribute('aria-pressed', 'true')
  data.items = [initial[2]!, initial[0]!]
  data.total = 2
  await page.reload()
  await expect(page.locator('footer strong')).toHaveText('歌2')
  await expect(audio).toHaveJSProperty('paused', true)
  await expect.poll(() => lookups.length).toBe(1)
  await expect(audio).toHaveJSProperty('currentTime', 0)
  await page.getByRole('button', { name: '我喜欢' }).click()
  await expect(page.locator('.row')).toHaveCount(0)
  data.items = initial
  data.total = 3
  await page.reload()
  await page.getByRole('button', { name: '我喜欢' }).click()
  await expect(page.locator('.row strong')).toHaveText('歌1')
  await page.getByRole('button', { name: '最近播放' }).click()
  await expect(page.locator('.row strong')).toHaveText('歌1')
})

test('歌词时间轴跨行同步，手机展开收起不重取，纯文本与故障分开', async ({ page }) => {
  const data = catalog(4)
  let words = 0
  data.items.forEach((t, i) => Object.assign(t, { lyricsUrl: `https://www.huberyyang.site/lrcs/${i}.lrc` }))
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/audios/*.wav', serveAudio)
  await page.route('**/lrcs/*.lrc', (r) => {
    words++
    const url = r.request().url()
    if (url.endsWith('2.lrc'))
      return r.fulfill({ status: 500 })
    return r.fulfill({
      body: url.endsWith('0.lrc')
        ? '[00:00]起点\n[00:05]岸边'
        : '一行正文\n不带时间',
    })
  })
  await open(page)
  await page.locator('.row .entry').first().click()
  await expect(page.locator('.lyrics .lit')).toHaveText('起点', { timeout: 2000 })
  await page.locator('audio').evaluate((a: HTMLAudioElement) => {
    a.currentTime = 8
  })
  await expect(page.locator('.lyrics .lit')).toHaveText('岸边')
  await page.locator('.verseBtn').click()
  await page.setViewportSize({ width: 375, height: 724 })
  await expect(page.locator('.lyrics .lit')).toBeVisible()
  await expect.soft(page.locator('.nowCard .deck')).toBeVisible({ timeout: 900 })
  const wordsBox = (await page.locator('.verseBtn').boundingBox())!
  const detailsBox = (await page.locator('.expanded .details').boundingBox())!
  expect.soft(wordsBox.height).toBeGreaterThan(100)
  expect.soft(detailsBox.y + detailsBox.height).toBeLessThanOrEqual(wordsBox.y)
  expect.soft((await page.locator('.collapseWords').boundingBox())!.x).toBeGreaterThan(280)
  await page.getByRole('button', { name: '收起歌词', exact: true }).first().click()
  await page.locator('.thumb').click()
  await expect(page.locator('.lyrics .lit')).toHaveText('岸边')
  expect(words).toBe(1)
  await page.locator('footer [aria-label="下一首"]').click()
  await expect(page.locator('.plainWords')).toContainText('一行正文')
  await page.locator('footer [aria-label="下一首"]').click()
  await expect(page.getByText('歌词暂不可用')).toBeVisible()
  await expect(page.locator('audio')).toHaveJSProperty('paused', false)
})

test('实际音频格式和分段缓冲可见，歌词索引暂缺不当作缺词', async ({ page }) => {
  await page.route(api, r => r.fulfill({
    json: catalog(1),
    headers: { 'X-Lyrics-Index': 'partial' },
  }))
  await page.route('**/audios/*.wav', serveAudio)
  await open(page)
  await expect(page.locator('.nowCard')).toContainText('歌词暂不可用')
  await expect(page.locator('footer .audioFormat')).toHaveText('WAV', { timeout: 1500 })
  await page.locator('.mainkey').click()
  await expect(page.locator('.seek .buffer').first()).toBeVisible()
})

test('千首曲库按可见窗口渲染，点播末曲和跨屏定位仍使用完整曲序', async ({ page }) => {
  const data = catalog(1000)
  await page.route(api, (r) => {
    const n = Number(new URL(r.request().url()).searchParams.get('page'))
    return r.fulfill({
      json: {
        ...data,
        page: n,
        items: data.items.slice((n - 1) * 100, n * 100),
      },
    })
  })
  await page.route('**/audios/*.wav', serveAudio)
  await open(page)
  const list = page.locator('.catalog')
  const drawer = page.getByRole('dialog')
  await expect(page.locator('.count')).toHaveText('1000 首')
  await expect(list.locator('.row').first()).toBeVisible()
  expect(await list.locator('.row').count()).toBeLessThan(40)
  await list.evaluate(el => el.scrollTo(0, el.scrollHeight))
  await list.getByRole('button', { name: '播放 歌999', exact: true }).click()
  await expect(page.locator('audio')).toHaveJSProperty('paused', false)
  await page.locator('.qkey').click()
  await expect(drawer.locator('.sideCount')).toHaveText('1000 首')
  await expect(drawer.locator('.act')).toBeInViewport()
  expect(await drawer.locator('.row').count()).toBeLessThan(40)
  await page.keyboard.press('Escape')
  await list.evaluate(el => el.scrollTo(0, 0))
  await expect(list.locator('.row').first()).toContainText('歌0')
  await page.getByRole('button', { name: '定位当前歌曲', exact: true }).click()
  await expect(list.locator('.act')).toBeInViewport()
  await expect(list.locator('.act strong')).toHaveText('歌999')
  await page.locator('.lead .jacket').click()
  await expect(page.locator('.count')).toHaveText('1 首')
  await page.getByRole('button', { name: '定位当前歌曲', exact: true }).click()
  await expect(page.locator('.count')).toHaveText('1000 首')
  await expect(list.locator('.act')).toBeInViewport({ timeout: 1800 })
  await page.locator('.find').click()
  await page.getByRole('searchbox').fill('歌5')
  await expect(drawer.locator('.sideCount')).toHaveText('111 首')
  await drawer.locator('.sideRows').evaluate(el => el.scrollTo(0, el.scrollHeight))
  await drawer.getByRole('button', { name: '播放 歌599', exact: true }).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /\/599\.wav$/)
  await page.locator('.qkey').click()
  await expect(drawer.locator('.sideCount')).toHaveText('111 首')
  await page.getByRole('button', { name: '下一首', exact: true }).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /\/5\.wav$/)
})

test('重访遇到新增歌曲或原地址已损坏，仅核验原队列，替代曲不自动出声', async ({ page }) => {
  const data = catalog(3)
  let damaged = false
  const requests: string[] = []
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/audios/*.wav', (r) => {
    const name = r.request().url().split('/').at(-1)!
    requests.push(name)
    return damaged && name === '0.wav'
      ? r.fulfill({ status: 404 })
      : serveAudio(r)
  })
  await open(page)
  await page.locator('.mainkey').click()
  await expect.poll(() => page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)
  await page.locator('.mainkey').click()
  damaged = true
  data.items.splice(1, 0, catalog(4).items[3]!)
  data.total = 4
  requests.length = 0
  await page.reload()
  await expect(page.locator('.count')).toHaveText('4 首')
  await expect(page.locator('footer strong')).toHaveText('歌1')
  await expect(page.locator('audio')).toHaveJSProperty('paused', true)
  await page.locator('.qkey').click()
  await expect(page.locator('.sideRows .row strong')).toHaveText(['歌0', '歌1', '歌2'])
  expect([
    ...new Set(requests),
  ]).toEqual(['0.wav', '1.wav'])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '最近播放' }).click()
  await expect(page.locator('.catalog .row strong')).toHaveText('歌0')
})

test('重访核验缺失歌曲期间主动点歌，迟到的详情不会改曲或进度', async ({ page }) => {
  const data = catalog(3)
  const gate = Promise.withResolvers<void>()
  const missing = data.items[0]!
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/public/v1/music/tracks/*', async (r) => {
    await gate.promise
    await r.fulfill({ json: missing })
  })
  await page.route('**/audios/*.wav', serveAudio)
  await open(page)
  await page.locator('.mainkey').click()
  const audio = page.locator('audio')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)
  await page.locator('.mainkey').click()
  data.items.shift()
  data.total = 2
  const pending = page.waitForRequest(r => r.url().endsWith(missing.id))
  await page.reload()
  await pending
  try {
    await expect.soft(page.locator('.mainkey')).toBeEnabled({ timeout: 550 })
    await expect.soft(page.locator('footer [aria-label="下一首"]')).toBeEnabled({ timeout: 550 })
    await page.getByRole('button', { name: '播放 歌2', exact: true }).click()
    await expect(audio).toHaveJSProperty('paused', false)
  }
  finally {
    gate.resolve()
  }
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0.3)
  await expect(audio).toHaveAttribute('src', /\/2\.wav$/)
  await expect(page.locator('footer strong')).toHaveText('歌2')
})

test('歌词慢读时显示等待，切到另一首再折返不会使用已撤销的结果', async ({ page }) => {
  const data = catalog(2)
  const delayed = Promise.withResolvers<void>()
  let attempts = 0
  data.items.forEach((t, i) => Object.assign(t, { lyricsUrl: `https://www.huberyyang.site/lrcs/${i}.lrc` }))
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/audios/*.wav', serveAudio)
  await page.route('**/lrcs/*.lrc', async (r) => {
    if (r.request().url().endsWith('1.lrc'))
      return r.fulfill({ body: '[00:00]另一首' })
    if (++attempts > 1)
      return r.fulfill({ body: '[00:00]最新' })
    await delayed.promise
    await r.fulfill({ body: '[00:00]旧词' })
  })
  await open(page)
  try {
    await expect(page.getByText('正在加载歌词')).toBeVisible()
    await page.locator('footer [aria-label="下一首"]').click()
    await expect(page.locator('.lyrics .lit')).toHaveText('另一首')
    await page.locator('footer [aria-label="上一首"]').click()
    await expect(page.locator('.lyrics .lit')).toHaveText('最新')
  }
  finally {
    delayed.resolve()
  }
  await expect.poll(() => page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0.2)
  await expect(page.locator('.lyrics .lit')).toHaveText('最新')
  expect(attempts).toBe(2)
})

test('静默替代曲不能覆盖原进度，恢复后主动拖动可以保存', async ({ page }) => {
  const data = catalog(2)
  let error = false
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/audios/*.wav', r => error && r.request().url().endsWith('0.wav')
    ? r.fulfill({ status: 404 })
    : serveAudio(r))
  await open(page)
  const audio = page.locator('audio')
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('hubery-music:v1:playback')!))
  await page.locator('.mainkey').click()
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)
  await page.locator('.mainkey').click()
  const slider = page.getByRole('slider', { name: '播放进度' })
  await slider.fill('42')
  await expect.poll(read).toMatchObject({ index: 0, position: 42 })
  error = true
  await page.reload()
  await expect(page.locator('footer strong')).toHaveText('歌1')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.readyState)).toBeGreaterThan(2)
  await page.locator('.mode').click()
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  expect(await read()).toMatchObject({ index: 0, position: 42 })
  error = false
  await page.reload()
  await expect(page.locator('footer strong')).toHaveText('歌0')
  await expect(audio).toHaveJSProperty('currentTime', 42)
  await slider.fill('23')
  await expect.poll(read).toMatchObject({ index: 0, position: 23 })
  await expect(audio).toHaveJSProperty('paused', true)
})

test('切歌前补写上一首进度，新歌未起播就离开仍可恢复', async ({ page }) => {
  const data = catalog(2)
  const gate = Promise.withResolvers<void>()
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/audios/*.wav', async (r) => {
    if (r.request().url().endsWith('1.wav'))
      await gate.promise
    await serveAudio(r)
  })
  await open(page)
  await page.locator('.mainkey').click()
  const audio = page.locator('audio')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0.9)
  try {
    await page.locator('footer [aria-label="下一首"]').click()
    await expect(audio).toHaveAttribute('src', /\/1\.wav$/)
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    const record = await page.evaluate(() => JSON.parse(localStorage.getItem('hubery-music:v1:playback')!))
    expect(record.index).toBe(0)
    expect(record.position).toBeGreaterThan(0.8)
  }
  finally {
    gate.resolve()
  }
})

test('四张专辑的远端封套只显示一次并跟随翻页方向', async ({ page }) => {
  await page.route(api, r => r.fulfill({
    json: catalog(4),
  }))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await page.locator('.blow').click()
  const plates = page.locator('.plate')
  await expect(plates).toHaveCount(4)
  const leftmost = () => plates.evaluateAll(list => list.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map(el => el.getAttribute('data-index')))
  await expect.poll(leftmost).toEqual(['3', '0', '1', '2'])
  await page.keyboard.press('ArrowLeft')
  await expect.poll(leftmost).toEqual(['1', '2', '3', '0'])
})

test('正常动效下反向翻页，远端封套换边时先淡出', async ({ page }) => {
  await page.route(api, r => r.fulfill({
    json: catalog(4),
  }))
  await open(page)
  await page.locator('.blow').click()
  await page.waitForTimeout(1150)
  const far = page.locator('.plate[data-index="2"]')
  const path = far.evaluate(async (el) => {
    const samples = []
    for (let i = 0; i < 28; i++) {
      const r = el.getBoundingClientRect()
      samples.push({
        x: r.left + r.width / 2,
        opacity: Number(getComputedStyle(el).opacity),
      })
      await new Promise(requestAnimationFrame)
    }
    return samples
  })
  await page.waitForTimeout(55)
  await page.keyboard.press('ArrowLeft')
  const frames = await path
  expect(frames[0]!.x).toBeGreaterThan(640)
  expect(frames.at(-1)!.x).toBeLessThan(640)
  const jump = frames.findIndex((f, i) => i && Math.abs(f.x - frames[i - 1]!.x) > 500)
  expect(jump).toBeGreaterThan(0)
  expect(Math.min(frames[jump - 1]!.opacity, frames[jump]!.opacity)).toBeLessThan(0.16)
})

test('桌面歌词开合过程中跨行，滚动不会被容器改尺寸取消', async ({ page }) => {
  const data = catalog(1)
  Object.assign(data.items[0]!, { lyricsUrl: 'https://www.huberyyang.site/lrcs/0.lrc' })
  await page.route(api, r => r.fulfill({ json: data }))
  await page.route('**/audios/*.wav', serveAudio)
  await page.route('**/lrcs/*.lrc', r => r.fulfill({ body: '[00:00]开始\n[00:00.65]滑动\n[00:05]结束' }))
  await open(page)
  // 轮询高亮文字可能跨过整个 600 ms 动画。就在换行时跟踪同一段滚动，直到完成或取消。
  const roll = await page.locator('.verseLines').evaluateHandle((lines) => {
    const result = { phase: 'waiting', inFlight: false, resized: false }
    const observer = new MutationObserver(() => {
      if (lines.querySelector('.lit')?.textContent !== '滑动')
        return
      observer.disconnect()
      result.inFlight = !!lines.closest('main.inFlight')
      const animation = lines.getAnimations().find(({ playState, effect }) =>
        playState === 'running' && effect instanceof KeyframeEffect
        && effect.getKeyframes().some(frame => 'translate' in frame),
      )
      if (!animation) {
        result.phase = 'missing'
        return
      }
      result.phase = 'running'
      let height: number | undefined
      const resize = new ResizeObserver(([entry]) => {
        const next = entry!.contentRect.height
        height ??= next
        result.resized ||= height !== next
      })
      resize.observe(lines.parentElement!)
      void animation.finished.then(
        () => { result.phase = 'finished' },
        () => { result.phase = 'cancelled' },
      ).finally(() => resize.disconnect())
    })
    observer.observe(lines, {
      attributes: true,
      attributeFilter: ['class'],
      subtree: true,
    })
    return result
  })
  await page.locator('.mainkey').click()
  await page.locator('.textKey').click()
  await expect(page.locator('.lyrics .lit')).toHaveText('滑动', { timeout: 1700 })
  await expect.poll(() => roll.jsonValue()).toEqual({ phase: 'finished', inFlight: true, resized: true })
  await roll.dispose()
})
