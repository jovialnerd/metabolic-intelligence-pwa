import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { POLAR_FILES, WITHINGS_FILES } from '../tests/unit/import-fixtures';

// Synthetic exports: the real file names, headers and keys, made-up values.
function zip(files: Record<string, string>): Buffer {
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
}

async function pick(page: Page, name: string, files: Record<string, string>) {
  await page.getByTestId('import-file').setInputFiles({ name, mimeType: 'application/zip', buffer: zip(files) });
}

test('imports a Withings export with the expected counts, then undoes it', async ({ page }) => {
  await page.goto('/#/markers');
  await page.getByRole('link', { name: 'Import a file' }).click();
  await pick(page, 'Withings_data.zip', WITHINGS_FILES);
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Withings export');
  await page.getByTestId('read').click();
  await expect(page.getByTestId('check')).toBeVisible();
  await expect(page.getByTestId('new-values')).toHaveText('23');
  await expect(page.getByTestId('held')).toHaveText('6'); // one scan the scale flagged
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Added 23 values from Withings_data.zip');
  await page.getByTestId('undo').click();
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('done')).toContainText('Import undone');
});

test('a second import of the same file adds nothing', async ({ page }) => {
  await page.goto('/#/markers/import');
  await pick(page, 'Withings_data.zip', WITHINGS_FILES);
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
  await page.getByRole('button', { name: 'Import another' }).click();
  await pick(page, 'Withings_data.zip', WITHINGS_FILES);
  await page.getByTestId('read').click();
  await expect(page.getByTestId('new-values')).toHaveText('0');
  await expect(page.getByTestId('duplicates')).toHaveText('23');
  await expect(page.getByTestId('save')).toBeDisabled();
});

test('imports a Polar export from a chosen workout date', async ({ page }) => {
  await page.goto('/#/markers/import');
  await pick(page, 'Polar-data.zip', POLAR_FILES);
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Polar export');
  await expect(page.getByTestId('since')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  await page.getByTestId('since').fill('2025-01-01');
  await page.getByTestId('read').click();
  await expect(page.getByTestId('new-values')).toHaveText('23');
  await expect(page.getByTestId('new-sessions')).toHaveText('1');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Added 23 values and 1 workout from Polar-data.zip');
  await page.getByRole('link', { name: 'Done' }).click();
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-polar')).not.toHaveText('NONE YET');
  await expect(page.getByTestId('source-polar')).not.toContainText('nothing yet');
});

test('says so when a file is not an export it reads', async ({ page }) => {
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'notes.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
  await expect(page.getByRole('alert')).toContainText('Not a file this app reads');
});

test('explains a file that is still only in the cloud', async ({ page }) => {
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'Polar-data.zip', mimeType: 'application/zip', buffer: Buffer.alloc(0) });
  await expect(page.getByRole('alert')).toContainText('arrived empty');
  await expect(page.getByRole('alert')).toContainText('download it to the phone first');
});

test('the step bar shows all four steps on one row, and the picker offers ZIP, CSV and HTML', async ({ page }) => {
  await page.goto('/#/markers/import');
  const tops = await page.locator('ol.stepper li').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops).toHaveLength(4);
  expect(new Set(tops).size).toBe(1);
  const accept = (await page.getByTestId('import-file').getAttribute('accept')) ?? '';
  expect(accept.split(',')).toEqual(expect.arrayContaining(['.zip', '.csv', '.html', 'application/zip', 'text/csv', 'text/html']));
  for (const f of ['template', 'template-labs.csv', 'template-dexa.csv', 'template-nutrition.csv', 'template-stack.csv']) await expect(page.getByTestId(f)).toBeVisible();
});

test('stack.csv: a lower magnesium dose from a past date clears the limit flag; the same file again adds nothing', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('limit-chip')).toHaveText('1 limit flag');
  await page.goto('/#/markers/import');
  const text = 'effective_date,ingredient,dose,unit,window,status\n2026-01-01,Magnesium Glycinate,1,g,winddown,active\n2026-01-01,Unobtainium,1,g,,\n';
  await page.getByTestId('import-file').setInputFiles({ name: 'stack.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Supplement doses (stack.csv)');
  await page.getByTestId('read').click();
  await expect(page.getByTestId('new-stack')).toHaveText('1');
  await expect(page.getByText('not in data pack v08: Unobtainium')).toBeVisible();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('Added 1 dose change from stack.csv');
  await page.goto('/');
  await expect(page.getByTestId('readiness')).toBeVisible();
  await expect(page.getByTestId('limit-chip')).toHaveCount(0);
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'stack.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('duplicates')).toHaveText('1');
  await expect(page.getByTestId('new-stack')).toHaveCount(0);
  await expect(page.getByTestId('save')).toBeDisabled();
});

