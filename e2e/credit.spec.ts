import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The "Designed and built by" credit (Phase 17, boards 179–182; Nova, 25 December; 1.10.0-alpha.76): You › Setup,
 * Data's footnote and the opening animation; the logo 15 px tall; no link. Words as text, the logo an image named
 * Intelisoft, its letters in the ink colour of each theme.
 */
test.use({ reducedMotion: 'no-preference' });

async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).include('main').analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);
}

async function checkCredit(page: Page, id: string) {
  const c = page.getByTestId(id);
  await expect(c).toBeVisible();
  await expect(c).toHaveText('Designed and built by');
  await expect(c.getByRole('img', { name: 'Intelisoft' })).toBeVisible();
  await expect(c.locator('a')).toHaveCount(0);
  // 15 px of logo in an outline with 3 units of air above and below (85 units): 16.1 px
  const box = await c.locator('svg').boundingBox();
  expect(box!.height).toBeGreaterThan(15.9);
  expect(box!.height).toBeLessThan(16.3);
  // the logo's letters sit on the words' baseline, within a pixel
  const gap = await c.evaluate((el) => {
    const span = el.querySelector('span')!.getBoundingClientRect();
    const svg = el.querySelector('svg')!.getBoundingClientRect();
    const r = document.createRange(); r.selectNodeContents(el.querySelector('span')!);
    const f = parseFloat(getComputedStyle(el).fontSize);
    // Inter's baseline sits about 0.27 em above the bottom of a 15 px line at 12 px
    const baseline = span.bottom - (span.height - f) / 2 - f * 0.2;
    return Math.abs(svg.bottom - svg.height * (3 / 85) - baseline);
  });
  expect(gap).toBeLessThan(1.5);
}

test('You › Setup: the credit is the card’s last line, under the app version', async ({ page }) => {
  await page.goto('/#/you');
  const card = page.locator('section', { has: page.locator('#setup-h') });
  await expect(card.getByTestId('app-version')).toBeVisible();
  await checkCredit(page, 'credit-row');
  await expect(card.getByTestId('credit-row')).toHaveCount(1);
  expect(await card.locator(':scope > *').last().getAttribute('data-testid')).toBe('credit-row');
  expect(await serious(page)).toEqual([]);
});

test('Data: under the footnote with the version', async ({ page }) => {
  await page.goto('/#/today/data');
  await checkCredit(page, 'credit-foot');
  const after = await page.getByTestId('credit-foot').evaluate((el) => el.previousElementSibling?.textContent ?? '');
  expect(after).toContain('No account and no analytics');
  expect(await serious(page)).toEqual([]);
});

test('the opening animation: above Tap to skip, then gone with it', async ({ page }) => {
  await page.goto('/');
  const splash = page.getByTestId('splash');
  await expect(splash).toBeVisible();
  const c = splash.getByTestId('credit-splash');
  await expect(c).toBeVisible();
  await expect(c).toHaveText('Designed and built by');
  const [cb, sb] = [await c.boundingBox(), await splash.getByText('Tap to skip').boundingBox()];
  expect(cb!.y + cb!.height).toBeLessThan(sb!.y);
  await expect(splash).toHaveCount(0, { timeout: 8000 });
});

test('light and dark: the letters take the theme’s ink, the i stays green', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/#/you');
    const svg = page.getByTestId('credit-row').locator('svg');
    await expect(svg).toBeVisible();
    const [letters, i] = await svg.evaluate((el) => [
      getComputedStyle(el).color,
      getComputedStyle(el.querySelector('.credit__i')!).fill
    ]);
    expect(letters).toBe(scheme === 'light' ? 'rgb(16, 36, 55)' : 'rgb(255, 255, 255)');
    expect(i).toBe(scheme === 'light' ? 'rgb(10, 140, 78)' : 'rgb(16, 208, 112)');
  }
});
