import type { Plugin } from 'vite'
import { fixtureTracks } from './catalog.ts'
import { makeWav } from './wav.ts'

export const sampleServer: Plugin = {
  name: 'local-wav',
  apply: 'serve',
  configureServer(server) {
    const cache = new Map<string, Uint8Array>()
    server.middlewares.use((req, res, next) => {
      const i = fixtureTracks.findIndex(t => t.url === req.url)
      if (i < 0)
        return next()
      const key = fixtureTracks[i]!.id
      const data = cache.get(key) ?? makeWav(i)
      cache.set(key, data)
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      const start = Number(range?.[1] ?? 0)
      const end = Math.min(Number(range?.[2] || data.length - 1), data.length - 1)
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${data.length}` }).end()
        return
      }
      if (range)
        res.setHeader('Content-Range', `bytes ${start}-${end}/${data.length}`)
      res.writeHead(range ? 206 : 200, { 'Content-Type': 'audio/wav', 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' })
      res.end(req.method === 'HEAD'
        ? undefined
        : data.subarray(start, end + 1))
    })
  },
}
