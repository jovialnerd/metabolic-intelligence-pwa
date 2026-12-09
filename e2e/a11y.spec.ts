import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Every screen, checked with axe-core against WCAG 2.1 A and AA: no serious or critical issue. */
const ROUTES = [
  '/#/today', '/#/today/checkin', '/#/today/data', '/#/train', '/#/train/rfd', '/#/train/match', '/#/train/recovery',
  '/#/stack', '/#/stack/timing', '/#/stack/audit', '/#/stack/change/I07', '/#/markers', '/#/markers/systems', '/#/markers/bioage',
  '/#/markers/inputs', '/#/markers/lab', '/#/markers/profile', '/#/markers/import', '/#/library', '/#/library/evidence',
  '/#/library/biology', '/#/library/ingredient/I12', '/#/insights', '/#/insights/network'
];

for (const route of ROUTES) {
  test(`accessibility: ${route}`, async ({ page }) => {
    await page.goto(route);
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}
