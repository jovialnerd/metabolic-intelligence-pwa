import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Navigation build 2 (Phase 5, 1.10.0-alpha.42; boards 93, 97, 103, 104, 108 and 112): one header on Today and Plan
 * (your picture, the title, the bell), Today as one feed with Today | Week | Month, Why this status and the guardrail
 * as screens one level down, and the where-things-moved card once more for a phone that saw build 1's.
 */

async function axe(page: Page) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('one header on Today and on Plan’s Day, Training and Stack: your picture opens You, the bell opens Inbox', async ({ page }) => {
  // 1.10.0-alpha.70: Home, and the Stack is Home › Nutrition's, with the header one level down (below)
  for (const [hash, title] of [['#/today', 'Home'], ['#/plan', 'Plan'], ['#/train', 'Plan']] as const) {
    await page.goto(`/${hash}`);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(page.getByTestId('avatar')).toHaveAttribute('href', '#/you');
    await expect(page.getByTestId('bell')).toHaveAttribute('href', '#/inbox');
    await expect(page.getByTestId('review-head')).toHaveCount(0);
  }
  await expect(page.getByTestId('plan-switch').getByRole('link')).toHaveText(['Day', 'Training']);
  await page.goto('/#/stack');
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Nutrition › Your Stack');
  await expect(page.getByTestId('sub-back')).toHaveAttribute('href', '#/today/group/nutrition');
  await page.goto('/#/plan');
  await page.getByTestId('bell').click();
  await expect(page).toHaveURL(/#\/inbox$/);
  await page.goto('/#/plan');
  await page.getByTestId('avatar').click();
  await expect(page).toHaveURL(/#\/you$/);
  await page.goto('/#/today');
  await axe(page);
  await page.goto('/#/plan');
  await axe(page);
});

test('the guardrail screen says so when there is none, and Why this status keeps its way back', async ({ page }) => {
  await page.goto('/#/today/guardrail');
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Briefing › Guardrail');
  await expect(page.getByTestId('guardrail-h1')).toHaveText('No Guardrail Today');
  await page.goto('/#/today/readiness');
  await expect(page.getByTestId('why-h1')).toHaveText('No Status Yet');
  await expect(page.getByTestId('briefing')).toBeVisible(); // before a check-in it carries the briefing and its button
  await axe(page);
  await page.getByTestId('sub-back').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('tab-focus')).toHaveAttribute('aria-current', 'page');
});

test('a phone that dismissed build 1’s card sees it once more, with Today’s moves', async ({ page }) => {
  await page.goto('/#/today/checkin');
  await page.getByTestId('in-hrv_rmssd_night').fill('50');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toBeVisible();
  // as if build 1's card had been dismissed on this phone
  await page.evaluate(async () => {
    const req = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
    const store = [...db.objectStoreNames].find((n) => n === 'settings')!;
    await new Promise<void>((ok, no) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).put({ key: 'nav.movedSeen', value: true }); t.oncomplete = () => ok(); t.onerror = () => no(t.error); });
    db.close();
  });
  await page.goto('/');
  await page.getByTestId('for-you-open').click(); // one-time cards behind one line since 1.10.0-alpha.64
  const card = page.getByTestId('moved-card');
  await expect(card).toContainText('Today’s row of tiles');
  await expect(card).toContainText('One feed, with Today, Week and Month at the top.');
  await expect(card).toContainText('Why this status, on the briefing.');
  await expect(card).toContainText('Weekly review');
  await page.getByTestId('moved-ok').click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('today-switch')).toBeVisible();
  await expect(card).toHaveCount(0);
});
