import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { buildExport } from '../tests/unit/hc-export-fixture';

/**
 * Health Connect's scheduled export, imported in the browser (1.10.0-alpha.22): the synthetic export of
 * tests/unit/hc-export-fixture.ts (the real export's table definitions, made-up values), moved by whole days so its newest scan
 * was one to two days ago. Then the same data must read the same on every screen.
 */

const DAY = 86_400_000;
const newestScan = Date.parse('2026-12-11T12:00:00Z');

function exportZip(): Buffer {
  // Whole days only: the fixture's times of day stay as written, so the per-day counts do not depend on the hour the
  // test runs (at 04:50 UTC a part-day move put two of its readings on one day, and 41 values came in, not 45).
  return Buffer.from(buildExport({ shiftMs: Math.floor((Date.now() - DAY - newestScan) / DAY) * DAY }).zip);
}

async function axe(page: import('@playwright/test').Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
}

test('imports Health Connect’s export: the same rules as the sync, someone else’s scan held, every screen agrees', async ({ page }) => {
  const zip = exportZip();
  // Inputs: the export's card says how to turn it on, and leads to Import.
  await page.goto('/#/markers/inputs');
  const card = page.getByTestId('source-hc-export');
  await expect(card).toContainText('Health Connect · scheduled export');
  await expect(page.getByTestId('status-hc-export')).toHaveText('NONE YET');
  await card.getByText('How to turn on Health Connect’s export').click();
  await expect(card.getByTestId('hc-export-how')).toContainText('Manage data, then Backup and restore, then Scheduled export');
  await axe(page);
  await page.getByTestId('hc-export-import').click();
  await expect(page).toHaveURL(/#\/markers\/import$/);

  await page.getByTestId('import-file').setInputFiles({ name: 'Health Connect.zip', mimeType: 'application/zip', buffer: zip });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Health Connect Export');
  await expect(page.getByText('Not read: steps, routes (GPS), speed, and calories or distance outside workouts.')).toBeVisible();
  await page.getByTestId('read').click();
  await expect(page.getByTestId('check')).toBeVisible();
  await expect(page.getByTestId('new-values')).toHaveText('45');
  await expect(page.getByTestId('new-sessions')).toHaveText('3');
  // What the export holds, and what is new (1.10.0-alpha.50); no steps since alpha.51.
  const found = page.getByTestId('hcx-found');
  await expect(found).toContainText('Workouts · 3, 1 with heart rate');
  await expect(found).toContainText('Distance · for 1 workout of 3');
  await expect(found).toContainText('Calories · for 2 workouts of 3');
  await expect(found).toContainText('Sleep · 2 nights, with stages');
  await expect(found).not.toContainText('Steps');
  await expect(page.getByTestId('hcx-new')).toContainText(/2 nights and 3 workouts \(\d+ \w+ to \d+ \w+\)\./);
  // The scan 20 kg below the others waits, with its six other readings.
  await expect(page.getByTestId('held')).toHaveText('7');
  await expect(page.getByText(/64 kg is 24% below your other weigh-ins around then \(84\.\d kg\)\. Someone else on the scale, or a typo\?/)).toBeVisible();
  // What the rules left out, as the sync words it.
  await expect(page.getByText('1 workouts from Withings: workouts come from Polar Flow only')).toBeVisible();
  await expect(page.getByText("1 body readings from Polar Flow: Polar's are profile settings")).toBeVisible();
  await axe(page);
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Added 45 values and 3 workouts from Health Connect.zip');

  // A second import of the same file adds nothing.
  await page.getByRole('button', { name: 'Import another' }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'Health Connect.zip', mimeType: 'application/zip', buffer: zip });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('new-values')).toHaveText('0');
  await expect(page.getByTestId('new-sessions')).toHaveText('0');
  await expect(page.getByTestId('duplicates')).toHaveText('48');
  await expect(page.getByTestId('held')).toHaveText('7');
  await expect(page.getByTestId('save')).toBeDisabled();
  await expect(page.getByTestId('hcx-new')).toContainText('Nothing new: everything in this export is already here.');

  // Inputs: the export, the scale and the watch have data now.
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-hc-export')).toHaveText('FRESH');
  await expect(page.getByTestId('source-hc-export')).toContainText('imported');
  await expect(page.getByTestId('status-withings')).toHaveText('FRESH');
  await expect(page.getByTestId('status-polar')).not.toHaveText('NONE YET');
  // Profile: the person's own latest weigh-in, not the held one.
  await page.goto('/#/markers/profile');
  await expect(page.getByText('weight kg').locator('..')).toContainText('84.5');
  // Train › Workouts: Polar's workouts, with the totals and the curve worked out from the samples.
  await page.goto('/#/train/workouts');
  const volley = page.getByTestId('workout-row').filter({ hasText: 'Beach volley' });
  await expect(volley).toContainText('1 h 30 min · 130 bpm avg · 530 kcal active');
  await expect(page.getByTestId('workout-row').filter({ hasText: 'Strength training' })).toContainText('45 min');
  await volley.click();
  await expect(page.getByTestId('workout-curve')).toHaveAttribute('aria-label', /^Heart rate over 90 minutes: lowest 102, average 1(29|30), highest 157 bpm$/);
  await expect(page.getByTestId('wcell-calories')).toContainText('active');
  // Today › By Sport: the newest workout with a distance or a heart rate (the fixture's beach volley, 3.0 km), no usual yet.
  await page.goto('/#/today/sport');
  await expect(page.getByTestId('sport-chart')).toContainText('Your Beach volley Workouts');
  await expect(page.getByTestId('sport-latest')).toContainText('3.0 km');
  await expect(page.getByTestId('sport-usual')).toHaveText('Your usual shows once 3 earlier workouts of this sport have a distance.');
});

