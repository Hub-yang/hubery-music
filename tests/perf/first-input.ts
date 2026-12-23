import type { Browser, Page } from '@playwright/test'
import assert from 'node:assert/strict'
import process from 'node:process'
import { serveAudio } from '../fixtures/serveAudio.ts'
import { launchInputBrowser } from './inputBrowser.ts'
import { openProduction } from './production.ts'

interface LongFrame extends PerformanceEntry {
  renderStart: number
  styleAndLayoutStart: number
  scripts: { duration: number, forcedStyleAndLayoutDuration: number }[]
}

interface FrameReport {
  paint: number | null
  catalogRow: number | null
  press: { at: number, delay: number } | null
  approach: number
  move: number
  end: number
  input: number
  dispatched: number
  focus: number
  rows: number
  hidden: boolean
  ticks: number[]
  frames: { start: number, duration: number, render: number, layout: number, script: number, forced: number }[]
}

function install({ block, movement, native }: { block: number, movement: boolean, native: boolean }) {
  if (!PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'))
    throw new Error('当前环境不支持长动画帧取证')
  const frames: LongFrame[] = []
  const observer = new PerformanceObserver((entries) => {
    frames.push(...entries.getEntries() as LongFrame[])
  })
  observer.observe({ type: 'long-animation-frame', buffered: true })
  const info = {
    approach: -1,
    move: -1,
    input: -1,
    dispatched: -1,
    focus: -1,
    rows: -1,
    hidden: document.hidden,
    ticks: [] as number[],
  }
  let press: FrameReport['press'] = null
  let catalogRow: number | null = null
  if (!native) {
    // 只观察挂载，不读取几何属性。首次绘制与歌曲真正可见另用浏览器取证。
    const catalog = new MutationObserver(() => {
      if (document.querySelector('.library .row')) {
        catalogRow = performance.now()
        catalog.disconnect()
      }
    })
    catalog.observe(document, { childList: true, subtree: true })
  }
  let frame = 0
  function tick() {
    info.ticks.push(performance.now())
    frame = requestAnimationFrame(tick)
  }
  if (movement)
    frame = requestAnimationFrame(tick)
  function calibrate() {
    if (!block)
      return
    const start = performance.now()
    while (performance.now() - start < block) { /* 仅校准 */ }
  }
  document.addEventListener('visibilitychange', () => {
    info.hidden ||= document.hidden
  })
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'search')
      info.focus = performance.now()
  })
  const results = new MutationObserver(() => {
    if (info.input >= 0 && document.querySelector('.drawer .row')) {
      info.rows = performance.now()
      results.disconnect()
    }
  })
  document.addEventListener('pointermove', (event) => {
    // 跨过其他卡片时就可能出现长帧，不能从命中搜索按钮才开始计时。
    if (movement && info.approach < 0) {
      info.approach = event.timeStamp
      calibrate()
    }
    if (info.move < 0 && event.target instanceof Element && event.target.closest('.find'))
      info.move = event.timeStamp
  }, true)
  document.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('.find'))
      press = { at: event.timeStamp, delay: performance.now() - event.timeStamp }
  }, true)
  function trigger(event: MouseEvent | KeyboardEvent) {
    if (event instanceof KeyboardEvent
      ? event.key !== '/'
      : !(event.target instanceof Element && event.target.closest('.find'))) {
      return
    }
    info.input = event.timeStamp
    info.dispatched = performance.now()
    results.observe(document.body, { childList: true, subtree: true })
    if (!movement)
      calibrate()
  }
  document.addEventListener('click', trigger, true)
  document.addEventListener('keydown', trigger, true)
  // 区分启动、横跨输入时刻及反馈期间的整帧，不能把所有整帧时间算作处理器耗时。
  Object.assign(window, {
    readFrames(): FrameReport {
      if (movement)
        cancelAnimationFrame(frame)
      frames.push(...observer.takeRecords() as LongFrame[])
      observer.disconnect()
      return {
        ...info,
        press,
        catalogRow,
        end: performance.now(),
        paint: performance.getEntriesByName('first-contentful-paint', 'paint')[0]?.startTime ?? null,
        frames: frames.map(f => ({
          start: f.startTime,
          duration: f.duration,
          render: f.renderStart,
          layout: f.styleAndLayoutStart,
          script: Math.max(0, ...f.scripts.map(s => s.duration)),
          forced: f.scripts.reduce((n, s) => n + s.forcedStyleAndLayoutDuration, 0),
        })),
      }
    },
  })
}

