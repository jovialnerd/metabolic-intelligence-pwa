import { expect, test, type Page } from '@playwright/test';

/**
 * 1.10.0-alpha.58 (test plan UX-02, NV-11): the screens at tablet and desktop widths. This spec runs only in the
 * chromium-ipad (820 px), chromium-ipad-pro (1024 px) and chromium-desktop (1280 px) projects; at phone size the
 * other specs cover the same screens.
 */
const ROUTES = ['/#/today', '/#/today/week', '/#/today/month', '/#/today/focus', '/#/plan', '/#/markers/caps', '/#/markers/cats/all', '/#/markers/bioage', '/#/markers/lab', '/#/train/rfd', '/#/library', '/#/you', '/#/inbox'];

type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) => a.x >= b.x + b.width - 0.5 || a.x + a.width <= b.x + 0.5 || a.y >= b.y + b.height - 0.5 || a.y + a.height <= b.y + 0.5;

async function open(page: Page, route: string) {
  await page.goto(route);
  await expect(page.locator('main').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test('every main screen fits the width; the tabs and Add keep clear of each other and of the content', async ({ page }) => {
  for (const route of ROUTES) {
    await open(page, route);
    const size = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: innerWidth }));
    expect(size.page, `${route} is wider than the screen`).toBeLessThanOrEqual(size.screen);
    const bar = (await page.locator('nav.tabs .tabs5__bar').boundingBox())!;
    const add = (await page.getByTestId('nav-add').boundingBox())!;
    expect(apart(bar, add), `${route}: Add overlaps the tab bar`).toBe(true);
    for (const id of ['today', 'plan', 'map', 'library']) {
      const t = (await page.getByTestId(`nav-${id}`).boundingBox())!;
      expect(t.x >= bar.x - 0.5 && t.x + t.width <= bar.x + bar.width + 0.5, `${route}: the ${id} tab leaves the bar`).toBe(true);
    }
    const rail = bar.height > bar.width; // from 1024 px the tabs stand as a side rail (navigation build 4)
    if (rail) {
      // with the rail, nothing on the screen starts under it
      const left = await page.evaluate(() => Math.min(...[...document.querySelectorAll('main .card, main h1, main h2')].filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.getBoundingClientRect().left)));
      expect(left, `${route}: content sits under the rail`).toBeGreaterThanOrEqual(Math.max(bar.x + bar.width, add.x + add.width) - 0.5);
    } else {
      // scrolled to the end, the last thing on the screen sits above the bar, not under it
      // the app scrolls to the top on a change of screen, which can land after a single scroll (Month needs one since
      // Home's tiles made it taller than a phone, 1.10.0-alpha.70): scroll and measure in one step, until it holds
      const bar2 = (await page.locator('nav.tabs .tabs5__bar').boundingBox())!;
      const add2 = (await page.getByTestId('nav-add').boundingBox())!;
      const limit = Math.min(bar2.y, add2.y) + 1;
      await expect.poll(() => page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const kids = [...document.querySelectorAll('main > *')].filter((e) => (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().height > 0);
        const el = kids[kids.length - 1];
        return el ? el.getBoundingClientRect().bottom : 0;
      }), { message: `${route}: the last item ends under the tab bar` }).toBeLessThanOrEqual(limit);
    }
  }
});

test('the card editor at this width: Confirm stays on screen, clear of the tabs, and solid', async ({ page }) => {
  await open(page, '/#/today/focus');
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(200);
  const go = page.getByTestId('focus-confirm');
  const goBox = (await go.boundingBox())!;
  const bar = (await page.locator('nav.tabs .tabs5__bar').boundingBox())!;
  const add = (await page.getByTestId('nav-add').boundingBox())!;
  expect(apart(goBox, bar) && apart(goBox, add)).toBe(true);
  expect(goBox.y + goBox.height).toBeLessThanOrEqual(page.viewportSize()!.height + 0.5);
  const look = await go.evaluate((el) => { const c = getComputedStyle(el); return { opacity: c.opacity, bg: c.backgroundColor }; });
  expect(look.opacity).toBe('1');
  expect(look.bg).toMatch(/^rgb\(/);
});

test('My Focus at this width: no card is cut, and Calm mode names what it hides', async ({ page }) => {
  await open(page, '/#/today');
  const cut = await page.locator('main .card').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length);
  expect(cut).toBe(0);
  await open(page, '/#/you');
  await page.getByTestId('calm-switch').click();
  await open(page, '/#/today');
  await expect(page.getByTestId('calm-note')).toContainText('are hidden.');
  await expect(page.getByTestId('focus-cardio')).toHaveCount(0);
});
