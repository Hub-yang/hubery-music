import { expect, test } from '@playwright/test'

test('画廊、抽屉、歌词逐层返回，共用一个封套与真实进度，浏览保持原播放', async ({ page }) => {
  await page.goto('/')
  const jacket = page.locator('.lead .jacket')
  await jacket.waitFor()
  await page.locator('.cue').click()
  const audio = page.locator('audio')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)
  const original = await jacket.elementHandle()
  await page.locator('.blow').click()
  await expect(page.getByRole('button', { name: '收起专辑画廊' })).toBeVisible({ timeout: 1800 })
  await expect(page.locator('.wave i')).toHaveCount(85)
  await expect(page.locator('.seek input')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('.blow')).toBeFocused()
  expect(await jacket.evaluate((el, initial) => el === initial, original)).toBe(true)
  await page.locator('.blow').click()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.gCaption strong')).toHaveText('重拾_快乐')
  await page.locator('.find').click()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Escape')
  await page.locator('.textKey').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.gallery .exit')).toBeFocused()
  await expect(page.locator('.gCaption strong')).toHaveText('重拾_快乐')
  await expect(audio).toHaveAttribute('src', /0.wav$/)
  await expect(audio).toHaveJSProperty('paused', false)
  await page.getByRole('button', { name: '播放专辑 重拾_快乐' }).click()
  await expect(audio).toHaveAttribute('src', /3.wav$/)
  await page.locator('footer [aria-label="下一首"]').click()
  await expect(audio).toHaveAttribute('src', /4.wav$/)
  await page.getByRole('button', { name: '播放专辑 重拾_快乐' }).click()
  await expect(audio).toHaveAttribute('src', /4.wav$/)
  await page.locator('.gallery .exit').click()
  await expect(page.locator('.filter')).toContainText('重拾_快乐')
})

test('歌词从当前黑胶起飞，中途收起保持节点、起点和播放时钟', async ({ page }) => {
  await page.goto('/')
  await page.locator('.mainkey').click()
  const disc = page.locator('.nowCard .deck')
  const handle = await disc.elementHandle()
  const start = (await disc.boundingBox())!
  await page.locator('.verseBtn').click()
  await page.waitForTimeout(350)
  const mid = (await disc.boundingBox())!
  expect(mid.x).toBeLessThan(start.x - 10)
  expect(mid.x).toBeGreaterThan(380)
  await page.keyboard.press('Escape')
  await expect.poll(async () => Math.abs((await disc.boundingBox())!.x - start.x)).toBeLessThan(1)
  expect(await disc.evaluate((el, before) => el === before, handle)).toBe(true)
  await expect(page.locator('audio')).toHaveJSProperty('paused', false)
})

test('画廊横拖可取消，点击封套只浏览，减少动态效果时直接落位', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.blow').click()
  const lead = page.locator('.lead .jacket')
  const b = (await lead.boundingBox())!
  const x = b.x + b.width / 2
  const y = b.y + b.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 150, y, { steps: 6 })
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.mouse.up()
  await expect(page.locator('.gCaption strong')).toHaveText('最伟大的作品')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 200, y, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('.gCaption strong')).toHaveText('重拾_快乐')
  await lead.click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.filter')).toContainText('重拾_快乐')
  await expect(page.locator('audio')).toHaveJSProperty('currentSrc', '')
})

test('八种外观按最后一次操作恢复，减少动态效果能直接开合', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  for (const sky of [2, 1, 0, 3]) {
    await expect(page.locator('.weather')).toHaveAttribute('data-sky', String(sky))
    await page.locator('.theme').click()
    await expect(page.locator('.music')).toHaveClass(/dark/)
    if (sky === 3)
      break
    await page.locator('.theme').click()
    await page.locator('.weather').click()
  }
  await page.reload()
  await expect(page.locator('.weather')).toHaveAttribute('data-sky', '3', { timeout: 1000 })
  await expect(page.locator('.music')).toHaveClass(/dark/)
  await page.locator('.blow').click()
  await expect(page.locator('main')).not.toHaveClass(/inFlight/)
  await expect(page.locator('.wave i')).toHaveCount(85)
})

test('雨转晴与连续收藏可以中断，装饰消失时保留最后选择', async ({ page }) => {
  await page.goto('/')
  await page.locator('.weather').click()
  await page.locator('.weather').click()
  await expect.poll(() => page.locator('.rainbow').evaluateAll(els => els.flatMap(el => el.getAnimations()).length), { timeout: 1100 }).toBe(1)
  await page.locator('.weather').click()
  await expect(page.locator('.weather')).toHaveAttribute('data-sky', '3')
  await expect.poll(() => page.locator('.rainbow').evaluateAll(els => els.flatMap(el => el.getAnimations()).length)).toBe(0)
  const heart = page.locator('.row .love').first()
  await heart.click()
  await expect(page.locator('.heartBurst')).toHaveCount(1, { timeout: 500 })
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.heartBurst')).toHaveCount(0)
})

