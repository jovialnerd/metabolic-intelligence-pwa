import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The guided first week (design Phase 3, boards 82–85) and Do Next (board 93) with the Add sheet's next best reading
 * (board 94), 1.10.0-alpha.49. Synthetic readings only. Day 7 is the first week, not a first pattern: the pattern
 * needs 14 mornings (decided with Nova, 2026-12-20).
 */

async function axe(page: Page) {
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const yearsAgo = (y: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - y); d.setMonth(0, 15); return `${d.getFullYear()}-01-15`; };

interface Row { metric: string; value: number; unit: string; back: number; source?: string }
interface Seed { day?: number | null; picks?: string[]; polar?: string[]; has?: string[]; rows?: Row[]; birth?: string; focus?: string[]; settings?: Record<string, unknown> }

const hrv = (backs: [number, number][]): Row[] => backs.map(([back, value]) => ({ metric: 'hrv_rmssd_night', value, unit: 'ms', back, source: 'polar' }));

async function seed(page: Page, s: Seed = {}) {
  await page.goto('/#/you');
  await expect(page.getByTestId('you')).toBeVisible();
  // day n of the first week: setup finished n − 1 days ago; null: long after the first week
  const at = s.day === null ? '2026-10-01' : dayOf((s.day ?? 2) - 1);
  const rows = (s.rows ?? []).map((r) => ({ metric: r.metric, value: r.value, unit: r.unit, date: dayOf(r.back), source: r.source ?? 'self', tier: 'F' }));
  await page.evaluate(async ({ s, rows, at }) => {
    const req = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings', 'markerLogs'], 'readwrite');
      const set = t.objectStore('settings');
      set.put({ key: 'setup', value: { v: 1, picks: s.picks ?? ['athlete'], tags: {}, sports: [], polar: s.polar ?? ['volleyball'], has: s.has ?? ['watch'], matchSport: {}, science: true, at } });
      set.put({ key: 'profile', value: { birthDate: s.birth ?? '1968-05-01' } });
      for (const k of ['today.focus.feed', 'today.focus.workout', 'today.focus.metabolism', 'today.focus.cardio', 'today.focus.pairs', 'today.focus.next']) set.put({ key: k, value: true });
      set.put({ key: 'today.focus', value: s.focus ?? ['pairs', 'next', 'plan'] });
      for (const [k, v] of Object.entries(s.settings ?? {})) set.put({ key: k, value: v });
      for (const r of rows) t.objectStore('markerLogs').add(r);
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
    for (const mode of ['production', 'staging']) localStorage.setItem(`mi-${mode}-setup`, 'done');
  }, { s, rows, at });
  await page.reload();
  await expect(page.getByTestId('you')).toBeVisible();
}

test('day 2 with a watch: board 82’s list, then board 84’s age comparison, which ticks the step', async ({ page }) => {
  // the newest night is 38 ms: board 84's example, beside 41.3 at 25 and 20.7 for 55–64 (Voss 2015)
  await seed(page, { day: 2, rows: hrv([[1, 41], [0, 38]]) });
  await page.goto('/#/today');
  const card = page.getByTestId('first-week');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('day-one-hero')).toHaveCount(0);
  await expect(page.getByTestId('first-week-day')).toHaveText('Day 2 of 7');
  await expect(page.getByTestId('fw-first')).toHaveAttribute('data-done', '1');
  await expect(page.getByTestId('fw-first')).toContainText('Overnight HRV (RMSSD) → Autonomic Function & Recovery');
  await expect(page.getByTestId('fw-age')).toContainText('Your overnight HRV beside 25 and your age');
  await expect(page.getByTestId('fw-age')).toContainText('Today ›');
  await expect(page.getByTestId('fw-third')).toContainText('Your 7-day HRV starts: 3 nights in 7');
  await expect(page.getByTestId('fw-fifth')).toContainText('Your usual range builds: 2 of 14 nights');
  await expect(page.getByTestId('fw-week')).toContainText('Day pairs so far: 2 of 14 mornings toward your first pattern');
  await expect(card.locator('li')).toHaveCount(7);
  // during the first week the quick test is the list's own step, so Do Next stays out (nothing behind the capacity yet)
  await expect(page.getByTestId('do-next')).toHaveCount(0);
  await axe(page);
  await page.getByTestId('first-week-go').click();
  await expect(page).toHaveURL(/#\/today\/first\/2$/);
  await expect(page.getByTestId('first-day2-win')).toContainText('Day 2 done: your first age comparison');
  await expect(page.getByTestId('first-day2-win')).toContainText('17.3 ms above the value for 55–64, and 3.3 ms below the value at 25.');
  await expect(page.getByTestId('first-day2-bars')).toContainText('41.3');
  await expect(page.getByTestId('first-day2-bars')).toContainText('38');
  await expect(page.getByTestId('first-day2-bars')).toContainText('20.7');
  await expect(page.getByTestId('first-day2-source')).toContainText('Voss 2015');
  await expect(page.getByTestId('first-day2-cat')).toHaveAttribute('href', '#/markers/cat/25');
  await axe(page);
  await page.goto('/#/today');
  await expect(page.getByTestId('fw-age')).toHaveAttribute('data-done', '1');
  // nothing due today any more: nights only wait, the diet is day 4
  await expect(page.getByTestId('first-week-go')).toHaveCount(0);
});

