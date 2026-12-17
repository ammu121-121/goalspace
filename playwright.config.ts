import fs from 'node:fs'
import { defineConfig } from '@playwright/test'

function resolveInstalledBrowserExecutable(): string | undefined {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ]
  return candidates.find((p) => fs.existsSync(p))
}

const executablePath = resolveInstalledBrowserExecutable()

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: {
    timeout: 7_000,
  },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4179',
    headless: true,
    serviceWorkers: 'allow',
    ...(executablePath
      ? { launchOptions: { executablePath } }
      : { channel: 'chrome' }),
    trace: 'retain-on-failure',
  },
  webServer: {
    command:
      'node -e "import(\'vite\').then(({ preview }) => preview({ root: process.cwd(), preview: { host: \'127.0.0.1\', port: 4179, strictPort: true } }))"',
    url: 'http://127.0.0.1:4179',
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