test.describe('a new phone', () => {
  // Onboarding runs: no setup mark (playwright.config.ts sets one for the other tests).
  test.use({ storageState: { cookies: [], origins: [] } });

  test('the export follows the source choice: “most data” settles on the apps with the most records', async ({ page }) => {
    // A phone set up through onboarding starts on "most data".
    await page.goto('/');
    await page.getByTestId('welcome-skip').click(); // 1.10.0-alpha.31: the welcome comes first
    await page.getByTestId('ob-pick-athlete').click();
    await page.getByTestId('ob-continue').click();
    await page.getByTestId('ob-continue').click();
    await page.getByTestId('ob-has-watch').click(); // the Health Connect card follows "Watch or ring"
    await expect(page.getByTestId('ob-android-browser')).toContainText('it can read Health Connect’s own export');
    await page.getByTestId('ob-hc-export').click();
    await expect(page).toHaveURL(/#\/markers\/import$/);
    await page.getByTestId('import-file').setInputFiles({ name: 'Health Connect.zip', mimeType: 'application/zip', buffer: exportZip() });
    await page.getByTestId('read').click();
    await expect(page.getByTestId('new-sessions')).toHaveText('3');
    await page.getByTestId('save').click();
    await expect(page.getByTestId('done')).toBeVisible();
    const stored = await page.evaluate(async () => {
      const open = indexedDB.open('mi-personal');
      const db: IDBDatabase = await new Promise((res, rej) => {
        open.onsuccess = () => res(open.result);
        open.onerror = () => rej(open.error);
      });
      const get = (key: string) =>
        new Promise((res) => {
          const r = db.transaction('settings').objectStore('settings').get(key);
          r.onsuccess = () => res(r.result?.value ?? null);
        });
      return { sources: await get('hc.sources'), tally: await get('hc.tally') };
    });
    expect(stored.sources).toEqual({
      choice: { workouts: 'fi.polar.polarflow', sleep: 'fi.polar.polarflow', heart: 'com.withings.wiscale2', body: 'com.withings.wiscale2', bp: 'com.withings.wiscale2' },
      from: 'new'
    });
    expect((stored.tally as { workouts: Record<string, number> }).workouts).toEqual({ 'fi.polar.polarflow': 4, 'com.withings.wiscale2': 1 });
  });
});