test('手机手指横拖封套时，隐式指针捕获的交接不会取消翻页', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', '使用 Chrome 的真实触摸事件序列')
  await page.setViewportSize({ width: 375, height: 724 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.blow').click()
  const cdp = await page.context().newCDPSession(page)
  const rect = (await page.locator('.lead .jacket').boundingBox())!
  const y = rect.y + rect.height / 2
  for (const x of [180, 160, 140, 120, 100, 80, 60]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: x === 180
        ? 'touchStart'
        : 'touchMove',
      touchPoints: [
        { x, y },
      ],
    })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(page.locator('.gCaption strong')).toHaveText('重拾_快乐', { timeout: 1200 })
  await expect(page.locator('audio')).toHaveJSProperty('currentSrc', '')
})

test('从抽屉直接展开歌词后焦点留在收起键，返回画廊和首页后保留焦点', async ({ page }) => {
  await page.goto('/')
  await page.locator('.blow').click()
  await page.waitForTimeout(1110)
  await page.locator('.find').click()
  await page.locator('.textKey').click()
  await expect(page.locator('.collapseWords')).toBeFocused({ timeout: 800 })
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(180)
  await expect(page.locator('.blow')).toBeFocused({ timeout: 1200 })
})

test('桌面首页横拖恰好一圈后就地吸附，不会反向回滚整圈', async ({ page }) => {
  await page.goto('/')
  const lead = page.locator('.lead .jacket')
  await lead.waitFor()
  const left = (await page.locator('.plate[data-index="2"]').boundingBox())!
  const right = (await page.locator('.plate[data-index="1"]').boundingBox())!
  const gap = (right.x + right.width / 2 - left.x - left.width / 2) / 2
  const r = (await lead.boundingBox())!
  const x = r.x + r.width / 2
  const y = r.y + r.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + gap * 3, y, { steps: 14 })
  await page.mouse.up()
  await page.waitForTimeout(92)
  expect(Math.abs((await lead.boundingBox())!.x - r.x)).toBeLessThan(15)
  await expect(page.locator('.filter')).toContainText('最伟大的作品')
})

test('滚动条挤占播放器宽度后，歌词展开与容器断点一致', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 550 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.addStyleTag({ content: 'body{padding-right:16px}' })
  await page.locator('.textKey').click()
  await expect(page.locator('.focusLayout')).toHaveCSS('display', 'none')
  await expect.poll(async () => (await page.locator('.deck').boundingBox())?.width ?? 0, { timeout: 900 }).toBeGreaterThan(100)
  await page.setViewportSize({ width: 1024, height: 684 })
  await expect(page.locator('.focusLayout')).toHaveCSS('display', 'grid')
  await expect.poll(async () => (await page.locator('.deck').boundingBox())?.width ?? 0).toBeGreaterThan(200)
})

test('天气联动中开启减少动态效果立即撤销装饰，保留外观', async ({ page }) => {
  await page.goto('/')
  await page.locator('.weather').click()
  await page.locator('.weather').click()
  const animated = () => page.locator('.rainbow').evaluate(el => el.getAnimations().length)
  await expect.poll(animated).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(animated, { timeout: 500 }).toBe(0)
  await expect(page.locator('.weather')).toHaveAttribute('data-sky', '0')
})

test('明暗切换后顶部按钮分别使用定稿的背景和文字色', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const theme = page.locator('.theme')
  const find = page.locator('.find')
  await theme.waitFor()
  for (const dark of [false, true]) {
    if (dark)
      await theme.click()
    await theme.hover()
    const colors = await page.locator('.music').evaluate((root) => {
      const probe = document.createElement('div')
      root.append(probe)
      function color(name: string) {
        probe.style.color = `var(--${name})`
        return getComputedStyle(probe).color
      }
      const palette = {
        ink: color('ink'),
        muted: color('muted'),
        glass: color('glass'),
        panel: color('panel'),
      }
      probe.remove()
      return palette
    })
    await expect.soft(theme).toHaveCSS('color', colors.ink, { timeout: 500 })
    await expect.soft(theme).toHaveCSS('background-color', colors.panel, { timeout: 500 })
    await expect.soft(find).toHaveCSS('color', colors.muted, { timeout: 500 })
    await expect.soft(find).toHaveCSS('background-color', colors.glass, { timeout: 500 })
  }
})

