import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
function media(page: Page) {
  return page.locator('audio').evaluate((el: HTMLAudioElement) => ({
    time: el.currentTime,
    paused: el.paused,
    src: el.currentSrc.split('/').pop(),
    duration: el.duration,
    loads: el.dataset.loads,
    pauses: el.dataset.pauses,
  }))
}
async function playing(page: Page, id: number) {
  await expect.poll(() => media(page)).toMatchObject({ paused: false, src: `${id}.wav` })
  await expect.poll(async () => (await media(page)).time).toBeGreaterThan(0.08)
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    for (const [event, prop] of [
      ['loadstart', 'loads'],
      ['pause', 'pauses'],
    ] as const) {
      document.addEventListener(event, (e) => {
        if (e.target instanceof HTMLAudioElement) {
          const data = e.target.dataset
          data[prop] = String(Number(data[prop] || 0) + 1)
        }
      }, true)
    }
  })
  await page.goto('/')
})

test('分段返回音频且开发页面只创建一个常驻实例', async ({ page, request }) => {
  const data = await request.get('/__audio/0.wav', {
    headers: { Range: 'bytes=48000-49000' },
  })
  expect(data.status()).toBe(206)
  expect(data.headers()['content-type']).toBe('audio/wav')
  expect((await data.body()).length).toBe(1001)
  await expect(page.locator('audio')).toHaveCount(1)
  await expect(button(page, '播放')).toBeVisible()
})

test('暂停校准、60 次标签切换、专辑浏览与重复点击均不干扰当前播放', async ({ page }) => {
  const start = button(page, '播放专辑 最伟大的作品')
  await start.click()
  await playing(page, 0)
  const initial = await media(page)
  await button(page, '下一首').click()
  await playing(page, 1)
  expect((await media(page)).loads).not.toEqual(initial.loads)
  await button(page, '暂停').click()
  const stopped = await media(page)
  await page.waitForTimeout(220)
  expect((await media(page)).time).toBeCloseTo(stopped.time, 2)
  await start.click()
  await playing(page, 1)
  const before = await media(page)
  for (let i = 0; i < 20; i++) {
    for (const name of ['我喜欢', '最近播放', '列表'])
      await button(page, name).click()
    await start.click()
  }
  await button(page, '下一张专辑').click()
  await button(page, '浏览专辑 重拾_快乐').click()
  await expect(page.locator('.row')).toHaveCount(3)
  await button(page, '上一张专辑').click()
  await start.click()
  await button(page, '下一张专辑').click()
  const after = await media(page)
  expect(after).toMatchObject({
    src: before.src,
    loads: before.loads,
    pauses: before.pauses,
    paused: false,
  })
  expect(after.time).toBeGreaterThan(before.time)
  await button(page, '下一首').click()
  await playing(page, 2)
  await button(page, '播放专辑 重拾_快乐').click()
  await playing(page, 3)
})
test('桌面点封面、双击歌曲、拖动、静音与顺序播完再起播', async ({ page }) => {
  await button(page, '播放 海岸线').click()
  await playing(page, 0)
  await page.getByText('云边', { exact: true }).first().dblclick()
  await playing(page, 1)
  const seek = page.getByRole('slider', { name: '播放进度' })
  const rect = (await seek.boundingBox())!
  await page.mouse.move(rect.x + 6, rect.y + 6)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.65, rect.y + 6, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await media(page)).time).toBeGreaterThan(39)
  await button(page, '静音').click()
  await expect(page.locator('audio')).toHaveJSProperty('muted', true)
  await button(page, '取消静音').click()
  await button(page, '播放专辑 最伟大的作品').click()
  await playing(page, 0)
  await button(page, '上一首').click()
  await playing(page, 2)
  await page.locator('audio').evaluate((el: HTMLAudioElement) => {
    el.currentTime = el.duration - 0.12
  })
  await expect(button(page, '播放')).toBeVisible()
  await button(page, '播放专辑 最伟大的作品').click()
  await playing(page, 0)
})

