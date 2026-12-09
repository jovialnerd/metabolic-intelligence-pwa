import { expect, test } from '@playwright/test';

const TABS = ['Today', 'Train', 'Stack', 'Markers', 'Library'];

test('shows the five tabs and moves between them', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const name of TABS) {
    await nav.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  }
});

test('reports app version and loads the bundled data pack', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('app-version')).toContainText(/\d+\.\d+\.\d+/);
  await expect(page.getByTestId('pack-status')).toContainText(/v\d+ · \d+ ingredients/);
});

test('opens with no network once the service worker has cached it', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright drives service workers fully only in Chromium; WebKit is checked on a real iPhone.');
  await page.goto('/');
  // Wait for the service worker to install and take control of the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  await page.goto('/#/stack');
  await expect(page.getByRole('heading', { name: 'Stack', level: 1 })).toBeVisible();
  await page.goto('/#/today');
  await expect(page.getByTestId('pack-status')).toContainText(/v\d+ · \d+ ingredients/);
  await context.setOffline(false);
});
