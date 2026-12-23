import type { Route } from '@playwright/test'
import { Buffer } from 'node:buffer'
import { makeWav } from './wav.ts'

const wav = Buffer.from(makeWav(0))
export async function serveAudio(r: Route) {
  const range = r.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/)
  const start = Number(range?.[1] || 0)
  const end = Math.min(Number(range?.[2] || wav.length - 1), wav.length - 1)
  await r.fulfill({
    status: range ? 206 : 200,
    headers: {
      'Accept-Ranges': 'bytes',
      ...(range && { 'Content-Range': `bytes ${start}-${end}/${wav.length}` }),
    },
    contentType: 'audio/wav',
    body: wav.subarray(start, end + 1),
  })
}
