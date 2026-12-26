import AxeBuilder from '@axe-core/playwright';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { LIFESTYLE_ANSWERS } from '../scripts/demo-kit';

/**
 * The glycation pack (1.10.0-alpha.72) and the Glycation Map (Phase 14, boards 173–174; 1.10.0-alpha.73), staging
 * only. For the demo person: the card in Home › Health, the map's two lines, the five stages and a stage, each number
 * the same as on the card it comes from. Nothing names a drug, alcohol or gums; no safety answer shows.
 */
const pointer = JSON.parse(readFileSync('staging-data/glycation.json', 'utf8')) as { file: string; sha256: string };
const FIXTURE = 'tests/fixtures/baseline-2/mi-demo-backup-v5.json';
const DAY = '2026-12-23';

async function axe(page: Page, where: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${where}: ${v.id}`)).toEqual([]);
}

async function restore(page: Page, answers: boolean) {
  await page.clock.setFixedTime(new Date(`${DAY}T07:30:00`));
  await page.goto('./#/today/data');
  await page.getByTestId('restore-file').setInputFiles(FIXTURE);
  await page.getByTestId('restore-confirm').click();
  await expect(page.getByText('Restored.')).toBeVisible();
  await page.evaluate(async ({ rows }) => {
    const db = await new Promise<IDBDatabase>((ok) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); });
    await new Promise<void>((ok) => {
      const t = db.transaction(['settings', 'lifestyleAnswers'], 'readwrite');
      t.objectStore('settings').put({ key: 'today.firstweek', value: { steps: false, test: false } });
      for (const r of rows) t.objectStore('lifestyleAnswers').add(r);
      t.oncomplete = () => ok();
    });
    db.close();
  }, { rows: answers ? LIFESTYLE_ANSWERS(DAY) : [] });
}

const txt = async (page: Page, id: string) => (await page.getByTestId(id).first().innerText()).replace(/\s+/g, ' ').trim();

test('the staging build serves the glycation pack unchanged', async ({ page }) => {
  await page.goto('./#/today');
  await expect(page.getByTestId('group-tiles')).toBeVisible();
  const got = await page.evaluate(async (file) => {
    const res = await fetch(`data/${file}`);
    return { status: res.status, text: await res.text() };
  }, pointer.file);
  expect(got.status).toBe(200);
  expect(createHash('sha256').update(got.text).digest('hex')).toBe(pointer.sha256);
  expect(JSON.parse(got.text).counts.methods).toBe(170);
  expect(got.text).not.toMatch(/Drug \(background\)/);
});

test('the demo person: the card, the map and a stage, each number as on its own card', async ({ page }) => {
  test.setTimeout(180_000);
  await restore(page, true);
  await page.goto('./#/today/group/health');
  await page.reload();
  const card = page.getByTestId('glycation-card');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('group-health').locator('.group__note')).toContainText('and the Glycation Map');
  // right under the Health card
  const order = await page.locator('[data-testid="health-card"], [data-testid="glycation-card"], [data-testid="bioage-card"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(order).toEqual(['health-card', 'glycation-card', 'bioage-card']);
  await expect(page.getByTestId('gm-card-28a')).toHaveText(/Blood-sugar control\s*Good/);
  await expect(page.getByTestId('gm-card-28b')).toHaveText(/AGE exposure\s*Good/);
  await expect(page.getByTestId('gm-card-look')).toHaveText('Look here first: no weak number among those entered.');
  const glucoseRow = await txt(page, 'health-glucose');
  const crpRow = await txt(page, 'health-crp');
  const bpRow = await txt(page, 'health-bp');
  await axe(page, 'Health with the map card');

  await page.getByTestId('glycation-open').click();
  await expect(page).toHaveURL(/#\/today\/glycation$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Health');
  await expect(page.getByTestId('gm-not-score')).toHaveText('This is a map, not a score: it never changes your Playbook');
  // the same HbA1c as Glucose Control's row, the same eGFR as the lab, the habits as answered
  const a1c = (await txt(page, 'gm-num-a1c')).match(/[\d.]+/)![0];
  expect(glucoseRow).toContain(a1c);
  await expect(page.getByTestId('gm-num-a1c')).toHaveText(/HbA1c\s*5\.1 %\s*Good/);
  await expect(page.getByTestId('gm-num-smoke')).toHaveText(/Tobacco\s*0 days a week\s*Good/);
  await expect(page.getByTestId('gm-num-upf')).toHaveText(/Ultra-processed food\s*15 % of energy\s*Good/);
  await expect(page.getByTestId('gm-num-uacr')).toHaveText(/Urine albumin\s*not in the app yet/);
  await expect(page.getByTestId('gm-28a-steps').locator('li')).toHaveCount(3);
  await expect(page.getByTestId('gm-28b-steps')).toContainText('Gentle, moist cooking');
  await expect(page.getByTestId('gm-food')).toContainText('Boil, steam, poach or stew the main meal');
  await expect(page.getByTestId('gm-look-text')).toHaveText('No weak number among those entered.');
  // the five stages: words and what was checked
  const words = await page.locator('[data-testid^="gm-word-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-word')));
  expect(words).toEqual(['Good', 'Good', 'Good', 'Good', 'No data', 'Good']);
  await expect(page.getByTestId('gm-tally-2')).toHaveText('64 steps checked: 3 supported, 1 promising, 2 mixed');
  await expect(page.getByTestId('gm-proved').locator('.gm-m')).toHaveCount(5);
  await expect(page.getByTestId('gm-supplements')).toHaveText('None reaches 5 independent sources; the most is 3. Many claims rest on test tubes or on trials paid by the seller.');
  await expect(page.getByTestId('gm-care')).toContainText('Pregnant or breastfeeding');
  await axe(page, 'the map');
  const mapText = await page.getByTestId('glycation-map').innerText();
  expect(mapText).not.toMatch(/\bdrugs?\b|alcohol|\bwine\b|\bgums?\b|Lifestyle Priorities|Profile Input|28a|28b/i);
  // no safety answer shows (the demo person answered No to all six)
  expect(mapText).not.toMatch(/\bYes\b/);

  // stage 5 reads the Blood Pressure card's home average: it is waiting for this week's readings, so the map is too
  await page.getByTestId('gm-stage-5').click();
  await expect(page).toHaveURL(/#\/today\/glycation\/5$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Glycation Map › Stage 5');
  expect(bpRow).toMatch(/Waiting/);
  await expect(page.getByTestId('gm-num-sbp')).toHaveText(/Blood pressure, home average\s*not enough home readings this week/);
  const crp = (await txt(page, 'gm-num-crp')).match(/[\d.]+/)![0];
  expect(crpRow).toContain(crp);
  expect((await txt(page, 'gm-stage-notshown')).replace(/^NOT SHOWN /i, '')).toBe('Cause is not proven. Failing organs, above all the kidneys, also raise AGEs.');

  await page.goto('./#/today/glycation/2');
  await expect(page.getByTestId('gm-stage-word')).toHaveAttribute('data-word', 'Good');
  await expect(page.getByTestId('gm-stage-what')).toHaveText('Kitchen: heat, time, dryness, sugar. Factory and storage. Smoke and air. The gut, which lets only part of it in.');
  await expect(page.getByTestId('gm-method-AM035')).toContainText('No tobacco');
  await expect(page.getByTestId('gm-group-cooking').locator('> .gm-m')).toHaveCount(4);
  await expect(page.getByTestId('gm-stage-supplements')).toHaveText('Nothing here is proven, and none of it is a reason to buy a product.');
  await axe(page, 'stage 2');
  await page.goto('./#/today/glycation/0');
  await expect(page.getByTestId('gm-stage-what')).not.toContainText('gum');
  await expect(page.locator('[data-testid="gm-method-AM043"]')).toHaveCount(0);
});

test('before the safety check the card points to it; Edit My Focus offers the map', async ({ page }) => {
  await restore(page, false);
  await page.goto('./#/today/group/health');
  await page.reload();
  await expect(page.getByTestId('glycation-card')).toContainText('Answer the safety check');
  await page.goto('./#/today/glycation');
  await expect(page.getByText('Answer the safety check first')).toBeVisible();
  await page.goto('./#/today/focus');
  await expect(page.getByText('Glycation Map', { exact: true })).toBeVisible();
});

test('a skin AGE reading answers stage 4: Watch above usual, Good below (1.10.0-alpha.75)', async ({ page }) => {
  await restore(page, true);
  // the demo person is 65: usual 1.85 to 2.65 AU (average 2.25)
  await page.goto('./#/markers/skinage');
  await page.getByTestId('skin-date').fill('2026-12-20');
  for (const [k, r] of ['2.8', '3.0', '2.9'].entries()) await page.getByTestId(`skin-read-${k + 1}`).fill(r);
  for (let k = 1; k <= 5; k++) await page.getByTestId(`skin-held-${k}`).check();
  await page.getByTestId('skin-save').click();
  await expect(page.getByTestId('skin-saved')).toContainText('Saved: 2.9 AU on 20 Dec 2026.');
  await page.goto('./#/today/glycation');
  await expect(page.getByTestId('gm-word-4')).toHaveAttribute('data-word', 'Watch');
  await page.goto('./#/today/glycation/4');
  await expect(page.getByTestId('gm-stage-word')).toHaveAttribute('data-word', 'Watch');
  await expect(page.getByTestId('skin-word')).toHaveAttribute('data-word', 'Above usual');
  await expect(page.getByTestId('skin-usual')).toHaveText('Usual at 65: 1.85 to 2.65 AU (average 2.25), healthy Dutch adults who never smoked');
  await expect(page.getByTestId('skin-about')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('What it predicts');
  await axe(page, 'stage 4 with a reading');
  // the same reading in Home › Body
  await page.goto('./#/today/group/body');
  await expect(page.getByTestId('skinage-card')).toContainText('2.9');
  await expect(page.getByTestId('skinage-card')).toContainText('above usual');
  // a newer reading below usual: Good
  await page.goto('./#/today');
  await page.goto('./#/markers/skinage');
  await page.getByTestId('skin-date').fill('2026-12-22');
  for (const [k, r] of ['1.6', '1.5', '1.7'].entries()) await page.getByTestId(`skin-read-${k + 1}`).fill(r);
  for (let k = 1; k <= 5; k++) await page.getByTestId(`skin-held-${k}`).check();
  await page.getByTestId('skin-save').click();
  await expect(page.getByTestId('skin-saved')).toBeVisible();
  await page.goto('./#/today/glycation');
  await expect(page.getByTestId('gm-word-4')).toHaveAttribute('data-word', 'Good');
  await page.goto('./#/today/glycation/4');
  await expect(page.getByTestId('skin-word')).toHaveAttribute('data-word', 'Below usual');
  await expect(page.getByTestId('skin-change')).toContainText('Down 1.3 AU: more than the smallest real change (about 0.6 AU).');
});