test('天气与收藏的反馈可中断，点击过程中不触发同步动画列表查询', async ({ page }) => {
  await page.goto('/')
  const heart = page.locator('.library .row .love').first()
  await heart.waitFor()
  await page.evaluate(() => {
    const get = Element.prototype.getAnimations
    const queries: string[] = []
    Element.prototype.getAnimations = function (options) {
      if (this.closest('.weather,.heartBurst,.love'))
        queries.push(this.tagName)
      return get.call(this, options)
    }
    Object.assign(window, { queries })
  })
  await page.locator('.weather').click()
  await heart.click()
  await expect(page.locator('.heartBurst i')).toHaveCount(10)
  await heart.click()
  await expect(page.locator('.heartBurst i')).toHaveCount(7)
  await expect(page.locator('.heartBurst')).toHaveCount(0)
  expect(await page.evaluate(() => (window as Window & { queries?: string[] }).queries)).toEqual([])
})

test('悬停和进度只影响各自图层，翻开画廊后波形不继承逐帧进度', async ({ page }) => {
  await page.goto('/')
  const weather = page.locator('.weather')
  await weather.hover({
    position: { x: 20, y: 24 },
  })
  const variable = (selector: string, property: string) => page.locator(selector).first().evaluate(
    (node, key) => getComputedStyle(node).getPropertyValue(key).trim(),
    property,
  )
  const outside = await variable('.weather .stamp', '--weather-x')
  expect(await variable('.weather .emblem .sign', '--weather-y')).toBe('')
  expect(await variable('.weather .peaks path', '--weather-x')).toBe('')
  expect(Number(await variable('.weather .peaks', '--weather-x'))).toBeLessThan(0)
  expect(Number(await variable('.weather .emblem', '--weather-y'))).toBeLessThan(0)
  await page.locator('.mainkey').click()
  await page.locator('.blow').click()
  await expect(page.locator('.wave i')).toHaveCount(85)
  await expect.poll(async () => Number.parseFloat(await variable('.seek .line', '--pct'))).toBeGreaterThan(0)
  expect([outside, await variable('.wave i', '--pct')]).toEqual(['', ''])
})

test('窄屏在歌词起飞前立即收起，透明面板不得拦截首页操作', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 724 })
  await page.goto('/')
  await page.locator('.library .row').first().waitFor()
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++)
      await new Promise(requestAnimationFrame)
  })
  await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('.textKey')!.click()
    await Promise.resolve()
    document.querySelector<HTMLButtonElement>('.collapseWords')!.click()
  })
  await expect(page.locator('.nowCard')).toHaveCSS('visibility', 'hidden', { timeout: 1500 })
  await page.locator('.weather').click()
  await expect(page.locator('.weather')).toHaveAttribute('data-sky', '1')
})

test('窄屏画廊中展开歌词，黑胶从已收窄的底栏封面起飞', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 724 })
  await page.goto('/')
  await page.locator('.blow').click()
  await expect(page.locator('main.inFlight')).toHaveCount(1)
  await expect(page.locator('main.inFlight')).toHaveCount(0)
  const delta = await page.evaluate(async () => {
    const thumb = document.querySelector<HTMLButtonElement>('.thumb')!
    const start = thumb.getBoundingClientRect()
    thumb.click()
    await Promise.resolve()
    await new Promise(requestAnimationFrame)
    const disc = document.querySelector('.deck')!.getBoundingClientRect()
    return Math.abs(disc.x + disc.width / 2 - start.x - start.width / 2)
  })
  expect(delta).toBeLessThan(1.5)
})

test('画廊返回时透明卡片不能抢焦点，重新可见后允许键盘访问', async ({ page }) => {
  await page.goto('/')
  await page.locator('.blow').click()
  await expect(page.locator('main.inFlight')).toHaveCount(1)
  await expect(page.locator('main.inFlight')).toHaveCount(0)
  await page.keyboard.press('Escape')
  const state = await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return [
      '.weather',
      '.library button',
      '.shelf .turn',
    ].map((selector) => {
      const control = document.querySelector<HTMLElement>(selector)!
      const opacity = getComputedStyle(control.closest('.weather,.library,.shelf')!).opacity
      control.focus({ preventScroll: true })
      return {
        selector,
        opacity,
        restored: document.activeElement?.matches('.blow'),
      }
    })
  })
  for (const { selector, opacity, restored } of state) {
    expect(opacity, selector).toBe('0')
    expect(restored, selector).toBe(true)
  }
  await expect(page.locator('main.inFlight')).toHaveCount(0)
  for (const { selector } of state) {
    const button = page.locator(selector).first()
    await button.focus()
    await expect(button).toBeFocused()
  }
})
