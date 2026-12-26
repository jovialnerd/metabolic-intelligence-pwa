import { expect, test } from '@playwright/test';

/**
 * No data sources on cards or detail screens (Nova, 24 December; 1.10.0-alpha.67). With the demo person restored
 * (Polar, Withings, labs and DEXA in his data), the screens that show readings name no device, app or export, and no
 * card says how to get its data. Kept: the screens about the sources themselves (Inputs, Import, Data and backup,
 * Health Connect), method names with their maker (Polar's Cardio Load words, Withings' own vascular estimate), the
 * first week's steps and Do Next.
 */
const FIXTURE = 'tests/fixtures/baseline-2/mi-demo-backup-v5.json';
const SOURCES = /Polar export|Polar Flow|Polar ·|Withings ·|from the Withings|Health Connect ·|Lab results,|LifeLabs|Dynacare|Typed by you|from your watch|from your lab panels|import the file|blood draw,|scale,/;

test('the demo person’s screens name no data source', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(new Date('2026-12-23T07:30:00'));
  await page.goto('./#/today/data');
  await page.getByTestId('restore-file').setInputFiles(FIXTURE);
  await page.getByTestId('restore-confirm').click();
  await expect(page.getByText('Restored.')).toBeVisible();
  await page.reload();
  const routes = ['/today', '/today/week', '/today/month', '/today/insights', '/today/insight/recovery', '/today/insight/sleepreg', '/today/insight/visceral', '/today/cardio', '/today/sport',
    '/plan', '/today/group/readiness', '/today/group/health', '/today/group/body', '/today/group/nutrition', '/today/group/capabilities', '/markers', '/markers/values', '/markers/bioage', '/markers/bioage/vascular', '/markers/cat/25', '/library', '/train/workouts', '/you'];
  for (const r of routes) {
    await page.goto(`./#${r}`);
    await page.reload();
    await expect(page.locator('main').first()).toBeVisible();
    await page.waitForTimeout(1500);
    const text = await page.locator('main').first().innerText();
    expect(text.match(SOURCES)?.[0] ?? null, r).toBeNull();
  }
});
