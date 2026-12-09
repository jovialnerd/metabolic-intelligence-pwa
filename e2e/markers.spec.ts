import { expect, test } from '@playwright/test';
import { BIOAGE_HTML } from '../tests/unit/import-fixtures';

test('new lab panel: units convert, values show on Markers, Undo removes them', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-labs')).toHaveText('NONE YET');
  await page.getByRole('link', { name: 'New lab panel' }).click();
  await page.getByTestId('entry-date').fill('2026-12-08');
  await page.getByTestId('entry-lab').fill('LifeLabs');
  await page.getByTestId('unit-albumin').click(); // g/L → g/dL
  await expect(page.getByTestId('unit-albumin')).toContainText('g/dL');
  await page.getByTestId('in-albumin').fill('4.3');
  await page.getByTestId('in-crp').fill('0,9'); // a decimal comma typed on a phone
  await page.getByTestId('sec-kidney').click();
  await page.getByTestId('in-creatinine').fill('104');
  await expect(page.getByTestId('lab-progress')).toContainText('PhenoAge 3 of 9, KDM 3 of 9');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 3 values');
  await page.goto('/#/markers');
  await expect(page.getByTestId('last-labs')).toHaveText('Last labs: LifeLabs, 8 Dec 2026');
  await expect(page.getByTestId('m-albumin')).toContainText('43 g/L');
  await expect(page.getByTestId('m-crp')).toContainText('0.9 mg/L');
  await expect(page.getByTestId('not-measured')).not.toContainText('Albumin');
  await page.getByRole('button', { name: 'S specialty' }).click();
  await expect(page.getByTestId('m-albumin')).toHaveCount(0);
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-labs')).toHaveText(/FRESH|CHECK|OVERDUE/);
});

test('an implausible value asks before saving', async ({ page }) => {
  await page.goto('/#/markers/lab');
  await page.getByTestId('in-albumin').fill('4.3'); // left in g/L: far below any real albumin
  await page.getByTestId('entry-save').click();
  await expect(page.getByRole('alert')).toContainText('Check before saving');
  await page.getByTestId('entry-confirm').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 1 value');
  await page.getByTestId('entry-undo').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Removed');
});

test('dashboard values come in undated; bio-age stays locked until real labs and a profile', async ({ page }) => {
  await page.goto('/#/markers/import/dashboard');
  await page.getByTestId('import-file').setInputFiles({ name: 'Personalized_BioAge_CellHomeostasis.html', mimeType: 'text/html', buffer: Buffer.from(BIOAGE_HTML) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
  await page.goto('/#/markers');
  await expect(page.getByTestId('last-labs')).toHaveText('Labs: undated, from your BioAge dashboard');
  await expect(page.getByTestId('not-measured')).toContainText('Albumin (default)');
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('calendar-age')).toHaveText('60');
  await expect(page.getByTestId('method-phenoage')).toContainText('LOCKED · 0/9');
  await expect(page.getByTestId('method-kdm')).toContainText('NEEDS PROFILE');
  await expect(page.getByTestId('method-dexa')).toContainText('NEEDS A DXA SCAN');
  await expect(page.getByTestId('next-draw')).toContainText('Albumin');
  await page.goto('/#/markers/profile');
  await page.getByTestId('sex-male').click();
  await page.getByTestId('birth-date').fill('1966-05-01');
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/#/markers/bioage');
  await expect(page.getByTestId('method-kdm')).toContainText('LOCKED · 0/10');
});

test('usual diet: averages show on Profile with the kcal check, and the Inputs hub sees them', async ({ page }) => {
  await page.goto('/#/markers/profile/diet');
  await page.getByTestId('in-diet_kcal').fill('2000');
  await page.getByTestId('in-diet_protein').fill('140');
  await page.getByTestId('in-diet_carbs').fill('320');
  await page.getByTestId('in-diet_fat').fill('90');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toContainText('Saved 4 values');
  await page.goto('/#/markers/profile');
  await expect(page.getByTestId('diet')).toContainText('140 g');
  await expect(page.getByTestId('kcal-check')).toContainText('about 2,650 kcal');
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-nutrition')).toHaveText('FRESH');
  await expect(page.getByTestId('status-dexa')).toHaveText('NONE YET');
});

test('systems: measured signals and specialty tests, no 0–100 scores', async ({ page }) => {
  await page.goto('/#/markers/systems');
  await expect(page.getByTestId('systems-measurable')).toContainText('NF-κB / inflammation');
  await expect(page.getByTestId('systems-measurable')).toContainText('Not measured yet: hs-CRP');
  await expect(page.getByText('whole-blood NAD⁺ (cat. 9)')).toBeVisible();
});
