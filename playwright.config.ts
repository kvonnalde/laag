import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 2,
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false },
  projects: [{ name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }, { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } }],
})