type Action = 'control' | 'direct' | 'hover' | 'path' | 'keyboard' | 'reduced' | 'playing' | 'revisit'

async function preparePlayback(page: Page, revisit: boolean) {
  await page.route('**/audios/*.wav', serveAudio)
  await page.locator('.mainkey').click()
  await page.waitForFunction(() => document.querySelector('audio')!.currentTime > 0.3)
  if (revisit) {
    await page.locator('.mainkey').click()
    await page.reload()
    await page.waitForFunction(() => {
      const audio = document.querySelector('audio')
      return audio?.paused && audio.currentTime > 0
    })
  }
}

interface ButtonBox { x: number, y: number, width: number, height: number }

// 与实际搜索按钮共用坐标和输入探针，只保留原生聚焦与结果插入。
async function openNative(page: Page, box: ButtonBox) {
  await page.route('**/*', route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><meta charset="utf-8"><button class="find"
      style="position:absolute;cursor:pointer;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px">搜索</button>
      <div class="drawer" hidden><input type="search"></div>
      <script>
        document.querySelector('.find').onclick = () => {
          const panel = document.querySelector('.drawer')
          panel.hidden = false
          panel.querySelector('input').focus()
          const row = document.createElement('div')
          row.className = 'row'
          row.textContent = '歌曲'
          panel.append(row)
        }
      </script>`,
  }))
  await page.goto('http://127.0.0.1/')
}

async function sample(browser: Browser, count: number, action: Action, block = 0, reference?: ButtonBox) {
  const native = count === 0
  const page = await browser.newPage({
    viewport: { width: 1024, height: 684 },
    reducedMotion: action === 'reduced'
      ? 'reduce'
      : 'no-preference',
  })
  try {
    await page.addInitScript(install, { block, movement: action === 'path', native })
    if (native) {
      assert(reference, '原生对照缺失按钮位置')
      await openNative(page, reference)
    }
    else {
      await openProduction(page, count)
      if (action === 'playing' || action === 'revisit')
        await preparePlayback(page, action === 'revisit')
      assert.equal(await page.locator('.library .count').textContent(), `${count} 首`)
    }
    const button = page.locator('.find')
    const box = await button.boundingBox()
    assert(box)
    // 绝对定位的原生按钮会量化小数坐标。对照组统一用校准点发事件，保留各自实测边界。
    if (reference) {
      for (const key of ['x', 'y', 'width', 'height'] as const)
        assert(Math.abs(box[key] - reference[key]) <= 1 / 64, `对照按钮 ${key} 不一致`)
    }
    const x = (reference ?? box).x + 16
    const y = (reference ?? box).y + 14
    if (action === 'hover')
      await page.mouse.move(x, y)
    await page.waitForTimeout(160)
    if (action === 'path') {
      for (let step = 10; step > 0; step--) {
        await page.mouse.move(x - 24 * step, y + 10 * step)
        await page.waitForTimeout(15)
      }
      await page.mouse.move(x, y)
      await page.waitForTimeout(80)
    }
    if (action === 'keyboard')
      await page.keyboard.press('/')
    else
      await page.mouse.click(x, y)
    // 可见性轮询会不停读取布局。固定观察完整入场过程，停表后再检查最终界面。
    await page.waitForTimeout(700)
    const data = await page.evaluate(() => {
      const probe = window as Window & { readFrames?: () => FrameReport }
      if (!probe.readFrames)
        throw new Error('未安装长帧探针')
      return probe.readFrames()
    })
    assert(!data.hidden && data.input > 0 && data.dispatched >= data.input && data.focus >= data.dispatched && data.rows >= data.dispatched)
    if (!native)
      assert(data.catalogRow && data.catalogRow <= data.input, '未采到首击前的曲库挂载')
    if (action !== 'keyboard')
      assert(data.press && data.press.at > 0 && data.press.at <= data.input, '未采到点击前的按下事件')
    if (action === 'hover' || action === 'path')
      assert(data.move > 0 && data.move < data.input, '未采到独立的移入事件')
    if (action === 'path')
      assert(data.approach > 0 && data.approach < data.move, '未采到按钮外的移动')
    assert(await page.locator('.drawer input:focus').isVisible())
    assert(await page.locator('.drawer .row').first().isVisible())
    // 移入与点击分开记录，跨过点击的长帧只记一次。准备期还可能包含媒体起播。
    const start = Math.min(...[
      data.approach,
      data.move,
      data.press?.at ?? -1,
      data.input,
    ].filter(t => t > 0))
    const before = data.frames.filter(f => f.start + f.duration <= start)
    const pointer = data.frames.filter(f => f.start + f.duration > start && f.start + f.duration <= data.input)
    const interaction = data.frames.filter(f => f.start + f.duration > data.input)
    return {
      action,
      count,
      box,
      ...(reference && {
        point: { x, y },
      }),
      paint: data.paint,
      catalogRow: data.catalogRow,
      press: data.press,
      dispatch: data.dispatched - data.input,
      ...(action === 'path' && { approach: data.approach, ticks: data.ticks }),
      move: data.move,
      input: data.input,
      end: data.end,
      focus: data.focus - data.input,
      rows: data.rows - data.input,
      before,
      pointer,
      interaction,
    }
  }
  finally {
    await page.close()
  }
}

async function run() {
  const full = process.argv.includes('--full')
  const movement = process.argv.includes('--movement')
  const compare = process.argv.includes('--compare')
  assert(!compare || !(full || movement), '--compare 请单独执行，不能与 --movement、--full 混用')
  const { browser, headless, sandbox } = await launchInputBrowser(process.env.PW_CHANNEL || 'chrome')
  try {
    const calibration = await sample(browser, 37, 'control', 115)
    assert(calibration.interaction.some(f => f.script >= 110), '未检出已知阻塞')
    process.stdout.write(`${JSON.stringify({
      browser: browser.version(),
      headless,
      sandbox,
      calibration,
    })}\n`)
    if (compare) {
      const control = await sample(browser, 0, 'control', 115, calibration.box)
      assert(control.interaction.some(f => f.script >= 110), '原生页未检出已知阻塞')
      process.stdout.write(`${JSON.stringify({ nativeCalibration: control })}\n`)
      for (let round = 0; round < 20; round++) {
        const nativeFirst = round % 2 === 1
        for (const native of [nativeFirst, !nativeFirst]) {
          const data = await sample(browser, native ? 0 : 37, 'direct', 0, calibration.box)
          assert(data.move > 0 && data.move <= data.input, '未采到首击前的指针移动')
          process.stdout.write(`${JSON.stringify({ round, native, ...data })}\n`)
        }
      }
      return
    }
    if (movement || full) {
      const control = await sample(browser, 37, 'path', 115)
      assert(control.pointer.some(f => f.script >= 110), '移动阻塞未归入移入阶段')
      process.stdout.write(`${JSON.stringify({ movementCalibration: control })}\n`)
      for (let i = 0; i < 20; i++)
        process.stdout.write(`${JSON.stringify(await sample(browser, 37, 'path'))}\n`)
      if (!full)
        return
    }
    for (const count of [37, 100, 500, 1000]) {
      const actions: Action[] = ['direct']
      if (full || count === 37)
        actions.push('hover', 'keyboard')
      if (full)
        actions.push('reduced', 'playing', 'revisit')
      for (const action of actions) {
        const runs = action === 'direct'
          ? 20
          : 10
        for (let i = 0; i < runs; i++) {
          const result = await sample(browser, count, action)
          process.stdout.write(`${JSON.stringify(result)}\n`)
        }
      }
    }
  }
  finally {
    await browser.close()
  }
}

void run()
