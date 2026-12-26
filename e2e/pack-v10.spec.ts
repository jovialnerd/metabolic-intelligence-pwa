import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Data pack v10 (schema 2, workbook MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03; 1.10.0-alpha.61): the
 * Library's item types, a category's markers by clinical validity and its foods from the pack, and the Stack's flags for
 * items the new workbook changed (Nova, 23 December: flag, keep as is).
 */
async function axe(page: Page, where: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${where}: ${v.id}`)).toEqual([]);
}

test('Library: supplements and powders by default, foods and practices one tap away, the verdicts each list uses', async ({ page }) => {
  await page.goto('/#/library/ingredients');
  await expect(page.getByTestId('ingredient-types')).toBeVisible();
  const list = page.getByTestId('ingredient-list').locator('.ingrow');
  await expect(list).toHaveCount(77); // 64 supplements and 13 food powders
  await page.getByTestId('ingredient-types').getByRole('button', { name: 'Foods' }).click();
  await expect(list).toHaveCount(95);
  await expect(page.getByRole('group', { name: 'Filter by verdict' })).toContainText('Recommended food');
  await page.getByRole('group', { name: 'Filter by verdict' }).getByRole('button', { name: 'Recommended food' }).click();
  await expect(list).toHaveCount(21);
  await list.first().click();
  await expect(page.getByTestId('ingredient-type')).toHaveText('Food');
  await axe(page, 'food item');
});

test('a category lists every marker with its clinical validity, research-only ones last and greyed; foods come from the pack', async ({ page }) => {
  await page.goto('/#/markers/cat/1');
  const mk = page.getByTestId('cat-markers').locator('.catmk');
  await expect(mk).toHaveCount(10);
  const validity = await mk.evaluateAll((els) => els.map((e) => e.getAttribute('data-validity')));
  expect(validity.at(-1)).toBe('Research only');
  expect(validity.indexOf('Research only')).toBeGreaterThan(validity.lastIndexOf('Useful with limits'));
  await expect(page.getByTestId('cat-markers').locator('.catmk--minor')).toHaveCount(1);
  await expect(page.getByTestId('cat-foods')).toContainText('Flaxseeds');
  await expect(page.getByTestId('cat-foods')).toContainText('B here');
  await axe(page, 'category 1');
});

test('the Stack flags items the new workbook changed and keeps them as they were until you choose', async ({ page }) => {
  await page.goto('/#/stack/builder');
  await expect(page.getByTestId('stack-count')).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('mi-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings'], 'readwrite');
      t.objectStore('settings').put({ key: 'stack.keep', value: { from: 'v09', date: '2026-12-23', lastId: 0 } });
      t.objectStore('settings').put({ key: 'stack.choice', value: { mode: 'core', gate: true } });
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
  });
  await page.reload();
  const kept = page.getByTestId('kept');
  await expect(kept).toContainText('Data pack v11 changed 2 items of your stack');
  await expect(page.getByTestId('stack-count')).toContainText('7 items'); // v09's core: beta-alanine stays
  await expect(kept).toContainText('Keep, fix dose → Recommended food');
  await expect(kept).toContainText('5 g → 15 g');
  await axe(page, 'kept');
  // take v11 (as v10) for beta-alanine: it leaves the core stack
  await page.getByTestId('kept-item').filter({ hasText: 'Beta-Alanine' }).getByTestId('kept-new').click();
  await expect(page.getByTestId('stack-count')).toContainText('6 items');
  // keep beetroot at 5 g: the card goes, the dose stays
  await page.getByTestId('kept-item').filter({ hasText: 'Beetroot' }).getByTestId('kept-old').click();
  await expect(page.getByTestId('kept')).toHaveCount(0);
  await expect(page.getByTestId('stack-count')).toContainText('6 items');
  await page.getByRole('link', { name: /Beetroot Powder/ }).click();
  await expect(page.getByTestId('dose')).toHaveText('5 g');
});
