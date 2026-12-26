import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** After a Continue: the next step's button is enabled, or the last step's Start is there (a first install may still be writing the data pack). */
const settled = (page: Page) => page.waitForFunction(() => !!document.querySelector('[data-testid=ob-start]') || !document.querySelector('[data-testid=ob-continue]')?.hasAttribute('disabled'));


/**
 * Corner cases of alpha.45 that its own tests did not cover (board audit, 2026-12-20): dark mode, wide screens,
 * offline, a goal change, and the links that name a tab now that a bare address opens on the profile's tab.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const d = new Date();
const TODAY = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

interface Profile { picks: string[]; polar?: string[]; has?: string[]; focus?: string[] }

async function setUp(page: Page, p: Profile, readings: { metric: string; value: number; unit: string }[] = []) {
  await page.goto('/#/you');
  await expect(page.getByTestId('you')).toBeVisible();
  await page.evaluate(async ({ p, readings, today }) => {
    const req = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
    const setup = { v: 1, picks: p.picks, tags: {}, sports: [], polar: p.polar ?? [], has: p.has ?? [], matchSport: {}, science: true, at: today };
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings', 'markerLogs'], 'readwrite');
      t.objectStore('settings').put({ key: 'setup', value: setup });
      if (p.focus) for (const [key, value] of [['today.focus', p.focus], ['today.focus.feed', true], ['today.focus.workout', true], ['today.focus.metabolism', true], ['today.focus.cardio', true]] as const) t.objectStore('settings').put({ key, value });
      for (const r of readings) t.objectStore('markerLogs').add({ ...r, date: today, source: 'manual', tier: 'F' });
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
    for (const mode of ['production', 'staging']) localStorage.setItem(`mi-${mode}-setup`, 'done');
  }, { p, readings, today: TODAY });
  await page.reload();
  await expect(page.getByTestId('you')).toBeVisible();
}

async function axeDark(page: Page, where: string) {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${where}: ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  await page.emulateMedia({ colorScheme: 'light' });
}

const current = (page: Page, nav: string) => page.getByRole('navigation', { name: nav }).locator('[aria-current="page"]');

test('dark mode: the new screens pass axe', async ({ page }) => {
  await setUp(page, { picks: ['athlete'], polar: ['volleyball'], has: ['watch'] }, [{ metric: 'sts_30s', value: 18, unit: 'stands' }]);
  for (const at of ['/#/markers', '/#/library', '/#/library/evidence', '/#/library/biology', '/#/library/categories', '/#/you/opens']) {
    await page.goto(at);
    await page.waitForTimeout(600);
    await axeDark(page, at);
  }
  await setUp(page, { picks: ['coach'], focus: ['explore'] });
  for (const at of ['/#/today', '/#/today/explore', '/#/today/see', '/#/today/see/court']) {
    await page.goto(at);
    await page.waitForTimeout(600);
    await axeDark(page, at);
  }
});

test('a wide screen: the new screens keep inside the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await setUp(page, { picks: ['coach'], focus: ['explore'] });
  for (const at of ['/#/today/explore', '/#/today/see/runner', '/#/you/opens', '/#/library/categories']) {
    await page.goto(at);
    await page.waitForTimeout(600);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, at).toBeLessThanOrEqual(0);
  }
});

test('offline: an athlete opens Training on Power after the first visit', async ({ page, context }) => {
  await setUp(page, { picks: ['athlete'], polar: ['volleyball'] });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.goto('/#/train');
  await expect(current(page, 'Training sections')).toHaveText(/Power|RFD/);
  await context.setOffline(false);
});

test('changing the main goal moves the openings at once, without a reload', async ({ page }) => {
  await setUp(page, { picks: ['athlete'], polar: ['running'] });
  await page.goto('/#/train');
  await expect(current(page, 'Training sections')).toHaveText('Workouts');
  // Change in You: onboarding again, Biomarkers as the only pick
  await page.goto('/#/you');
  await page.getByTestId('setup-change-settings').click();
  await page.getByTestId('ob-pick-athlete').click();
  await page.getByTestId('ob-pick-longevity').click();
  for (let i = 0; i < 6; i++) {
    if (await page.getByTestId('ob-start').isVisible()) { await page.getByTestId('ob-start').click(); break; }
    await page.getByTestId('ob-continue').click();
    await settled(page);
  }
  await page.goto('/#/train');
  await expect(current(page, 'Training sections')).toHaveText('Recovery');
  await page.goto('/#/library');
  await expect(current(page, 'Library sections')).toHaveText('Evidence map');
});

// Audit finding 1 (fixed in alpha.46): a link that means a tab names it, so it lands there for every profile, even
// those whose Stack or Training opens elsewhere. tests/unit/links.test.ts guards every other link in the source.
test('links that mean a tab land on that tab for every profile', async ({ page }) => {
  await setUp(page, { picks: ['longevity'], polar: ['walking'], has: ['labs'] });
  // Add › Your stack: "Change a dose or an item" is the Builder
  await page.goto('/#/today');
  await page.getByTestId('nav-add').click();
  await page.getByTestId('add-dose').click();
  await expect(page).toHaveURL(/#\/stack\/builder$/);
  await expect(current(page, 'Stack sections'), 'Add › Your stack').toHaveText('Builder');
  // Inputs › Supplements: entered in the Builder
  await page.goto('/#/markers/inputs');
  await page.locator('a[href="#/stack/builder"]').first().click();
  await expect(current(page, 'Stack sections'), 'Inputs › Supplements').toHaveText('Builder');
  // Insights › where the old pillars live: Training Protocol is the Week, Superfoods the Builder, Item Explorer the ingredients
  for (const [name, nav, tab] of [['Training Protocol', 'Training sections', 'Week'], ['Superfoods & Supps', 'Stack sections', 'Builder'], ['Item Explorer', 'Library sections', 'Ingredients']] as const) {
    await page.goto('/#/insights');
    await page.getByTestId('pillars').locator('summary').click();
    await page.getByTestId('pillars').getByRole('link', { name: new RegExp(name) }).click();
    await expect(current(page, nav), `Insights › ${name}`).toHaveText(tab);
  }
});

test('an athlete’s training-day line on Today opens the Week, not Power', async ({ page }) => {
  await setUp(page, { picks: ['athlete'], polar: ['volleyball'], focus: ['plan'] });
  const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!;
  await page.goto('/#/train/week');
  await page.getByTestId(`type-${wd}-training`).click();
  await page.goto('/#/today');
  await page.getByTestId('plan-line').click();
  await expect(page).toHaveURL(/#\/train\/week$/);
  await expect(current(page, 'Training sections')).toHaveText('Week');
});

// Audit finding 2 (fixed in alpha.46): the hero styles load with every screen that shows them, so a fresh start on
// the Map or the check-in, after the first week, still shows the hero card and the large Save button.
test('a fresh start straight on the Map or the check-in keeps the hero look', async ({ page }) => {
  await setUp(page, { picks: ['athlete'], polar: ['volleyball'] }, [{ metric: 'sts_30s', value: 18, unit: 'stands' }]);
  await page.evaluate(async () => {
    const req = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((ok) => { req.onsuccess = () => ok(req.result); });
    await new Promise<void>((ok) => {
      const t = db.transaction('settings', 'readwrite');
      const st = t.objectStore('settings');
      const g = st.get('setup');
      g.onsuccess = () => { st.put({ key: 'setup', value: { ...g.result.value, at: '2026-10-01' } }); };
      t.oncomplete = () => ok();
    });
    db.close();
  });
  await page.goto('/#/markers');
  await page.reload();
  const card = page.getByTestId('next-best');
  await expect(card).toBeVisible();
  // the hero look since 1.10.0-alpha.67 (Phase 11): no top line or wash; the head's icon in the profile's colour (athlete)
  await expect.poll(() => card.locator('.fcard__title svg').first().evaluate((e) => getComputedStyle(e).color)).toBe('rgb(232, 105, 63)');
  expect(await card.evaluate((e) => getComputedStyle(e).borderTopColor)).toBe('rgba(0, 0, 0, 0)');
  await page.goto('/#/today/checkin');
  await page.reload();
  const save = page.getByTestId('checkin-save');
  await expect(save).toBeVisible();
  await expect.poll(() => save.evaluate((e) => getComputedStyle(e).minHeight)).toBe('52px');
});
