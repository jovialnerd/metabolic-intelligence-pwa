import { expect, test, type Page } from '@playwright/test';
import { BIOAGE_HTML } from '../tests/unit/import-fixtures';

test('stack builder: mode and NSF gate change the stack and its totals', async ({ page }) => {
  await page.goto('/#/stack');
  await expect(page.getByTestId('stack-count')).toContainText('21 items');
  await expect(page.getByText('Left out by the gate')).toContainText('L-Citrulline Malate 2:1');
  await page.getByTestId('gate').click();
  await expect(page.getByTestId('stack-count')).toContainText('25 items');
  await page.getByRole('button', { name: 'Core · Keep' }).click();
  await expect(page.getByTestId('stack-count')).toContainText('6 items'); // pack v10's core stack
  await page.reload();
  await expect(page.getByTestId('stack-count')).toContainText('6 items'); // the choice is kept
});

/** Open a dose window's section unless it is already open (the next window by time of day opens by itself). */
async function openWindow(page: Page, name: string) {
  const details = page.getByTestId('day-plan').locator('details', { has: page.locator('summary', { hasText: name }) });
  if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) await details.locator('summary').click();
}

/**
 * Raise magnesium glycinate to 1.75 g from today: 247 mg, 267 mg of supplement-form magnesium with whey and
 * ashwagandha, over the 250 mg limit. Data pack v09's own 0.5 g (70.5 mg) leaves the stack within every limit
 * (1.10.0-alpha.29). The stepper moves in 25 mg steps at this dose.
 */
async function raiseMagnesium(page: Page) {
  await page.goto('/#/stack');
  await page.getByRole('link', { name: /Magnesium Glycinate/ }).click();
  await expect(page.getByTestId('dose')).toHaveText('500 mg');
  for (let i = 0; i < 60 && (await page.getByTestId('dose').textContent()) !== '1.75 g'; i++) await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByTestId('dose')).toHaveText('1.75 g');
  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await page.getByTestId('change-from').fill(today);
  await page.getByTestId('change-save').click();
  await expect(page.getByTestId('change-saved')).toBeVisible();
}

test('today: no limit flag at the data pack’s doses, dose windows tick off and stay ticked', async ({ page }) => {
  await page.goto('/#/you');
  await expect(page.getByTestId('pack-status')).toContainText(/v\d+ · \d+ ingredients/); // the pack is loaded, so no row means no flag
  await page.evaluate(() => { location.hash = '#/inbox'; });
  await expect(page.getByTestId('alerts')).toBeVisible();
  await expect(page.getByTestId('alert-limits')).toHaveCount(0);
  await page.getByTestId('nav-plan').click();
  const windows = page.getByTestId('day-plan');
  await openWindow(page, 'Wind-down');
  const mg = windows.getByLabel(/Magnesium Glycinate/);
  await mg.check();
  // the tick is saved asynchronously: wait until it shows before reloading
  await expect(windows.locator('summary', { hasText: 'Wind-down' })).toContainText('1 of 3');
  await page.reload();
  const winddown = page.getByTestId('day-plan').locator('summary', { hasText: 'Wind-down' });
  await expect(winddown).toContainText('1 of 3'); // stored, and counted after a reload
  await openWindow(page, 'Wind-down');
  await expect(page.getByTestId('day-plan').getByLabel(/Magnesium Glycinate/)).toBeChecked();
});

test('change a dose: a dated higher magnesium dose raises the limit flag from its start date', async ({ page }) => {
  await raiseMagnesium(page);
  await page.goto('/#/inbox');
  await expect(page.getByTestId('alert-limits')).toContainText('Stack: 1 nutrient over its upper limit');
  await page.goto('/#/stack');
  await expect(page.locator('.ulrow').filter({ hasText: 'Magnesium' })).toContainText('267 / 250 mg');
});

test('protocol audit: import the BioAge dashboard, then see its doses checked against v08', async ({ page }) => {
  await page.goto('/#/stack/audit');
  await expect(page.getByText('No protocol to audit yet')).toBeVisible();
  await page.getByRole('link', { name: 'Import old dashboard' }).click();
  await expect(page).toHaveURL(/#\/markers\/import\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Choose the dashboard page' })).toBeVisible();
  // setInputFiles skips the picker, so check what the picker offers: a phone greys out anything not listed.
  const accept = (await page.getByTestId('import-file').getAttribute('accept')) ?? '';
  expect(accept.split(',')).toEqual(expect.arrayContaining(['.html', 'text/html']));
  await page.getByTestId('import-file').setInputFiles({ name: 'Personalized_BioAge_CellHomeostasis.html', mimeType: 'text/html', buffer: Buffer.from(BIOAGE_HTML) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: BioAge Dashboard');
  await expect(page.getByText('Personalized_BioAge_CellHomeostasis.html · web page')).toBeVisible();
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Kept a snapshot of Personalized_BioAge_CellHomeostasis.html');
  await page.getByTestId('see-audit').click();
  await expect(page.getByTestId('audit-counts')).toContainText('3Keep');
  await expect(page.getByText(/If 400 mg is elemental magnesium/)).toBeVisible();
});

test('data & backup: export, then restore the same file', async ({ page }) => {
  await page.goto('/#/today/checkin');
  await page.getByTestId('in-hrv_rmssd_night').fill('50');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toBeVisible();
  await page.goto('/#/inbox');
  await expect(page.getByTestId('alert-backup')).toBeVisible();
  await page.getByTestId('alert-backup').click();
  await expect(page.getByTestId('backup-pill')).toHaveText('Due');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
  expect(download.suggestedFilename()).toMatch(/^mi-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = Buffer.concat(await (await download.createReadStream()).toArray());
  await page.getByTestId('restore-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: file });
  await page.getByTestId('restore-confirm').click();
  await expect(page.getByText('Restored.')).toBeVisible();
  await expect(page.getByTestId('table-counts')).toContainText('Lab, home-device and check-in values1');
  await page.goto('/#/inbox');
  await expect(page.getByTestId('alerts')).toBeVisible();
  await expect(page.getByTestId('alert-backup')).toHaveCount(0);
});
