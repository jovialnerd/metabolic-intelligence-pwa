import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The Playbook (boards 139–145, 1.10.0-alpha.61): staging builds only (the lifestyle pack ships there). A fresh install
 * with a birth date: the safety check first, then the ranking, one action with its food and supplement rules and its
 * rating, the goals, the monthly habits check and check-in in Inbox, and Today's Priorities in My Focus.
 */
const pad = (n: number) => String(n).padStart(2, '0');
const d = new Date();
const TODAY = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const go = (page: Page, hash: string) => page.goto(`./#${hash}`);

async function seed(page: Page, settings: [string, unknown][]) {
  await go(page, '/you');
  await expect(page.getByTestId('you')).toBeVisible();
  await page.evaluate(async (rows) => {
    const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings'], 'readwrite');
      for (const [key, value] of rows) t.objectStore('settings').put({ key, value });
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
  }, settings);
  await page.reload();
}

/** A choice drawn as a pill: tap its label, as a person does. */
const pick = (page: Page, id: string) => page.locator('label', { has: page.getByTestId(id) }).click();

async function axe(page: Page, where: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${where}: ${v.id}`)).toEqual([]);
}

test('the Playbook: safety check first, then the ranking, one action, its pairings and its rating', async ({ page }) => {
  await seed(page, [['profile', { birthDate: '1961-05-04', sex: 'female' }]]);
  // 1.10.0-alpha.70: the Playbook is Home › Playbook's (it left Plan's switch)
  await go(page, '/today/group/playbook');
  await expect(page.getByTestId('group-link-playbook')).toBeVisible();
  await page.getByTestId('group-link-playbook').click();
  await expect(page.getByTestId('pb-safety-first')).toBeVisible();
  await page.getByTestId('pb-safety-go').click();
  for (const k of ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin']) await pick(page, `pb-safety-${k}-No`);
  await axe(page, 'safety check');
  await page.getByTestId('pb-safety-save').click();
  await expect(page.getByTestId('pb-safety-saved')).toBeVisible();
  await page.getByRole('link', { name: /Open your Playbook/ }).click();

  await expect(page.getByTestId('pb-head')).toContainText('Your Playbook');
  await expect(page.getByTestId('pb-goals')).toContainText('of up to');
  // until the expert review (1.10.0-alpha.63): who made the grades
  await expect(page.getByTestId('pb-ai')).toHaveText('The lifestyle grades were made and rechecked by AI agents from published studies. No human expert has reviewed them yet.');
  const top = page.getByTestId('pb-top').locator('.pbrow');
  await expect(top).toHaveCount(6);
  await expect(top.first()).toContainText('Resistance training');
  await expect(page.locator('main')).not.toContainText(/alcohol/i);
  await page.getByTestId('pb-all').click();
  expect(await page.getByTestId('pb-top').locator('.pbrow').count()).toBeGreaterThan(6);
  await expect(page.getByTestId('pb-aim-list').locator('li').first()).toBeVisible();
  await axe(page, 'playbook');

  await top.first().click();
  await expect(page.getByTestId('pb-action-name')).toHaveText('Resistance training');
  await expect(page.getByTestId('pb-action-ai')).toContainText('No human expert has reviewed them yet.');
  await expect(page.getByTestId('pb-target')).toContainText('2');
  await expect(page.getByTestId('pb-adapt')).toContainText(/balance/i);
  // phase 3: the workbook's rules for recommended or stacked items (whey is in the core stack)
  await expect(page.getByTestId('pb-pairs')).toContainText('Whey Protein Isolate');
  await page.getByTestId('pb-star-4').click();
  await expect(page.getByTestId('pb-rate-saved')).toContainText('Kept on this phone only');
  await expect(page.getByTestId('pb-star-4')).toHaveAttribute('aria-pressed', 'true');
  await axe(page, 'action');
  await page.reload();
  await expect(page.getByTestId('pb-star-4')).toHaveAttribute('aria-pressed', 'true');
});

test('goals, the monthly habits check and check-in, and the reminder in Inbox', async ({ page }) => {
  const no = ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin'];
  await seed(page, [['profile', { birthDate: '1961-05-04', sex: 'male' }]]);
  await page.evaluate(async ({ keys, today }) => {
    const db = await new Promise<IDBDatabase>((ok, fail) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
    await new Promise<void>((ok) => { const t = db.transaction(['lifestyleAnswers'], 'readwrite'); for (const key of keys) t.objectStore('lifestyleAnswers').add({ key, value: 'No', date: today }); t.oncomplete = () => ok(); });
    db.close();
  }, { keys: no, today: TODAY });
  await go(page, '/inbox');
  await expect(page.getByTestId('inbox')).toContainText('Your monthly Playbook questions');

  await go(page, '/you/goals');
  await page.getByRole('button', { name: 'Endurance' }).click();
  await page.getByTestId('pb-goals-save').click();
  await go(page, '/plan/playbook');
  await expect(page.getByTestId('pb-goals')).toContainText('Endurance');

  await go(page, '/inbox/habits');
  await page.getByTestId('pb-h-daylight-more').click();
  await pick(page, 'pb-h-upf-15');
  await page.getByTestId('pb-h-veg-more').click();
  await axe(page, 'habits');
  await page.getByTestId('pb-habits-save').click();
  await expect(page.getByText('Saved. Your Playbook updates with it.')).toBeVisible();

  await go(page, '/inbox/checkin');
  for (const k of ['p1', 'p2', 'g1', 'g2']) await pick(page, `pb-c-${k}-0`);
  await pick(page, 'pb-c-l-3');
  await axe(page, 'check-in');
  await page.getByTestId('pb-checkin-save').click();
  await expect(page.getByTestId('pb-checkin')).toContainText('No score is shown');
  await go(page, '/inbox');
  await expect(page.getByTestId('inbox')).not.toContainText('Playbook questions');
});

test('Today’s Priorities in My Focus; Calm mode hides it', async ({ page }) => {
  await seed(page, [
    ['profile', { birthDate: '1961-05-04', sex: 'female' }],
    ['today.focus', ['priorities', 'week']], ['today.focus.feed', true], ['today.focus.workout', true], ['today.focus.metabolism', true], ['today.focus.cardio', true], ['today.focus.pairs', true], ['today.focus.next', true]
  ]);
  await page.evaluate(async (today) => {
    const db = await new Promise<IDBDatabase>((ok, fail) => { const q = indexedDB.open('mi-staging-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
    await new Promise<void>((ok) => { const t = db.transaction(['lifestyleAnswers'], 'readwrite'); for (const key of ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin']) t.objectStore('lifestyleAnswers').add({ key, value: 'No', date: today }); t.oncomplete = () => ok(); });
    db.close();
  }, TODAY);
  await go(page, '/today');
  const card = page.getByTestId('focus-priorities');
  await expect(card).toBeVisible();
  await expect(card.locator('.pbline')).toHaveCount(3);
  await page.evaluate(() => localStorage.setItem('mi-staging-calm', 'true'));
  await page.reload();
  await expect(page.getByTestId('focus-priorities')).toHaveCount(0);
});
