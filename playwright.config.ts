import { defineConfig, devices } from '@playwright/test'

export const E2E_TOKEN = 'e2e-token-used-only-by-these-tests'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3210', trace: 'on-first-retry' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'mobile', use: devices['Pixel 7'] },
  ],
  webServer: {
    command: 'npm run build && node src/server/index.ts',
    url: 'http://localhost:3210/healthz',
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://uptime:uptime@localhost:5435/uptime_test',
      ADMIN_TOKEN: E2E_TOKEN,
      PORT: '3210',
      SCHEDULER: 'off',
    },
  },
})
