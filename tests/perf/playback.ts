import type { Browser, Page } from '@playwright/test'
import type { MediaSample } from './continuity.ts'
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from '@playwright/test'
import { fixtureTracks } from '../fixtures/catalog.ts'
import { serveAudio } from '../fixtures/serveAudio.ts'
import { verifyPlayback } from './continuity.ts'
import { openProduction } from './production.ts'

const count = 37

interface Probe {
  externalPause?: () => void
  playbackLog?: () => MediaSample[]
}

function install() {
  const calls: MediaSample[] = []
  function log(event: string) {
    const el = document.querySelector('audio')
    if (el) {
      calls.push({
        event,
        ms: performance.now(),
        track: el.currentSrc.split('/').at(-1) ?? '',
        time: el.currentTime,
        paused: el.paused,
        ended: el.ended,
        ready: el.readyState,
        error: el.error?.code ?? 0,
        hidden: document.hidden,
        session: navigator.mediaSession?.playbackState ?? '',
      })
    }
  }
  // 捕获阶段先于播放器的 pause 监听器，区分触发暂停的调用与响应事件的调用。
  const original = HTMLMediaElement.prototype.pause
  HTMLMediaElement.prototype.pause = function () {
    log('call')
    original.call(this)
  }
  for (const type of [
    'loadstart',
    'pause',
    'playing',
    'ended',
    'stalled',
    'error',
    'waiting',
    'abort',
    'emptied',
  ]) {
    document.addEventListener(type, (e) => {
      if (e.target instanceof HTMLAudioElement)
        log(e.type)
    }, true)
  }
  navigator.mediaDevices?.addEventListener('devicechange', () => log('devicechange'))
  document.addEventListener('visibilitychange', () => log('visibilitychange'))
  Object.assign(window, {
    externalPause: () => original.call(document.querySelector('audio')!),
    playbackLog: () => {
      log('sample')
      return calls.splice(0)
    },
  })
}

async function open(browser: Browser) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 768 },
  })
  await page.addInitScript(install)
  await openProduction(page, count)
  await page.route('**/audios/*.wav', serveAudio)
  await start(page)
  return page
}

async function start(page: Page) {
  await page.locator('.mainkey').click()
  await page.waitForFunction(() => {
    const audio = document.querySelector('audio')!
    return !audio.paused && audio.currentTime > 0.25
  })
}

function read(page: Page) {
  return page.evaluate(() => {
    const readLog = (window as Window & Probe).playbackLog
    if (!readLog)
      throw new Error('未安装播放观测')
    return readLog()
  })
}

async function calibrate(browser: Browser) {
  const page = await open(browser)
  try {
    await read(page)
    await page.locator('.mainkey').click()
    await page.waitForFunction(() => document.querySelector('audio')!.paused)
    await page.waitForTimeout(120)
    const app = await read(page)
    const call = app.findIndex(e => e.event === 'call' && !e.paused)
    assert(call >= 0 && app.findIndex(e => e.event === 'pause') > call)
    await start(page)
    await read(page)
    await page.evaluate(() => (window as Window & Probe).externalPause!())
    await page.locator('.mainkey[aria-label="播放"]').waitFor()
    await page.waitForTimeout(120)
    const external = await read(page)
    assert(external.some(e => e.event === 'pause' && !e.ended))
    assert(!external.some(e => e.event === 'call'), '收到外部暂停后重复调用了 pause')
    process.stdout.write(`${JSON.stringify({ app, external })}\n`)
  }
  finally {
    await page.close()
  }
}

async function run() {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
  try {
    await calibrate(browser)
    const page = await open(browser)
    const since = performance.now()
    const minutes = Number(process.argv[2] ?? 10)
    assert(Number.isInteger(minutes) && minutes > 0)
    const until = (ms: number) => page.waitForTimeout(Math.max(0, since + ms - performance.now()))
    const timeline: MediaSample[] = []
    for (let minute = 1; minute <= minutes; minute++) {
      if (minute > 5 && minute <= 10) {
        for (const tab of ['我喜欢', '最近播放', '列表'])
          await page.getByRole('button', { name: tab, exact: true }).click()
        await page.locator('.find').click()
        await page.locator('.drawer input').fill('歌曲')
        await page.keyboard.press('Escape')
        await page.locator('.library .locate').click()
      }
      await until(60000 * minute)
      const events = await read(page)
      // 采样恰好跨曲时保留全部事件，等下一首真正开始，再检查末段。
      if (events.at(-1)?.paused || !events.at(-1)?.time) {
        await page.waitForTimeout(1000)
        const boundary = events.at(-1)!
        boundary.event = 'boundary'
        events.push(...await read(page))
      }
      const nodes = await page.locator('audio').count()
      process.stdout.write(`${JSON.stringify({
        elapsed: performance.now() - since,
        minute,
        nodes,
        events,
      })}\n`)
      assert.equal(nodes, 1)
      timeline.push(...events)
      const duration = fixtureTracks[0]!.duration!
      const { last } = verifyPlayback(timeline, count, duration)
      assert(last >= minute * 60 * duration / (duration + 1), '累计进度落后于合成曲库的自然续播时间')
    }
  }
  finally {
    await browser.close()
  }
}

void run()