test('连续 404 和损坏文件自动前进到第五首，提示不叠加', async ({ page }) => {
  const failed: string[] = []
  await page.route(/\/__audio\/[0-3]\.wav$/, async (r) => {
    const id = r.request().url().split('/').pop()!
    failed.push(id)
    if (id === '1.wav')
      await r.fulfill({ body: 'not wave', contentType: 'audio/wav' })
    else await r.fulfill({ status: 404, body: '' })
  })
  await button(page, '播放 海岸线').click()
  await playing(page, 4)
  expect(failed).toEqual(['0.wav', '1.wav', '2.wav', '3.wav'])
  await expect(page.getByRole('status')).toContainText('切换下一首')
})
test('整张专辑失效时停止，不跨出专辑', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/__audio/**', async (r) => {
    requests.push(r.request().url().split('/').pop()!)
    await r.fulfill({ status: 404, body: '' })
  })
  await button(page, '播放专辑 最伟大的作品').click()
  await expect(page.getByRole('status')).toContainText('当前队列暂无可播放')
  await page.waitForTimeout(300)
  expect(requests).toEqual(['0.wav', '1.wav', '2.wav'])
})
test('移动窄屏轻触歌曲行，切换标签后继续播放', async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  })
  await page.goto('/')
  await page.locator('.row').first().tap()
  await playing(page, 0)
  await button(page, '我喜欢').tap()
  await playing(page, 0)
  await button(page, '暂停').tap()
  expect((await media(page)).paused).toBe(true)
  await page.close()
})

test('不同视口下专辑名保持一行，控件和页面没有横向溢出', async ({ page }) => {
  for (const width of [
    736,
    700,
    320,
    375,
    844,
    864,
    1024,
    1280,
    1440,
  ]) {
    await page.setViewportSize({
      width,
      height: width < 700
        ? 724
        : 684,
    })
    const title = page.locator('.caption strong')
    await expect(title).toBeVisible()
    const metrics = await title.evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return { lines: range.getClientRects().length, overflow: document.documentElement.scrollWidth - window.innerWidth, cut: el.scrollWidth > el.clientWidth }
    })
    expect(metrics, String(width)).toEqual({ lines: 1, overflow: 0, cut: false })
  }
})

test('正常播完自动跨过四个失效音源，收听第六首', async ({ page }) => {
  const attempts: string[] = []
  await page.route(/\/__audio\/[1-4]\.wav$/, async (route) => {
    attempts.push(route.request().url().split('/').pop()!)
    await route.fulfill({ status: 404 })
  })
  await button(page, '播放 海岸线').click()
  await playing(page, 0)
  await page.locator('audio').evaluate((audio: HTMLAudioElement) => {
    audio.currentTime = audio.duration - 0.12
  })
  await playing(page, 5)
  expect(attempts).toEqual(['1.wav', '2.wav', '3.wav', '4.wav'])
})

test('四次换天气和明暗切换过程中定位歌曲，无暂停、重载或额外实例', async ({ page }) => {
  await button(page, '播放 雨中的东京').click()
  await playing(page, 9)
  const before = await media(page)
  await button(page, '我喜欢').click()
  await button(page, '定位当前歌曲').click()
  await expect(page.locator('.act')).toBeInViewport()
  for (let i = 0; i < 4; i++) {
    await button(page, '切换到暗色').click()
    await page.getByRole('button', { name: /^切换天气/ }).click()
    await button(page, '切换到亮色').click()
  }
  await expect(page.locator('audio')).toHaveCount(1)
  const after = await media(page)
  expect(after).toMatchObject({
    paused: false,
    loads: before.loads,
    pauses: before.pauses,
    src: '9.wav',
  })
  expect(after.time).toBeGreaterThan(before.time)
})

test('音频确实输出非静音采样，音量键盘操作能改变媒体值', async ({ page }) => {
  await button(page, '播放').click()
  await playing(page, 0)
  const peak = await page.locator('audio').evaluate(async (audio: HTMLAudioElement) => {
    const context = new AudioContext()
    const stream = (audio as HTMLAudioElement & { captureStream: () => MediaStream }).captureStream()
    const source = context.createMediaStreamSource(stream)
    const analyzer = context.createAnalyser()
    source.connect(analyzer)
    await context.resume()
    const samples = new Float32Array(analyzer.fftSize)
    let maximum = 0
    for (let i = 0; i < 20 && maximum < 0.001; i++) {
      await new Promise(resolve => setTimeout(resolve, 30))
      analyzer.getFloatTimeDomainData(samples)
      maximum = Math.max(...samples.map(Math.abs))
    }
    stream.getTracks().forEach(t => t.stop())
    await context.close()
    return maximum
  })
  expect(peak).toBeGreaterThan(0.001)
  const volume = page.getByRole('slider', { name: '音量' })
  await volume.press('End')
  await volume.press('ArrowLeft')
  await expect(page.locator('audio')).toHaveJSProperty('volume', 0.99)
})

test('音源加载期间显示可暂停的图标，唱片等待实际播放', async ({ page }) => {
  const pending = Promise.withResolvers<void>()
  await page.route('**/__audio/0.wav', async (route) => {
    await pending.promise
    await route.continue()
  })
  const glyph = () => page.locator('.mainkey i').evaluate(el => getComputedStyle(el, '::before').clipPath)
  const idle = await glyph()
  await page.locator('audio').evaluate((audio) => {
    audio.addEventListener('waiting', () => {
      audio.dataset.waiting = 'yes'
    }, { once: true })
  })
  await button(page, '播放').click()
  try {
    await expect(page.locator('audio')).toHaveAttribute('data-waiting', 'yes')
    await expect(button(page, '暂停')).toBeVisible()
    const current = page.locator('.library .act .entry')
    await expect(current).toHaveAccessibleName(/^暂停 /)
    await expect(current.locator('.playhint svg')).toHaveClass(/lucide-pause\b/)
    await expect.poll(glyph, { timeout: 1200 }).not.toBe(idle)
    await expect(page.locator('.spin')).toHaveCSS('animation-play-state', 'paused')
  }
  finally { pending.resolve() }
  await playing(page, 0)
  await expect(page.locator('.spin')).toHaveCSS('animation-play-state', 'running')
})

test('收藏、模式与真实进度跨刷新恢复为暂停，浏览新列表不会换队', async ({ page }) => {
  await button(page, '播放 云边').click()
  await playing(page, 1)
  await page.locator('.footFav').click()
  await page.locator('.mode').click()
  await page.locator('audio').evaluate((a: HTMLAudioElement) => {
    a.currentTime = 24
  })
  await button(page, '静音').click()
  await button(page, '暂停').click()
  await page.reload()
  await expect(page.locator('.mode')).toHaveAttribute('aria-label', '随机播放', { timeout: 2000 })
  await expect.poll(() => media(page)).toMatchObject({ src: '1.wav', paused: true })
  await expect(page.locator('audio')).toHaveJSProperty('muted', true)
  await expect(page.locator('.footFav')).toHaveAttribute('aria-pressed', 'true')
  expect((await media(page)).time).toBeGreaterThanOrEqual(24)
})
