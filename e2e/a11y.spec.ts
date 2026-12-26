import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { HEALTH_HTML } from '../tests/unit/import-fixtures';

/** Every screen, checked with axe-core against WCAG 2.1 A and AA in the light (Coastal) and the dark (Withings-style) look: no serious or critical issue. */
const ROUTES = [
  '/#/today', '/#/today/readiness', '/#/plan', '/#/today/week', '/#/you', '/#/inbox', '/#/today/focus',
  '/#/today/insights', '/#/today/insight/bp', '/#/today/insight/recovery', '/#/insights/cards', '/#/markers/bioage/vascular', '/#/markers/bioage/skin', '/#/markers/bioage/skin-check',
  '/#/today/checkin', '/#/today/data', '/#/train', '/#/train/rfd', '/#/train/match', '/#/train/recovery',
  '/#/stack', '/#/stack/timing', '/#/stack/audit', '/#/stack/change/I07', '/#/markers', '/#/markers/systems', '/#/markers/bioage',
  '/#/markers/inputs', '/#/markers/lab', '/#/markers/profile', '/#/markers/import', '/#/library', '/#/library/evidence',
  '/#/library/biology', '/#/library/ingredient/I12', '/#/insights', '/#/insights/network',
  '/#/library/biology/systems', '/#/library/system/mtor', '/#/library/system/p53', '/#/train/goal',
  // 1.10.0-alpha.21: onboarding's first step (later steps are checked in e2e/onboarding.spec.ts)
  '/#/today/setup',
  // 1.10.0-alpha.31: the welcome replay (a fresh install opens it before onboarding's first step)
  '/#/today/welcome',
  // 1.10.0-alpha.43 (Phase 5 build 3): Map's lenses, all capacities, one capacity with its graph, your values, and a
  // scored, a range and an education-only category (Markers › Metabolism before)
  '/#/markers/caps', '/#/markers/cap/power', '/#/markers/cats', '/#/markers/cats/all', '/#/markers/body', '/#/markers/values',
  '/#/markers/cat/22', '/#/markers/cat/12', '/#/markers/cat/9',
  // 1.10.0-alpha.44 (Phase 5 build 4): Search and ask, empty and with an answer card
  '/#/search', '/#/search/magnesium'
];

async function check(page: Page) {
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const route of ROUTES) {
    test(`accessibility (${scheme}): ${route}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(route);
      await check(page);
    });
  }
  test(`accessibility (${scheme}): Health Score with data, a capacity, and My Focus with every card`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/#/markers/import/dashboard');
    await page.getByTestId('import-file').setInputFiles({ name: 'Personalized_BioAge_CellHomeostasis.html', mimeType: 'text/html', buffer: Buffer.from(HEALTH_HTML) });
    await page.getByTestId('read').click();
    await page.getByTestId('save').click();
    await expect(page.getByTestId('done')).toBeVisible();
    await page.goto('/#/markers/caps');
    await expect(page.getByTestId('health-score')).toBeVisible();
    await check(page);
    await page.goto('/#/markers/cap/aerobic');
    await expect(page.getByTestId('map-graph')).toBeVisible();
    await expect(page.getByTestId('detail-systems')).toBeVisible();
    await check(page);
    await page.goto('/#/today/focus');
    for (const id of ['health', 'body', 'line', 'flags']) await page.getByTestId(`pick-${id}`).check();
    await check(page);
    await page.getByTestId('focus-confirm').click();
    await expect(page.getByTestId('focus-health')).toBeVisible();
    await check(page);
  });
  test(`accessibility (${scheme}): a training-day plan, open, and Timing by day type`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/#/plan');
    const plan = page.getByTestId('day-plan');
    await plan.getByTestId('change-day').click();
    await plan.getByTestId('day-training').click();
    await expect(plan).toContainText('Training Day Plan');
    const closed = plan.locator('details.window:not([open]) > summary');
    while ((await closed.count()) > 0) await closed.first().click();
    await check(page);
    await page.goto('/#/stack/timing');
    await page.getByTestId('timing-types').click();
    await check(page);
  });
}

test('appearance: Dark pins the dark look over a light phone, and Auto follows the phone again', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#/today/data');
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await bg()).toBe('rgb(238, 236, 231)'); // the light ground a touch darker since 1.10.0-alpha.67
  await page.getByTestId('theme-dark').click();
  expect(await bg()).toBe('rgb(17, 17, 17)');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#111111');
  await page.reload();
  expect(await bg()).toBe('rgb(17, 17, 17)'); // kept on this device
  await page.getByTestId('theme-auto').click();
  expect(await bg()).toBe('rgb(238, 236, 231)'); // the light ground a touch darker since 1.10.0-alpha.67
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await bg()).toBe('rgb(17, 17, 17)');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#111111');
});
