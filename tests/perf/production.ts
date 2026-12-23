import type { Page } from '@playwright/test'

const id = (n: number) => n.toString(16).padStart(64, '0')
function tracks(length: number) {
  return Array.from({ length }, (_, i) => ({
    id: id(i + 1000),
    title: `歌曲${i}`,
    artist: `歌手${i % 3}`,
    album: `专辑${i % 3}`,
    albumId: id(i % 3 + 1),
    albumOrder: Math.floor(i / 3) + 1,
    trackNumber: null,
    discNumber: null,
    format: 'WAV',
    duration: null,
    url: `https://www.huberyyang.site/audios/${i}.wav`,
  }))
}

export async function openProduction(page: Page, count: number) {
  const items = tracks(count)
  await page.route('**/*', (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    if (pathname === '/public/v1/music/tracks') {
      const current = Number(searchParams.get('page'))
      return route.fulfill({
        json: {
          page: current,
          pageSize: 100,
          total: items.length,
          snapshot: 'local',
          items: items.slice((current - 1) * 100, current * 100),
        },
      })
    }
    if (pathname === '/')
      return route.fulfill({ path: 'dist/index.html' })
    if (/^\/assets\/[\w-]+\.(?:css|js|svg)$/.test(pathname))
      return route.fulfill({ path: `dist${pathname}` })
    return route.abort()
  })
  await page.goto('http://127.0.0.1/')
  await page.locator('.library .row').first().waitFor()
}
