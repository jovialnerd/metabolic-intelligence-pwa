import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The skin AGE reading and early signals (Phase 16, boards 177–178; Nova, 25 December; 1.10.0-alpha.75), in the
 * production build: Add › Skin AGE reading, Home › Body's card and the reading's page, and a supplement's early
 * signal or "not yet". Each number the same wherever it shows. "What it predicts" is left out.
 */
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).include('main').analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

async function setAge(page: Page, birth: string) {
  // the profile's birth date, as the setup writes it (settings: profile)
  await page.evaluate(async (b) => {
    const db = await new Promise<IDBDatabase>((ok) => { const q = indexedDB.open('mi-personal'); q.onsuccess = () => ok(q.result); });
    await new Promise<void>((ok) => {
      const t = db.transaction(['settings'], 'readwrite');
      const st = t.objectStore('settings');
      const g = st.get('profile');
      g.onsuccess = () => st.put({ key: 'profile', value: { ...(g.result?.value ?? {}), birthDate: b } });
      t.oncomplete = () => ok();
    });
    db.close();
  }, birth);
}

/** A new form: after a save the same address keeps the "Saved" panel. */
async function fresh(page: Page) {
  await page.goto('/#/today');
  await page.goto('/#/markers/skinage');
  await expect(page.getByTestId('skin-save')).toBeVisible();
}

async function enter(page: Page, date: string, reads: string[], tickAll: boolean) {
  await fresh(page);
  await page.getByTestId('skin-date').fill(date);
  for (const [k, r] of reads.entries()) await page.getByTestId(`skin-read-${k + 1}`).fill(r);
  if (tickAll) for (let k = 1; k <= 5; k++) await page.getByTestId(`skin-held-${k}`).check();
  await page.getByTestId('skin-save').click();
  await expect(page.getByTestId('skin-saved')).toBeVisible();
}

test('enter two readings; Home › Body and the reading’s page rate them as the workbook does', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00'));
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('source-skinage')).toContainText('Skin AGE reading · once a year');
  await expect(page.getByTestId('status-skinage')).toHaveText('NONE YET');
  await setAge(page, '1974-06-01');
  await page.goto('/#/markers/skinage');
  await expect(page.getByTestId('skin-avg')).toHaveText(/—/);
  expect(await serious(page)).toEqual([]);
  // the average of three, kept as one reading
  await page.getByTestId('skin-read-1').fill('2,3');
  await page.getByTestId('skin-read-2').fill('2.5');
  await page.getByTestId('skin-read-3').fill('2.4');
  await expect(page.getByTestId('skin-avg')).toHaveText(/^2\.4\s*AU$/);
  await page.getByTestId('skin-date').fill('2025-11-12');
  for (let k = 1; k <= 5; k++) await page.getByTestId(`skin-held-${k}`).check();
  await page.getByTestId('skin-save').click();
  await expect(page.getByTestId('skin-saved')).toContainText('Saved: 2.4 AU on 12 Nov 2025.');
  // a second, with the cream item not held: kept and marked
  await fresh(page);
  await page.getByTestId('skin-date').fill('2026-12-18');
  for (const [k, r] of ['2.6', '2.4', '2.5'].entries()) await page.getByTestId(`skin-read-${k + 1}`).fill(r);
  for (const k of [1, 3, 4, 5]) await page.getByTestId(`skin-held-${k}`).check();
  await page.getByTestId('skin-save').click();
  await expect(page.getByTestId('skin-saved')).toBeVisible();
  // a third, undone: it leaves nothing behind
  await enter(page, '2026-12-19', ['4.0', '4.1', '4.2'], true);
  await page.getByTestId('skin-saved').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('skin-saved')).toContainText('Undone.');

  // Home › Body, beside the Skin check: 52 on 18 Dec 2026, 2.5 AU > 2.36: above usual
  await page.goto('/#/today/group/body');
  const card = page.getByTestId('skinage-card');
  await expect(card).toContainText('2.5');
  await expect(card).toContainText('18 Dec 2026 · above usual');
  expect(await serious(page)).toEqual([]);
  await card.click();
  await expect(page).toHaveURL(/#\/today\/skinage$/);
  await expect(page.getByTestId('skin-word')).toHaveAttribute('data-word', 'Above usual');
  await expect(page.getByTestId('skin-value')).toHaveText('2.5');
  await expect(page.getByTestId('skin-usual')).toHaveText('Usual at 52: 1.64 to 2.36 AU (average 2.00), healthy Dutch adults who never smoked');
  await expect(page.getByTestId('skin-meaning')).toHaveText('Above usual: repeat it in a year. Creams, sunscreen, coffee, smoking or weak kidneys can raise it.');
  await expect(page.getByTestId('skin-marked')).toHaveText('Taken without: no cream, sunscreen or self-tan.');
  await expect(page.getByTestId('skin-history').locator('.sk-hrow')).toHaveText([/18 Dec 2026\s*2\.5 AU\s*Above usual/, /12 Nov 2025\s*2\.4 AU\s*Above usual/]);
  await expect(page.getByTestId('skin-change')).toContainText('Up 0.1 AU: under the smallest real change (about 0.6 AU), so no change.');
  // About this reading: seven lines, What it predicts left out (Nova, 25 December)
  await expect(page.getByTestId('skin-about').locator('summary')).toHaveText(['What it is', 'Smallest real change', 'How often', 'Before a reading', 'When not to use it', 'Limits of the age table', 'Who paid for the research']);
  await expect(page.getByTestId('skinage-page')).not.toContainText('What it predicts');
  await expect(page.getByTestId('skin-band')).toContainText('51–60');
  expect(await serious(page)).toEqual([]);
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('status-skinage')).toHaveText('FRESH');
  // Markers › Values: the same reading, the same two decimals
  await page.goto('/#/markers/values');
  await expect(page.getByTestId('m-skin_af')).toContainText('Skin AGE reading');
  await expect(page.getByTestId('m-skin_af')).toContainText('2.5');
});

