import process from 'node:process'
import { chromium } from '@playwright/test'

// 沿用原有启动参数。显式对照组仅开启 Chromium 沙箱，不改变页面和输入动作。
export async function launchInputBrowser(channel: string) {
  const sandbox = process.argv.includes('--sandbox')
  const headless = process.env.PW_HEADED !== '1'
  const browser = await chromium.launch({
    channel,
    headless,
    ...(sandbox && { chromiumSandbox: true }),
  })
  return { browser, headless, sandbox }
}
