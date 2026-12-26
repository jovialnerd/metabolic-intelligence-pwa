import { expect, test } from '@playwright/test';

// 1.10.0-alpha.18: a new install shows the built-in reference content (Library biology, the
// Insights network, the RFD protocols) without importing a dashboard. Nothing personal is built in.

test('a fresh install shows the built-in reference in Library, Train and the network', async ({ page }) => {
  await page.goto('/#/library/biology');
  await expect(page.getByTestId('bio-source')).toContainText('Reference text built into the app');
  await expect(page.getByTestId('cycles').locator('.method')).toHaveCount(6);
  await page.getByTestId('bio-timeline').click();
  // 1.10.0-alpha.19: the timeline starts at the young reference age, 25, then the dashboard's 7 bands.
  await expect(page.getByTestId('timeline').locator('.band')).toHaveCount(8);
  await expect(page.getByTestId('timeline-25')).toContainText('The young reference age');
  await page.getByTestId('bio-systems').click();
  // 1.10.0-alpha.19: the 20 systems are pages now (8 sourced); the dashboard's decline percentages are gone.
  await expect(page.getByTestId('bio-systems-list').locator('a.row')).toHaveCount(20);
  await expect(page.getByTestId('bio-systems-list')).not.toContainText('%');
  await expect(page.getByRole('link', { name: 'Import old dashboard' })).toHaveCount(0);

  await page.goto('/#/train/rfd');
  const rfd = page.getByTestId('rfd-protocols');
  await expect(rfd.locator('.method')).toHaveCount(5);
  await expect(rfd).toContainText('Velocity-Based Training');
  await expect(rfd).toContainText('Built into the app');
  await expect(rfd).not.toContainText('dashboard');

  await page.goto('/#/insights/network');
  await expect(page.getByTestId('network')).toHaveAttribute('aria-label', /with [1-9]\d* cascade links/);
});

test('the built-in reference is kept for offline use', async ({ page }) => {
  await page.goto('/');
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          await navigator.serviceWorker.ready;
          for (const name of await caches.keys()) {
            const keys = await (await caches.open(name)).keys();
            if (keys.some((r) => /reference-v1[^/]*\.js/.test(r.url))) return true;
          }
          return false;
        }),
      { timeout: 15_000 }
    )
    .toBe(true);
});

test('the stack audit still needs your own dashboard: nothing personal is built in; the Health Score does not', async ({ page }) => {
  await page.goto('/#/stack/audit');
  await expect(page.getByText('No protocol to audit yet')).toBeVisible();
  // 1.10.0-alpha.19: the Health Score is your measurements beside published values, so a fresh install has it too.
  await page.goto('/#/today/health');
  await expect(page.getByTestId('health-score')).toHaveText('0 of 8 measured');
  await expect(page.getByTestId('health-ages')).toContainText('Add your birth date');
});
