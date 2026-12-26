import { expect, test, type Page } from '@playwright/test';

/**
 * Cards without borders (Phase 11, Nova, 24 December; 1.10.0-alpha.67, option A on every screen). The Today frame of
 * 1.10.0-alpha.55/56 (edge, faint grid, corner marks) is gone: every card is one flat surface a step off the ground, no
 * outline, 24 px corners; its head is an icon and a small-capital title. On Today, Week, Month, Cardio Load, Plan,
 * Map, Library and You, in light and dark.
 */
async function cards(page: Page) {
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('main .card')).filter((c) => c.offsetParent !== null).map((c) => {
    const s = getComputedStyle(c);
    return {
      edge: getComputedStyle(c, '::before').backgroundImage,
      grid: getComputedStyle(c, '::after').backgroundImage,
      border: [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor],
      radius: s.borderTopLeftRadius,
      bg: s.backgroundColor,
      ground: getComputedStyle(document.body).backgroundColor
    };
  }));
}

for (const scheme of ['light', 'dark'] as const) {
  test(`no card has a border or a frame, on every screen (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const route of ['/#/today', '/#/today/week', '/#/today/month', '/#/today/cardio', '/#/plan', '/#/markers', '/#/library', '/#/you']) {
      await page.goto(route);
      await expect(page.locator('main .card').first()).toBeVisible();
      await page.waitForTimeout(300);
      const all = await cards(page);
      expect(all.length, route).toBeGreaterThan(0);
      for (const c of all) {
        expect(c.edge, route).not.toContain('gradient');
        expect(c.grid, route).not.toContain('gradient');
        for (const b of c.border) expect(b, route).toBe('rgba(0, 0, 0, 0)');
        expect(c.radius, route).toBe('24px');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
    }
    // the card stands off the ground by its fill alone
    await page.goto('/#/today');
    await expect(page.locator('main .card').first()).toBeVisible();
    const [first] = await cards(page);
    expect(first!.bg).not.toBe(first!.ground);
  });
}

test('every card head is an icon and a small-capital title; the section heads too', async ({ page }) => {
  for (const route of ['/#/today', '/#/plan', '/#/markers', '/#/you']) {
    await page.goto(route);
    await expect(page.locator('main .card').first()).toBeVisible();
    await page.waitForTimeout(800);
    const heads = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('main .fcard__title, main .eyebrow.ehead, main .tabhead .eyebrow, main h2.eyebrow.tabhead')).filter((h) => h.offsetParent !== null).map((h) => ({
      text: h.textContent ?? '',
      icon: !!h.querySelector('svg'),
      caps: getComputedStyle(h).textTransform
    })));
    expect(heads.length, route).toBeGreaterThan(0);
    for (const h of heads) {
      expect(h.icon, `${route} ${h.text}`).toBe(true);
      expect(h.caps, `${route} ${h.text}`).toBe('uppercase');
    }
  }
});