test('day 1: the blueprint until the first reading; then day 1’s category page with tomorrow’s step', async ({ page }) => {
  await seed(page, { day: 1, rows: [] });
  await page.goto('/#/today');
  await expect(page.getByTestId('day-one-hero')).toBeVisible();
  await expect(page.getByTestId('first-week')).toHaveCount(0);
  await page.goto('/#/today/first/1');
  await expect(page.getByTestId('first-day1-take')).toHaveAttribute('href', '#/today/checkin');
  // the quick jump test, saved this morning
  await seed(page, { day: 1, rows: [{ metric: 'cmj_height', value: 36.5, unit: 'cm', back: 0 }, { metric: 'cmj_height_avg', value: 35, unit: 'cm', back: 0 }] });
  await page.goto('/#/today');
  await expect(page.getByTestId('first-week')).toBeVisible();
  await expect(page.getByTestId('day-one-hero')).toHaveCount(0);
  await expect(page.getByTestId('day-one-test')).toBeVisible();
  await expect(page.getByTestId('fw-first')).toContainText('Countermovement jump height → Neuromuscular Function');
  await expect(page.getByTestId('fw-age')).toContainText('1 min');
  await page.getByTestId('fw-first').locator('a').click();
  await expect(page).toHaveURL(/#\/today\/first\/1$/);
  await expect(page.getByTestId('category')).toHaveAttribute('data-cat', '22');
  await expect(page.getByTestId('first-day1-win')).toContainText('Day 1 done: your first category is filled');
  await expect(page.getByTestId('first-day1-win')).toContainText('Tomorrow your overnight HRV stands beside the values for 25 and for your age.');
  await expect(page.getByTestId('first-day1-next')).toContainText('Tomorrow · Day 2');
  await expect(page.getByTestId('first-day1-go')).toHaveAttribute('href', '#/today/first/2');
  await expect(page.getByRole('link', { name: /Home/ }).first()).toBeVisible();
  await axe(page);
});

test('without a watch: check-ins and a second quick test; day 7 shows energy mornings and how far the pattern is', async ({ page }) => {
  const energy: Row[] = [0, 1, 2, 3, 4, 5, 6].map((back) => ({ metric: 'energy', value: 2 + (back % 3), unit: 'score', back }));
  await seed(page, { day: 7, picks: ['everyday'], polar: [], has: [], rows: energy });
  await page.goto('/#/today');
  await expect(page.getByTestId('fw-third')).toContainText('Third check-in');
  await expect(page.getByTestId('fw-third')).toHaveAttribute('data-done', '1');
  await expect(page.getByTestId('fw-fifth')).toContainText('Second reading: see what moved');
  await expect(page.getByTestId('fw-week')).toContainText('7 of 14 mornings');
  await page.goto('/#/today/first/7');
  await expect(page.getByTestId('first-day7-win')).toContainText('Day 7 done: your first week');
  await expect(page.getByTestId('first-day7-win')).toContainText('7 mornings logged');
  await expect(page.getByTestId('first-day7-win')).toContainText('Your first pattern line comes after 14 mornings: 7 to go.');
  await expect(page.getByTestId('first-day7-left')).toContainText('7 of 14 mornings');
  await expect(page.getByTestId('first-day7-mornings').locator('.fcol')).toHaveCount(7);
  await expect(page.getByTestId('first-day7-watch')).toBeVisible();
  await expect(page.getByTestId('first-day7')).not.toContainText('pattern:');
  await axe(page);
  await page.goto('/#/today');
  await expect(page.getByTestId('fw-week')).toHaveAttribute('data-done', '1');
});

test('day 7 with a watch: the baselines follow the briefing’s rule, and dark mode passes axe', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await seed(page, { day: 7, rows: hrv([[0, 50], [1, 52], [2, 47], [3, 55], [4, 49]]) });
  await page.goto('/#/today/first/7');
  await expect(page.getByTestId('first-day7-baselines')).toContainText('7-day HRV');
  await expect(page.getByTestId('first-day7-baselines')).toContainText('Started');
  await expect(page.getByTestId('first-day7-baselines')).toContainText('5 of 14 nights');
  await expect(page.getByTestId('first-day7-mornings').locator('.fcol--empty')).toHaveCount(2);
  await axe(page);
  await page.goto('/#/today');
  await expect(page.getByTestId('fw-fifth')).toHaveAttribute('data-done', '1');
  await axe(page);
});

