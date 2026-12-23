import type { Browser } from '@playwright/test'
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from '@playwright/test'
import { serveAudio } from '../fixtures/serveAudio.ts'
import { openProduction } from './production.ts'

const steps = [
  ['theme', '.theme', 330],
  ['weather', '.weather', 690],
  ['favorite', '.library .row .love', 755],
  ['gallery', '.blow', 1140],
  ['return', '.gallery .exit', 1140],
  ['lyrics', '.thumb', 1140],
  ['collapse', '.thumb', 1140],
] as const

function install(control: boolean) {
  const long: PerformanceEntry[] = []
  const observer = new PerformanceObserver(entries => long.push(...entries.getEntries()))
  observer.observe({ type: 'long-animation-frame', buffered: true })
  const ticks: number[] = []
  const clicks: number[] = []
  const media: string[] = []
  let start = 0
  let hidden = document.hidden
  const tick = () => {
    ticks.push(performance.now())
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  document.addEventListener('visibilitychange', () => {
    hidden ||= document.hidden
  })
  document.addEventListener('pointermove', (e) => {
    start ||= e.timeStamp
  }, true)
  document.addEventListener('click', (e) => {
    clicks.push(e.timeStamp)
    if (control && clicks.length === 1) {
      const now = performance.now()
      while (performance.now() - now < 115) { /* 校验长帧观测 */ }
    }
  }, true)
  for (const event of [
    'loadstart',
    'pause',
    'error',
    'playing',
  ]) {
    document.addEventListener(event, (e) => {
      if (e.target instanceof HTMLAudioElement)
        media.push(event)
    }, true)
  }
  Object.assign(window, {
    reportStress() {
      long.push(...observer.takeRecords())
      observer.disconnect()
      return {
        start,
        clicks,
        hidden,
        media,
        ticks,
        frames: long.map(f => ({ start: f.startTime, duration: f.duration })),
      }
    },
  })
}

interface Report {
  start: number
  clicks: number[]
  hidden: boolean
  media: string[]
  ticks: number[]
  frames: { start: number, duration: number }[]
}

async function measure(browser: Browser, rate: number, control = false) {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 684 },
  })
  try {
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate', { rate })
    await page.addInitScript(install, control)
    await openProduction(page, 37)
    await page.route('**/audios/*.wav', serveAudio)
    await page.waitForTimeout(160)
    await page.locator('.mainkey').click()
    await page.waitForFunction(() => document.querySelector('audio')!.currentTime > 0.3)
    await page.waitForTimeout(250)
    if (!control) {
      for (const [, selector, wait] of steps) {
        await page.locator(selector).first().click()
        await page.waitForTimeout(wait)
      }
    }
    const data = await page.evaluate(() => {
      const report = (window as Window & { reportStress?: () => Report }).reportStress
      if (!report)
        throw new Error('未安装连续操作观测')
      return report()
    })
    const { start, clicks, ticks, media } = data
    assert(!data.hidden && start > 0 && start <= clicks[0]!)
    assert.equal(clicks.length, control
      ? 1
      : steps.length + 1)
    assert.deepEqual(media, ['loadstart', 'playing'])
    assert(await page.evaluate(() => {
      const el = document.querySelector('audio')!
      return !el.paused && !el.error && !document.querySelector('main.inFlight,.inGallery,.inLyrics')
    }))
    const gaps = ticks.slice(1).flatMap((t, i) => t >= start
      ? [t - ticks[i]!]
      : [])
    assert(gaps.length)
    // 跨输入的帧按结束时所在操作分组。区间相交只说明时序，不能推断耗时都来自该操作。
    const frames = data.frames.map(({ start: at, duration }) => {
      const end = at + duration
      const index = clicks.findLastIndex(time => time < end)
      const phase = end <= start
        ? 'startup'
        : index < 1
          ? 'play'
          : steps[index - 1]![0]
      return { at, duration, phase }
    })
    return {
      frames,
      p95: gaps.toSorted((a, b) => a - b)[Math.ceil(gaps.length * 0.95) - 1],
      max: Math.max(...gaps),
    }
  }
  finally {
    await page.close()
  }
}

async function run() {
  const rate = Number(process.argv[2] ?? 3)
  assert(Number.isFinite(rate) && rate >= 1)
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', chromiumSandbox: true })
  try {
    const calibration = await measure(browser, rate, true)
    assert(calibration.frames.some(f => f.phase === 'play' && f.duration >= 115))
    process.stdout.write(`${JSON.stringify({
      browser: browser.version(),
      rate,
      calibration,
    })}\n`)
    for (let i = 0; i < 10; i++)
      process.stdout.write(`${JSON.stringify(await measure(browser, rate))}\n`)
  }
  finally {
    await browser.close()
  }
}

void run()
