import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const byName = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const playing = (page: Page) => page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentSrc.split('/').pop())

test('搜索点播、切歌、队列定位与歌手二级返回独立于首页', async ({ page }) => {
  await page.goto('/')
  await byName(page, '搜索歌曲').click()
  const search = page.getByRole('searchbox')
  await expect(search).toBeFocused({ timeout: 2000 })
  await search.fill('不存在')
  await expect(page.getByText('没有匹配的歌曲')).toBeVisible()
  await search.fill('启示录')
  const list = page.getByRole('dialog')
  await expect(list.locator('.row')).toHaveCount(3)
  await list.locator('.entry').first().click()
  await expect.poll(() => playing(page)).toBe('6.wav')
  await search.fill('林俊杰')
  await byName(page, '下一首').click()
  await expect.poll(() => playing(page)).toBe('7.wav')
  await byName(page, '播放队列').click()
  await expect(list.locator('.row.act strong')).toHaveText('留白')
  await list.locator('.entry').last().click()
  await expect.poll(() => playing(page)).toBe('8.wav')
  await byName(page, '关闭').click()
  await byName(page, '按歌手浏览').click()
  await list.getByText('林俊杰', { exact: true }).click()
  await expect(list.locator('.row')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await expect(list.locator('h2')).toHaveText('歌手')
  await page.keyboard.press('Escape')
  await expect(byName(page, '按歌手浏览')).toBeFocused()
  await expect(page.locator('audio')).toHaveJSProperty('paused', false)
  await expect(page.locator('audio')).toHaveCount(1)
})

test('外部暂停再由媒体元素恢复，底栏同步并在播完后接下一首', async ({ page }) => {
  await page.goto('/')
  await byName(page, '播放 海岸线').click()
  const audio = page.locator('audio')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)
  await audio.evaluate((a: HTMLAudioElement) => a.pause())
  await expect(byName(page, '播放')).toBeVisible()
  await audio.evaluate((a: HTMLAudioElement) => a.play())
  await expect(byName(page, '暂停')).toBeVisible({ timeout: 2000 })
  await audio.evaluate((a: HTMLAudioElement) => {
    a.currentTime = a.duration - 0.5
  })
  await expect.poll(() => playing(page)).toBe('1.wav')
  await expect(audio).toHaveJSProperty('paused', false)
})

test('拖动只更新预览，提交一次跳转，取消和换曲丢弃旧预览', async ({ page }) => {
  await page.goto('/')
  await byName(page, '播放 海岸线').click()
  const audio = page.locator('audio')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)
  await audio.evaluate((a: HTMLAudioElement) => {
    a.dataset.seeks = '0'
    a.addEventListener('seeking', () => {
      a.dataset.seeks = String(Number(a.dataset.seeks) + 1)
    })
  })
  const seek = page.getByRole('slider', { name: '播放进度' })
  const rect = (await seek.boundingBox())!
  async function drag() {
    await page.mouse.move(rect.x + 3, rect.y + 6)
    await page.mouse.down()
    await page.mouse.move(rect.x + rect.width * 0.66, rect.y + 6, { steps: 12 })
  }
  await drag()
  await expect(page.locator('.meter time').first()).toHaveText(/^00:4[123]/)
  await expect(audio).toHaveAttribute('data-seeks', '0', { timeout: 500 })
  await page.mouse.up()
  await expect(audio).toHaveAttribute('data-seeks', '1')
  await drag()
  await seek.dispatchEvent('pointercancel')
  await page.mouse.up()
  await expect(audio).toHaveAttribute('data-seeks', '1')
  await drag()
  await page.locator('footer [aria-label="下一首"]').evaluate((b: HTMLButtonElement) => b.click())
  await page.mouse.up()
  await expect.poll(() => playing(page)).toBe('1.wav')
  expect(await audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeLessThan(2)
})

test('快捷键避让输入框和滑块，长按不重复切歌', async ({ page }) => {
  await page.goto('/')
  await expect(byName(page, '播放')).toBeEnabled()
  await page.keyboard.press('Space')
  await expect.poll(() => playing(page), { timeout: 2200 }).toBe('0.wav')
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+Space')
  await expect(page.locator('audio')).toHaveAttribute('src', /\/0\.wav$/, { timeout: 550 })
  await expect(page.locator('audio')).toHaveJSProperty('paused', false)
  await page.keyboard.down('ArrowRight')
  await page.keyboard.down('ArrowRight')
  await page.keyboard.up('ArrowRight')
  await expect.poll(() => playing(page)).toBe('1.wav')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('audio')).toHaveJSProperty('volume', 0.95)
  await page.keyboard.press('/')
  const input = page.getByRole('searchbox')
  await input.fill('测试')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Space')
  await expect(input).toHaveValue('测 试')
  await page.keyboard.press('Escape')
  await page.getByRole('slider', { name: '音量' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('audio')).toHaveJSProperty('volume', 0.94)
  expect(await playing(page)).toBe('1.wav')
  await expect(page.locator('audio')).toHaveJSProperty('paused', false)
})

