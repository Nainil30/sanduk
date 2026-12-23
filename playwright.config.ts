import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e', timeout: 150_000, expect: { timeout: 20_000 }, fullyParallel: true, workers: 3, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5180', channel: 'msedge', trace: 'retain-on-failure' },
  webServer: { command: 'node node_modules/vite/bin/vite.js preview', url: 'http://127.0.0.1:5180', reuseExistingServer: true },
})
