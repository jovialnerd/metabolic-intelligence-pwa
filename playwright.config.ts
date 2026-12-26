import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Runs against the production build served by `vite preview` on localhost,
// which browsers treat as a secure context (service worker and offline work).
// PW_CHANNEL=chrome uses an installed Google Chrome instead of Playwright's Chromium.
const channel = process.env.PW_CHANNEL;
// Specs named *.staging.spec.ts test what only staging builds show (Skin before its Phase 3 passes). They run in the
// chromium-staging project against `npm run build:staging-e2e` (dist-staging), served on port 4174 under /staging/.
const staging = existsSync('dist-staging/index.html');
const STAGING_SPECS = /\.staging\.spec\.ts$/;
// 1.10.0-alpha.58 (test plan UX-02, NV-11): tablet and desktop widths, in Chromium. The wide-screen spec, plus My Focus,
// Calm mode and the card frame, run at iPad (820 px), iPad Pro (1024 px) and desktop (1280 px) as well as at phone size.
// Safari itself waits for WebKit (UX-03).
const WIDE_SPECS = /(wide|focus|build4|frame)\.spec\.ts$/;
const wide = (width: number, height: number, touch: boolean) => ({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: touch, hasTouch: touch, ...(channel ? { channel } : {}) });

// Today's top card follows the clock from 1.10.0-alpha.41 (Today So Far after the day's main workout or from 18:00),
// so the tests run on a morning: the browser and this process share a fixed-offset zone that puts the time at about
// 10:00 on the same date as UTC (UTC itself before 10:00 UTC). Tests of the evening set the clock themselves.
const behind = Math.max(0, Math.min(12, new Date().getUTCHours() - 10));
const zone = behind ? `Etc/GMT+${behind}` : 'UTC';
process.env.TZ = zone;

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
    // The opening splash skips itself under reduced motion, so the other tests start on Today at once.
    // e2e/splash.spec.ts turns motion back on to test it.
    reducedMotion: 'reduce',
    timezoneId: zone,
    // Onboarding shows only on a fresh install (1.10.0-alpha.21). Every other test starts as a phone that has
    // already been set up, so it opens on Today as before; e2e/onboarding.spec.ts clears this mark.
    storageState: {
      cookies: [],
      origins: [
        { origin: 'http://localhost:4173', localStorage: [{ name: 'mi-production-setup', value: 'done' }] },
        { origin: 'http://localhost:4174', localStorage: [{ name: 'mi-staging-setup', value: 'done' }] }
      ]
    }
  },
  webServer: [
    { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 30_000 },
    ...(staging ? [{ command: 'npm run preview:staging', url: 'http://localhost:4174/staging/', reuseExistingServer: !process.env.CI, timeout: 30_000 }] : [])
  ],
  projects: [
    { name: 'chromium', testIgnore: STAGING_SPECS, use: { ...devices['Pixel 7'], ...(channel ? { channel } : {}) } },
    { name: 'webkit', testIgnore: STAGING_SPECS, use: { ...devices['iPhone 15'] } },
    { name: 'chromium-ipad', testMatch: WIDE_SPECS, use: wide(820, 1180, true) },
    { name: 'chromium-ipad-pro', testMatch: WIDE_SPECS, use: wide(1024, 1366, true) },
    { name: 'chromium-desktop', testMatch: WIDE_SPECS, use: wide(1280, 800, false) },
    ...(staging ? [{ name: 'chromium-staging', testMatch: STAGING_SPECS, use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4174/staging/', ...(channel ? { channel } : {}) } }] : [])
  ]
});
