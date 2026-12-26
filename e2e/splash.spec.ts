import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'no-preference' });

test('opening splash: plays on Today, words sharpen in at the lock, holds, then hands off to Today', async ({ page }) => {
  await page.goto('/');
  const splash = page.getByTestId('splash');
  await expect(splash).toBeVisible();
  await expect(page.getByTestId('splash-title')).toHaveText('Science, modeled for your life.Goals, built for your future.');
  await expect(page.getByTestId('splash-eyebrow')).toHaveText('WELCOME'); // first visit on this device
  await expect(splash).toHaveClass(/splash--lock/, { timeout: 2000 });
  await page.waitForTimeout(2500);
  await expect(splash).toHaveClass(/splash--lock/); // still holding at about 3.5 s (1.10.0-alpha.77: held to 4.2 s)
  await expect(splash).toHaveCount(0, { timeout: 4000 });
  await expect(page.getByTestId('today-switch')).toBeVisible();
  await page.getByTestId('tab-week').click(); // Today is usable straight after
  await expect(page).toHaveURL(/#\/today\/week$/);
});

test('a tap skips to the hand-off; a reload in the same session does not replay', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('splash').click();
  await expect(page.getByTestId('splash')).toHaveCount(0, { timeout: 1500 });
  await page.reload();
  await expect(page.getByTestId('today-switch')).toBeVisible();
  await expect(page.getByTestId('splash')).toHaveCount(0);
});

test('the words follow the morning: your name, and Data can replay it or turn it off', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-09T07:10:00'));
  await page.goto('/#/markers/profile');
  await page.getByTestId('name').fill('Vali');
  await page.getByTestId('save-personal').click();
  await page.goto('/#/today/data');
  await page.getByTestId('splash-replay').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('splash-eyebrow')).toHaveText('GOOD MORNING, VALI');
  await expect(page.getByTestId('splash-sub')).toHaveText('Check in to set today’s status: about 45 seconds.');
  await page.getByTestId('splash').click();
  await expect(page.getByTestId('splash')).toHaveCount(0, { timeout: 1500 });

  await page.goto('/#/today/data');
  await page.getByTestId('splash-switch').click();
  await expect(page.getByTestId('splash-switch')).toHaveAttribute('aria-checked', 'false');
  const fresh = await context.newPage(); // a new app session
  await fresh.goto('/');
  await expect(fresh.getByTestId('today-switch')).toBeVisible();
  await expect(fresh.getByTestId('splash')).toHaveCount(0);
});

test('not on a deep link, and not with reduced motion', async ({ page, context }) => {
  await page.goto('/#/markers');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Map');
  await expect(page.getByTestId('splash')).toHaveCount(0);
  const calm = await context.newPage();
  await calm.emulateMedia({ reducedMotion: 'reduce' });
  await calm.goto('/');
  await expect(calm.getByTestId('today-switch')).toBeVisible();
  await expect(calm.getByTestId('splash')).toHaveCount(0);
});
