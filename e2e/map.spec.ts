import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Phase 5 build 3 (1.10.0-alpha.43; design boards 88, 95 and 96): Map holds Health Score, Body, Bio-age, Markers,
 * Systems, Metabolism and Network as four lenses. Lists with breadcrumbs lead, the overview graph sits above a
 * capacity's list, and every value says where it came from and how fresh it is.
 */

async function axe(page: Page) {
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

async function importLabs(page: Page, rows: string[]) {
  await page.goto('/#/markers/import');
  const csv = ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting', ...rows].join('\n');
  await page.getByTestId('import-file').setInputFiles({ name: 'labs.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

test('the four lenses, the breadcrumb and the overview graph: tap a capacity or a node and the list follows', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-map').click();
  await expect(page).toHaveURL(/#\/markers$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Map');
  await expect(page.getByTestId('map-lenses').getByRole('link')).toHaveText(['Capacities', 'Categories', 'Bio-age', 'Body']);
  await expect(page.getByTestId('lens-cap')).toHaveAttribute('aria-current', 'page');
  // no capacity of yours on this phone: Map opens on all 8
  await expect(page.getByTestId('map-crumb')).toHaveText('Map › All 8 capacities');
  await expect(page.getByTestId('health-score')).toHaveText('0 of 8 measured');
  await expect(page.locator('a.hs-cap')).toHaveCount(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));

  await page.getByTestId('cap-3').click();
  await expect(page).toHaveURL(/#\/markers\/cap\/recovery$/);
  await expect(page.getByTestId('map-crumb')).toHaveText('Map › Recovery Capacity');
  await expect(page.getByTestId('graph-cap-recovery')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('map-graph').locator('a[aria-current]')).toHaveCount(1);
  await expect(page.getByTestId('map-lit')).toHaveText('0 of 5');
  await axe(page);

  // the graph: a capacity on the top row opens its list
  await page.getByTestId('graph-cap-power').click();
  await expect(page).toHaveURL(/#\/markers\/cap\/power$/);
  await expect(page.getByTestId('detail-categories').getByRole('heading', { level: 2 })).toHaveText('Athletic Drive');
  await expect(page.getByTestId('map-graph')).toHaveAttribute('data-cap', 'power');
  await expect(page.getByTestId('map-graph').locator('[data-lit]')).toHaveCount(5);
  // a category node opens its page, with the way back to the capacity
  await page.getByTestId('graph-cat-27').click();
  await expect(page).toHaveURL(/#\/markers\/cat\/27$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Map › Athletic Drive › Muscle protein');
  await expect(page.getByTestId('cat-markers')).toBeVisible();
  await page.getByTestId('sub-back').click();
  await expect(page).toHaveURL(/#\/markers\/cap\/power$/);
  // the breadcrumb goes up to all 8
  await page.getByTestId('map-crumb').getByRole('link', { name: 'Map' }).click();
  await expect(page).toHaveURL(/#\/markers\/caps$/);

  // Systems, one level down from a capacity
  await page.goto('/#/markers/cap/power');
  await page.getByTestId('map-systems-link').click();
  await expect(page).toHaveURL(/#\/markers\/systems$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Map › Cell Systems');

  // Body and Bio-age are lenses of their own
  await page.goto('/#/markers');
  await page.getByTestId('lens-body').click();
  await expect(page).toHaveURL(/#\/markers\/body$/);
  await expect(page.getByTestId('focus-body')).toBeVisible();
  await expect(page.getByTestId('body-add-dexa')).toHaveAttribute('href', '#/markers/profile/dexa');
  await axe(page);
  await page.getByTestId('lens-bio').click();
  await expect(page).toHaveURL(/#\/markers\/bioage$/);
  await expect(page.getByTestId('bioage-heading')).toHaveText('Biological Age');
  await expect(page.getByTestId('nav-map')).toHaveAttribute('aria-current', 'page');

  // Categories, then every value, one level down
  await page.getByTestId('lens-cats').click();
  await page.getByTestId('map-values-link').click();
  await expect(page).toHaveURL(/#\/markers\/values$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Map › Your Values');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your Values');
  await page.getByTestId('sub-back').click();
  await expect(page).toHaveURL(/#\/markers\/cats$/);
});

test('provenance and freshness on every value; an alert shows as the urgency on its category', async ({ page }) => {
  // an old LDL (overdue: labs are due after 122 days), and a vitamin D under its sourced range of 50–125 nmol/L
  await importLabs(page, ['2025-01-10,LifeLabs,ldl,2.6,mmol/L,,,yes', '2026-12-01,Dynacare,vitamin_d,30,nmol/L,,,yes']);

  await page.goto('/#/markers/cats/all');
  await expect(page.getByTestId('cat-13-fresh')).toHaveText(/^Measured 10 Jan 2025 · overdue · 1 of \d+ markers$/);
  await expect(page.getByTestId('cat-13-fresh')).toHaveClass(/maprow__due/);
  await expect(page.getByTestId('cat-12-fresh')).toHaveText(/^Measured (\d+ days ago|1 Dec 2026) · 1 of \d+ markers$/);
  await expect(page.getByTestId('cats-count')).toContainText('2 of 32 measured');
  await expect(page.getByTestId('map-values-link')).toContainText('2 values');

  await page.getByTestId('cat-13').click();
  await expect(page.getByTestId('prov-ldl')).toContainText('1 reading · last 10 Jan 2025 · overdue');
  await expect(page.getByTestId('prov-ldl')).not.toContainText('LifeLabs');
  await expect(page.getByTestId('prov-ldl')).toHaveAttribute('data-fresh', 'overdue');
  await expect(page.getByTestId('cat-urgency')).toHaveText('No alert');

  await page.goto('/#/markers/cat/12');
  await expect(page.getByTestId('prov-vitamin_d_25oh')).toContainText('1 reading');
  await expect(page.getByTestId('prov-vitamin_d_25oh')).toHaveAttribute('data-fresh', 'fresh');
  await expect(page.getByTestId('cat-urgency')).toHaveText('Talk to your staff or doctor');
  await expect(page.getByTestId('cat-urgency').getByRole('link')).toHaveAttribute('href', '#/today/watch');
  await expect(page.locator('[data-testid^="mk-"][data-measured="yes"]')).toHaveCount(1);
  await expect(page.locator('[data-testid^="mk-"][data-measured]').first()).toHaveAttribute('data-measured', 'yes'); // measured first
  await expect(page.getByTestId('cat-evidence')).toContainText('grades from data pack v11, 2024–2026 studies');
  await axe(page);

  // the same source and freshness on Your Values
  await page.goto('/#/markers/values');
  await expect(page.getByTestId('prov-ldl')).toContainText('10 Jan 2025 · overdue');
  await expect(page.getByTestId('prov-vitamin_d_25oh')).toContainText('1 Dec 2026');
  await expect(page.getByTestId('prov-vitamin_d_25oh')).not.toContainText('Dynacare');
  await expect(page.getByTestId('prov-vitamin_d_25oh')).not.toContainText('due');
});

test('old addresses still open: Health Score, a capacity, Body, Bio-age and Metabolism lead into Map', async ({ page }) => {
  for (const [from, to] of [
    ['/#/today/health', /#\/markers\/caps$/],
    ['/#/today/health/0', /#\/markers\/cap\/0$/],
    ['/#/today/body', /#\/markers\/body$/],
    ['/#/today/bioage', /#\/markers\/bioage$/],
    ['/#/markers/metabolism', /#\/markers\/cats\/all$/],
    ['/#/markers/metabolism/23', /#\/markers\/cat\/23$/]
  ] as const) {
    await page.goto(from);
    await expect(page, from).toHaveURL(to);
  }
  await page.goto('/#/today/health/0');
  await expect(page.getByTestId('map-crumb')).toHaveText('Map › Aerobic Capacity');
  await page.goto('/#/today');
  await expect(page.getByTestId('today-more')).toHaveCount(0); // Your Cards no longer lists them
});
