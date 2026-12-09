import { defineConfig, devices } from '@playwright/test';

// Runs against the production build served by `vite preview` on localhost,
// which browsers treat as a secure context (service worker and offline work).
// PW_CHANNEL=chrome uses an installed Google Chrome instead of Playwright's Chromium.
const channel = process.env.PW_CHANNEL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'], ...(channel ? { channel } : {}) } },
    { name: 'webkit', use: { ...devices['iPhone 15'] } }
  ]
});