test('under 18 (board 115): six steps, no stack', async ({ page }) => {
  await seed(page, { day: 3, birth: yearsAgo(15), rows: hrv([[0, 60]]) });
  await page.goto('/#/today');
  await expect(page.getByTestId('first-week').locator('li')).toHaveCount(6);
  await expect(page.getByTestId('fw-stack')).toHaveCount(0);
});

test('a coach-only setup keeps the blueprint and has no Do Next', async ({ page }) => {
  await seed(page, { day: 3, picks: ['coach'], focus: ['explore'], rows: hrv([[0, 60]]) });
  await page.goto('/#/today');
  await expect(page.getByTestId('day-one-hero')).toBeVisible();
  await expect(page.getByTestId('first-week')).toHaveCount(0);
  await expect(page.getByTestId('do-next')).toHaveCount(0);
  await page.getByTestId('nav-add').click();
  await expect(page.getByTestId('add-checkin')).toBeFocused();
  await expect(page.getByTestId('add-next')).toHaveCount(0);
});

test('Do Next, the Add sheet and the Map name the same next best reading', async ({ page }) => {
  // after the first week, with the quick jump test saved: the Map's first node is lit
  await seed(page, { day: null, rows: [{ metric: 'cmj_height', value: 38, unit: 'cm', back: 1 }] });
  await page.goto('/#/today');
  const name = page.getByTestId('do-next-name');
  await expect(name).toHaveText('Sit-to-stand power (30-second or 5-times chair stand)'); // pack v10's marker order
  await expect(page.getByTestId('do-next-why')).toHaveText('Measures Athletic Drive directly · a home or field test · published values for your age.');
  await expect(page.getByTestId('first-week')).toHaveCount(0);
  await axe(page);
  await page.getByTestId('nav-add').click();
  await expect(page.getByTestId('add-next-name')).toHaveText('Sit-to-stand power (30-second or 5-times chair stand)'); // pack v10's marker order
  await expect(page.getByTestId('add-next')).toBeFocused();
  await expect(page.getByTestId('add-next')).toContainText('Start ›');
  // the check-in follows it
  await expect(page.getByTestId('add-checkin')).toBeVisible();
  await axe(page);
  await page.keyboard.press('Escape');
  await page.getByTestId('do-next-map').click();
  await expect(page).toHaveURL(/#\/markers\/cap\/power$/);
  await expect(page.getByTestId('next-best-name')).toHaveText('Sit-to-stand power (30-second or 5-times chair stand)'); // pack v10's marker order
  // once grip is in, all three move on together
  await seed(page, { day: null, rows: [{ metric: 'cmj_height', value: 38, unit: 'cm', back: 1 }, { metric: 'grip_strength', value: 40, unit: 'kg', back: 0 }] });
  await page.goto('/#/markers/cap/power');
  const next = (await page.getByTestId('next-best-name').textContent())!;
  expect(next).not.toBe('Grip strength');
  await page.goto('/#/today');
  await expect(page.getByTestId('do-next-name')).toHaveText(next);
  await page.getByTestId('nav-add').click();
  await expect(page.getByTestId('add-next-name')).toHaveText(next);
});

test('before anything is measured, after the first week: Do Next and Add lead with the quick test', async ({ page }) => {
  await seed(page, { day: null, rows: [] });
  await page.goto('/#/today');
  await expect(page.getByTestId('do-next')).toHaveAttribute('data-next', 'first-node');
  await expect(page.getByTestId('do-next-name')).toHaveText('Quick Jump Test');
  await expect(page.getByTestId('do-next-go')).toHaveAttribute('href', '#/today/checkin');
  await page.getByTestId('nav-add').click();
  await expect(page.getByTestId('add-next')).toHaveAttribute('data-next', 'first-node');
  await expect(page.getByTestId('add-next')).toContainText('Lights your first node on Map › Athletic Drive');
  await page.getByTestId('add-next').click();
  await expect(page).toHaveURL(/#\/today\/checkin$/);
});

test('Edit Today › Your First Week (1.10.0-alpha.66): both cards can be switched off for the week; Do Next then asks for the test', async ({ page }) => {
  await seed(page, { day: 3, rows: [] });
  await page.goto('/#/today');
  await expect(page.getByTestId('first-week')).toBeVisible();
  await expect(page.getByTestId('day-one-test')).toContainText('Quick Jump Test');
  await page.goto('/#/today/focus');
  const group = page.getByTestId('edit-first-week');
  await expect(group).toContainText('Your First Week');
  await expect(group).toContainText('day 3 of 7');
  await expect(page.getByTestId('first-week-test')).toHaveAccessibleName('Quick Jump Test');
  await page.getByTestId('first-week-test').click();
  await expect(page.getByTestId('first-week-test')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('focus-confirm').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByTestId('first-week')).toBeVisible();
  await expect(page.getByTestId('day-one-test')).toHaveCount(0);
  // with its card off, Do Next leads with the quick test, as after the week
  await expect(page.getByTestId('do-next-name')).toHaveText('Quick Jump Test');
  await page.goto('/#/today/focus');
  await page.getByTestId('first-week-steps').click();
  await page.getByTestId('focus-confirm').click();
  await expect(page.getByTestId('day-one')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('top-three')).toBeVisible();
  await expect(page.getByTestId('day-one')).toHaveCount(0);
});

test('after the week the group goes from Edit Today, and You › Your First Week keeps the steps and the week', async ({ page }) => {
  await seed(page, { day: null, rows: hrv([[1, 41], [0, 38]]) });
  await page.goto('/#/today/focus');
  await expect(page.getByTestId('edit-morning')).toBeVisible();
  await expect(page.getByTestId('edit-first-week')).toHaveCount(0);
  await page.goto('/#/you');
  const row = page.getByTestId('first-week-row');
  await expect(row).toContainText('The seven first steps and the week in short');
  await row.click();
  await expect(page).toHaveURL(/#\/today\/first$/);
  await expect(page.getByTestId('first-list')).toBeVisible();
});

test('during the week the You row says which day it is; a coach-only setup has no row', async ({ page }) => {
  await seed(page, { day: 4 });
  await page.goto('/#/you');
  await expect(page.getByTestId('first-week-row')).toContainText('Day 4 of 7: the steps and the week so far');
  await seed(page, { day: 4, picks: ['coach'] });
  await page.goto('/#/you');
  await expect(page.getByTestId('layout-row')).toBeVisible();
  await expect(page.getByTestId('first-week-row')).toHaveCount(0);
});
