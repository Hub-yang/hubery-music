import type { PreviewServer, ViteDevServer } from 'vite'
import process from 'node:process'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import { defineConfig } from 'vitest/config'
import { pwa } from './scripts/pwa.ts'
import { sampleServer } from './tests/fixtures/server.ts'

function restrictCatalog(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, res, next) => {
    const path = req.url?.split('?')[0] ?? ''
    if (path.startsWith('/internal/') || (path.startsWith('/public/') && (!/^\/public\/v1\/music\/tracks(?:\/[a-f0-9]{64})?$/.test(path) || req.method !== 'GET'))) {
      res.writeHead(404).end()
      return
    }
    next()
  })
}

export default defineConfig(({ mode }) => ({
  cacheDir: mode === 'fixture' || mode === 'catalog-e2e'
    ? `node_modules/.vite-${mode}`
    : undefined,
  server: {
    proxy: {
      '^/public/v1/music/tracks(?:/[a-f0-9]{64})?(?:[?].*)?$': {
        target: `http://127.0.0.1:${Number(process.env.MUSIC_SERVICE_PORT || 17836)}`,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (outgoing) => {
            for (const name of outgoing.getHeaderNames()) {
              if (name !== 'host' && name !== 'accept')
                outgoing.removeHeader(name)
            }
          })
        },
      },
    },
  },
  plugins: [
    pwa(),
    mode === 'fixture' && sampleServer,
    {
      name: 'catalog-readonly',
      configureServer: restrictCatalog,
      configurePreviewServer: restrictCatalog,
    },
    vue(),
    UnoCSS({ inspector: false }),
    AutoImport({
      imports: ['vue'],
      dts: 'src/auto-imports.d.ts',
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
  },
}))
