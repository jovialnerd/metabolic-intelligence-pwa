import { expect, test } from '@playwright/test';

/**
 * Data pack v11 (workbook MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05; 1.10.0-alpha.72): seven items lost
 * qualifying sources (I09, I18, I20, I23, I46, I51, I70) and no verdict, grade or dose changed. Each item's count is
 * the same on every screen that shows it: the header search's answer card, its Library page, and the total on You.
 */
const ITEMS: Array<{ id: string; search: string; name: RegExp; q: number; screened: number }> = [
  { id: 'I70', search: 'psyllium', name: /^Psyllium Husk/, q: 3, screened: 6 },
  { id: 'I51', search: 'spermidine', name: /^Spermidine/, q: 1, screened: 1 },
  { id: 'I20', search: 'alpha-lipoic', name: /^ALA/, q: 9, screened: 11 }
];

for (const it of ITEMS) {
  test(`${it.id}: ${it.q} of ${it.screened} sources, the same in Search and in the Library`, async ({ page }) => {
    await page.goto(`/#/search/${it.search}`);
    const ans = page.getByTestId('search-answer');
    await expect(ans.getByRole('heading', { level: 2 })).toHaveText(it.name);
    await expect(page.getByTestId('search-answer-facts')).toContainText(`${it.q} of ${it.screened} screened qualify (2024–2026)`);
    await page.goto(`/#/library/ingredient/${it.id}`);
    await expect(page.getByTestId('ingredient-name')).toHaveText(it.name);
    await expect(page.getByTestId('ledger')).toContainText(`${it.q} counted of ${it.screened}`);
  });
}

test('You names pack v11 and its 1045 qualifying sources', async ({ page }) => {
  await page.goto('/#/you');
  await expect(page.getByTestId('pack-status')).toHaveText('v11 · 175 ingredients · 1045 qualifying sources');
});