test('首次搜索先取得输入焦点，开场时输入立即用于第一屏结果', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    document.addEventListener('focusin', (event) => {
      const input = event.target
      if (!(input instanceof HTMLInputElement) || input.type !== 'search')
        return
      input.dataset.atFocus = String(document.querySelectorAll('.drawer .row').length)
      input.value = '启示录'
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  })
  await byName(page, '搜索歌曲').click()
  const search = page.getByRole('searchbox')
  await expect(search).toBeFocused()
  expect(await search.getAttribute('data-at-focus')).toBe('0')
  await expect(page.locator('.drawer .row strong')).toHaveText(['无声电影', '留白', '行星'])
  await page.keyboard.press('Escape')
  await expect(byName(page, '搜索歌曲')).toBeFocused()
})

test('低动态搜索抽屉首次可见时已有歌曲，关闭后背景立即可用', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.library .row').first().waitFor()
  await page.evaluate(() => {
    document.addEventListener('focusin', ({ target }) => {
      if (!(target instanceof HTMLInputElement) || target.type !== 'search')
        return
      requestAnimationFrame(() => {
        target.dataset.hasRows = String(!!document.querySelector('.drawer .row'))
      })
    })
  })
  await byName(page, '搜索歌曲').click()
  await expect(page.getByRole('searchbox')).toHaveAttribute('data-has-rows', 'true', { timeout: 800 })
  await expect(page.locator('main')).toHaveJSProperty('inert', true)
  await page.keyboard.press('Escape')
  await expect(page.locator('main')).toHaveJSProperty('inert', false)
  await expect(byName(page, '搜索歌曲')).toBeFocused()
})

test('键盘打开搜索后立刻关闭再打开，离场输入框不吞快捷键', async ({ page }) => {
  await page.goto('/')
  await page.locator('.library .row').first().waitFor()
  await page.keyboard.press('/')
  await expect(page.getByRole('searchbox')).toBeFocused()
  await page.waitForTimeout(540)
  await page.keyboard.press('Escape')
  await page.keyboard.press('/')
  await expect(page.locator('.drawer input:focus')).toHaveValue('', { timeout: 900 })
  await expect(page.locator('.music main')).toHaveJSProperty('inert', true, { timeout: 900 })
})

test('搜索开合时装饰层保持隔离，天气、黑胶悬停和歌曲封面仍能交互', async ({ page }) => {
  await page.goto('/')
  const entry = page.locator('.library .entry').first()
  await entry.waitFor()
  const checkDecorations = async () => {
    const counts = await page.evaluate(() => {
      const entries = document.querySelectorAll('.library .entry')
      return {
        entries: entries.length,
        pictures: document.querySelectorAll('.library .entry .pic[inert]').length,
        hints: document.querySelectorAll('.library .entry .playhint[inert]').length,
        scenery: document.querySelectorAll('.weather .scenery[inert]').length,
        emblems: document.querySelectorAll('.weather .emblem[inert]').length,
      }
    })
    expect(counts.entries).toBeGreaterThan(0)
    expect(counts).toMatchObject({
      pictures: counts.entries,
      hints: counts.entries,
      scenery: 1,
      emblems: 1,
    })
  }
  await checkDecorations()
  await page.locator('.find').click()
  await expect(page.locator('.drawer input')).toBeFocused()
  await expect(page.locator('main')).toHaveJSProperty('inert', true)
  await checkDecorations()
  await entry.focus()
  await expect(page.locator('.drawer input')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.scrim')).toHaveCount(0)
  await checkDecorations()
  await page.locator('.weather').click()
  await expect(page.locator('.weather')).toHaveAttribute('data-sky', '1')
  await page.locator('.vinyl').hover()
  await expect(page.locator('.deck .orbital').first()).toHaveCSS('scale', '1.06')
  await entry.hover()
  await expect(entry.locator('.playhint')).toHaveCSS('opacity', '1')
  const icon = entry.locator('.playhint svg')
  await expect(icon).toHaveCount(1, { timeout: 1000 })
  await expect(icon).toHaveClass(/lucide-play\b/)
  await entry.click()
  await expect(page.locator('audio')).toHaveJSProperty('paused', false)
  await expect(icon).toHaveClass(/lucide-pause\b/)
  await expect(icon).toBeVisible()
  await expect(entry).toHaveAccessibleName(/^暂停 /)
  await entry.click()
  await expect(icon).toHaveClass(/lucide-play\b/)
  await expect(entry).toHaveAccessibleName(/^播放 /)
})
