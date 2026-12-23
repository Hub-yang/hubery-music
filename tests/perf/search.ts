import type { Browser, Page } from '@playwright/test'
import assert from 'node:assert/strict'
import process from 'node:process'
import { launchInputBrowser } from './inputBrowser.ts'
import { openProduction } from './production.ts'

// 用实际构建和独立上下文，避免测试服务器、网络及历史状态影响首次输入。
async function open(page: Page, count: number) {
  await openProduction(page, count)
  await page.waitForTimeout(440)
}

interface Frame { time: number, data: string }

// 帧到齐后再解码。取列表中部静止区域，排除按钮悬停、图标和光标变化。
async function measure(list: Frame[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 315
  canvas.height = 200
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const click = performance.getEntriesByName('search-trigger')[0]!.startTime
  let baseline: number | undefined
  for (const frame of list) {
    const image = new Image()
    image.src = `data:image/jpeg;base64,${frame.data}`
    await image.decode()
    ctx.drawImage(image, -270, -175)
    const pixels = ctx.getImageData(0, 0, 315, 200).data
    let sum = 0
    for (let j = 0; j < pixels.length; j += 4)
      sum += pixels[j]! + pixels[j + 1]! + pixels[j + 2]!
    const elapsed = frame.time - performance.timeOrigin - click
    if (elapsed < 0)
      baseline = sum
    else if (baseline !== undefined && baseline - sum >= 315 * 200 * 3)
      return Math.round(elapsed * 10) / 10
  }
  throw new Error('未捕获有效的触发前画面或遮罩变化')
}

async function sample(browser: Browser, count: number, block: number) {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 684 },
  })
  try {
    await open(page, count)
    const session = await page.context().newCDPSession(page)
    const frames: Frame[] = []
    session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      void session.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
      frames.push({ data, time: metadata.timestamp! * 1000 })
    })
    const button = page.locator('.find')
    const bounds = (await button.boundingBox())!
    await button.evaluate((node, duration) => {
      node.addEventListener('click', (event) => {
        performance.mark('search-trigger', { startTime: event.timeStamp })
        const start = performance.now()
        // 已知阻塞仅用于校准，确保测量能检出超时。
        while (performance.now() - start < duration) { /* 仅校准样本 */ }
      }, { once: true, capture: true })
    }, block)
    await session.send('Page.startScreencast', { format: 'jpeg', quality: 91, everyNthFrame: 1 })
    await page.waitForTimeout(170)
    await page.mouse.click(bounds.x + 16, bounds.y + 14)
    await page.waitForTimeout(410)
    await session.send('Page.stopScreencast')
    await page.locator('.drawer input:focus').waitFor()
    return await page.evaluate(measure, frames)
  }
  finally {
    await page.close()
  }
}

async function run() {
  const { browser, headless, sandbox } = await launchInputBrowser(process.env.PW_CHANNEL ?? 'chrome')
  try {
    const control = await sample(browser, 37, 115)
    assert(control >= 115, '阻塞校准未通过')
    const full = process.argv.includes('--full')
    const sizes = full
      ? [37, 100, 500, 1000]
      : [37]
    const runs = 20
    const failed = []
    for (const count of sizes) {
      const samples = []
      for (let i = 0; i < runs; i++)
        samples.push(await sample(browser, count, 0))
      const p95 = samples.toSorted((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1]!
      process.stdout.write(`${JSON.stringify({
        version: browser.version(),
        headless,
        sandbox,
        control,
        count,
        samples,
        p95,
      })}\n`)
      if (p95 > 100)
        failed.push(count)
    }
    assert(!failed.length, `首次搜索可见反馈超出 100ms 目标，曲库规模 ${failed.join('、')}`)
  }
  finally {
    await browser.close()
  }
}

void run()
