import { expect, test } from '@playwright/test';
import { BIOAGE_HTML } from '../tests/unit/import-fixtures';

test('ingredients: search, then the detail with its evidence ledger and limit', async ({ page }) => {
  await page.goto('/#/library');
  await page.getByTestId('ingredient-search').fill('zinc');
  const list = page.getByTestId('ingredient-list');
  await expect(list.getByRole('link', { name: /^Zinc/ }).first()).toBeVisible();
  await list.getByRole('link', { name: /^Zinc/ }).first().click();
  await expect(page.getByTestId('ingredient-name')).toContainText('Zinc');
  await expect(page.getByTestId('ledger')).toContainText(/counted of \d+/);
  await expect(page.getByText(/Upper limit · Zinc: 25 mg a day \(total intake\)/)).toBeVisible();
});

test('evidence map: categories open to their graded ingredients', async ({ page }) => {
  await page.goto('/#/library/evidence');
  await expect(page.getByText(/422 rows in \d+ categories/)).toBeVisible();
  await page.getByTestId('cat-27').click();
  await expect(page.getByTestId('evidence-map')).toContainText('Whey Protein Isolate');
});

test('biology shows the built-in reference, then your imported dashboard’s text instead, marked unsourced', async ({ page }) => {
  await page.goto('/#/library/biology');
  await expect(page.getByTestId('bio-source')).toContainText('Reference text built into the app');
  await page.goto('/#/markers/import/dashboard');
  await page.getByTestId('import-file').setInputFiles({ name: 'Personalized_BioAge_CellHomeostasis.html', mimeType: 'text/html', buffer: Buffer.from(BIOAGE_HTML) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
  await page.goto('/#/library/biology');
  await expect(page.getByText(/Text from your dashboard/)).toBeVisible();
  await page.getByTestId('bio-systems').click();
  await expect(page.getByTestId('bio-systems')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('bio-systems-list')).toBeVisible();
});
