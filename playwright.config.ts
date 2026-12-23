import process from 'node:process'
import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:46122'
export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL: url,
    channel: process.env.PW_CHANNEL || (process.platform === 'darwin'
      ? 'chrome'
      : undefined),
    viewport: { width: 1280, height: 768 },
    trace: 'retain-on-failure',
  },
  webServer: [
    { command: 'pnpm dev --mode fixture --host 127.0.0.1 --port 46122 --strictPort', url },
    { command: 'pnpm dev --mode catalog-e2e --host 127.0.0.1 --port 46123 --strictPort', url: 'http://127.0.0.1:46123' },
  ],
})
