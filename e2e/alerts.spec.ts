import { expect, test, type Page } from '@playwright/test';

/**
 * v1.8: every warning and notification is one row of one card. 1.10.0-alpha.30: the card is Inbox, behind the bell
 * (Today › Settings before). The bell's count and the card's count always agree, and each row leads where it is fixed.
 */

async function bellCount(page: Page): Promise<number> {
  const label = (await page.getByTestId('bell').getAttribute('aria-label')) ?? '';
  return Number(/, (\d+) new$/.exec(label)?.[1] ?? 0);
}

/** Inbox, once the data pack is loaded (You shows its status), so no row means nothing to flag. */
async function inbox(page: Page) {
  await page.goto('/#/you');
  await expect(page.getByTestId('pack-status')).toContainText(/v\d+ · \d+ ingredients/);
  await page.evaluate(() => { location.hash = '#/inbox'; });
  await expect(page.getByTestId('alerts')).toBeVisible();
}

async function agree(page: Page): Promise<number> {
  const rows = () => page.getByTestId('alerts').locator('[data-testid^="alert-"]:not([data-testid="alerts-none"])').count();
  const dot = async () => ((await page.getByTestId('alerts').locator('.countdot').count()) ? Number(await page.getByTestId('alerts').locator('.countdot').textContent()) : 0);
  // alerts that read the stack or the backup arrive a moment later: wait until the list stops growing and the count agrees
  await expect.poll(async () => { const a = await rows(); await page.waitForTimeout(300); const b = await rows(); return a === b && b === (await dot()); }).toBe(true);
  const n = await rows();
  if (!n) await expect(page.getByTestId('alerts-none')).toContainText('Nothing needs you right now.');
  // 1.10.0-alpha.44 (board 100): the bell lights for every warning and at most two reminders a day, never for
  // reminders in quiet hours; Inbox says how many of its rows are new, and those are the bell's
  const lit = await page.getByTestId('alerts').locator('[data-lit="yes"]').count();
  if (n) await expect(page.getByTestId('inbox-count')).toHaveText(`${lit} new · ${n} in all. Each one leads to where it is fixed.`);
  const warnings = await page.getByTestId('alerts').locator('[data-testid="alert-health"], [data-testid="alert-limits"]').count();
  expect(lit).toBeGreaterThanOrEqual(warnings);
  expect(lit).toBeLessThanOrEqual(warnings + 2);
  await page.evaluate(() => { location.hash = '#/today'; });
  await expect.poll(() => bellCount(page)).toBe(lit);
  await expect(page.locator('.bell-dot')).toHaveCount(lit ? 1 : 0);
  await page.evaluate(() => { location.hash = '#/inbox'; });
  await expect(page.getByTestId('alerts')).toBeVisible();
  return n;
}

test('nothing on Today’s top any more: no greeting, flag chip, backup card or update banner', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('today-switch')).toBeVisible();
  for (const id of ['greeting', 'limit-chip', 'backup-due', 'review-nudge']) await expect(page.getByTestId(id)).toHaveCount(0);
  await expect(page.locator('.datepill, .banner--update')).toHaveCount(0);
  await expect(page.getByTestId('data-link')).toHaveCount(0); // Data & backup is in You now
});

test('the bell and Inbox agree; the stack flag and a due backup come and go everywhere', async ({ page }) => {
  // data pack v09's doses keep the stack within its limits (1.10.0-alpha.29), so raise magnesium over its limit by a
  // stack.csv dose change (dose changes are not readings, so no backup is due yet)
  await inbox(page);
  await expect(page.getByTestId('alert-limits')).toHaveCount(0);
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'stack.csv', mimeType: 'text/csv', buffer: Buffer.from('effective_date,ingredient,dose,unit,window,status\n2026-01-01,Magnesium Glycinate,2,g,winddown,active\n') });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
  await inbox(page);
  await expect(page.getByTestId('alert-limits')).toContainText('Stack: 1 nutrient over its upper limit');
  await expect(page.getByTestId('alert-backup')).toHaveCount(0); // no readings stored yet, so nothing to back up
  const first = await agree(page);
  expect(first).toBeGreaterThanOrEqual(1);
  // a check-in stores values: a backup is now due, on the bell and in Inbox
  await page.goto('/#/today/checkin');
  await page.getByTestId('in-hrv_rmssd_night').fill('50');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toBeVisible();
  await inbox(page);
  await expect(page.getByTestId('alert-backup')).toContainText('No backup yet');
  expect(await agree(page)).toBe(first + 1);
  // the row leads to Data & backup, whose one Backup card says Due; exporting clears it everywhere
  await page.getByTestId('alert-backup').click();
  await expect(page).toHaveURL(/#\/today\/data$/);
  await expect(page.getByTestId('backup-pill')).toHaveText('Due');
  await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
  await expect(page.getByTestId('backup-pill')).toHaveCount(0);
  await inbox(page);
  await expect(page.getByTestId('alert-backup')).toHaveCount(0);
  expect(await agree(page)).toBe(first);
  // the stack row leads to the Builder, where the totals and limits are (1.10.0-alpha.46: named, not the profile's tab)
  await page.getByTestId('alert-limits').click();
  await expect(page).toHaveURL(/#\/stack\/builder$/);
});

test('the bell opens Inbox, the avatar opens You, and Your data has the links Markers used to end with', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('bell').click();
  await expect(page).toHaveURL(/#\/inbox$/);
  await expect(page.getByTestId('alerts')).toBeVisible();
  await expect(page.getByTestId('nav-today')).toHaveAttribute('data-parent', 'inbox'); // Today stays lit in the bar
  await page.getByTestId('back-today').click();
  await page.getByTestId('avatar').click();
  await expect(page).toHaveURL(/#\/you$/);
  await expect(page.getByTestId('alerts')).toHaveCount(0); // the warnings are in Inbox only
  const data = page.getByTestId('your-data');
  await expect(data.getByRole('link')).toHaveText([/^Profile & inputs/, /^Inputs: what is due/, /^Import a file/, /^Share a summary/]);
  await data.getByRole('link', { name: /^Inputs: what is due/ }).click();
  await expect(page).toHaveURL(/#\/markers\/inputs$/);
  await page.goto('/#/markers');
  await expect(page.getByRole('link', { name: 'Profile & inputs ›' })).toHaveCount(0);
});

test('inputs due: a Withings reading older than its 10 days is listed and leads to Inputs', async ({ page }) => {
  await page.goto('/#/markers/profile/body');
  const old = await page.evaluate(() => {
    const d = new Date(Date.now() - 15 * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await page.getByTestId('entry-date').fill(old);
  await page.getByTestId('in-weight').fill('84');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toBeVisible();
  await inbox(page);
  await expect(page.getByTestId('alert-inputs')).toContainText('1 input due');
  await expect(page.getByTestId('alert-inputs')).toContainText('Withings Body Scan');
  await agree(page);
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-withings')).toHaveText('CHECK');
});