test('no reading yet: the card and the page say so; under 18 there is no rating', async ({ page }) => {
  await page.goto('/#/today/group/body');
  await expect(page.getByTestId('skinage-card')).toContainText('No reading yet');
  await page.goto('/#/today/skinage');
  await expect(page.getByTestId('skin-none')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00'));
  await page.goto('/#/today');
  await setAge(page, '2010-03-01');
  await enter(page, '2026-12-18', ['1.3', '1.2', '1.4'], true);
  await page.goto('/#/today/skinage');
  await expect(page.getByTestId('skin-word')).toHaveAttribute('data-word', 'Track only');
  await expect(page.getByTestId('skin-usual')).toHaveText('No rating at this age. For orientation: the study for this age found 1.14 AU on average (spread 0.14)');
  await expect(page.getByTestId('skin-meaning')).toHaveCount(0);
});

test('early signals: psyllium labelled, spermidine not yet, creatine nothing', async ({ page }) => {
  await page.goto('/#/library/ingredient/I70');
  await expect(page.getByTestId('early-pill')).toHaveText('EARLY SIGNAL');
  await expect(page.getByTestId('early-direction')).toHaveText('benefit on some markers');
  await expect(page.getByTestId('early-signal')).toContainText('It never changes the verdict: insufficient evidence.');
  await expect(page.getByTestId('early-counts')).toHaveText(/5\s*studies 2020–26\s*3\s*from 2024–26\s*2\s*trials\s*3\s*reviews/);
  await expect(page.getByTestId('early-signal').getByRole('link', { name: '32066221' })).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/32066221/');
  expect(await serious(page)).toEqual([]);
  await page.goto('/#/library/ingredient/I51');
  await expect(page.getByTestId('early-pill')).toHaveCount(0);
  await expect(page.getByTestId('early-direction')).toHaveText('Not yet');
  await expect(page.getByTestId('early-not-yet')).toHaveText('1 independent study from 2020–2026. An early signal needs 3 to 5 pointing the same way.');
  await page.goto('/#/library/ingredient/I36');
  await expect(page.getByTestId('early-not-yet')).toHaveText('No independent study from 2020–2026. An early signal needs 3 to 5 pointing the same way.');
  await page.goto('/#/library/ingredient/I01');
  await expect(page.getByTestId('ingredient-name')).toBeVisible();
  await expect(page.getByTestId('early-signal')).toHaveCount(0);
});
