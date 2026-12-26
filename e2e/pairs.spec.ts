import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Day pairs (design Phase 2, boards 79–81) and the two-week test (Phase 5's "Patterns and tests", boards 93, 97, 101),
 * 1.10.0-alpha.47. Synthetic mornings shaped like board 80 (made-up values): the 5 best HRV mornings followed nights
 * of 7 h 30 or more, and 1 of the other 9 did. Every screen must show the same pattern.
 */

async function axe(page: Page) {
  await page.waitForTimeout(300);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const TODAY = dayOf(0);

// 14 mornings, newest first (today first): HRV, sleep the night before in minutes. Board 80's sleep, HRV made up.
const MORNINGS: [number, number][] = [
  [72, 488], [58, 420], [70, 475], [57, 446], [68, 461], [52, 380], [60, 430],
  [54, 405], [71, 482], [59, 440], [53, 398], [69, 470], [61, 455], [55, 412]
];

interface Seed { picks?: string[]; polar?: string[]; has?: string[]; mornings?: number; test?: { cond: string; measure: string; start: string } | null; energy?: boolean; dosesOn?: string[]; jumps?: [number, number][]; older?: number }

async function seed(page: Page, s: Seed = {}) {
  await page.goto('/#/you');
  await expect(page.getByTestId('you')).toBeVisible();
  const n = s.mornings ?? 14;
  const rows = MORNINGS.slice(0, n).flatMap(([hrv, sleep], i) => [
    { metric: 'hrv_rmssd_night', value: hrv, unit: 'ms', date: dayOf(i), source: 'polar', tier: 'F' },
    { metric: 'sleep_duration', value: sleep * 60, unit: 's', date: dayOf(i), source: 'polar', tier: 'F' },
    ...(s.energy ? [{ metric: 'energy', value: hrv >= 68 ? 5 : hrv >= 60 ? 4 : 3, unit: 'score', date: dayOf(i), source: 'self', tier: 'F' }] : [])
  ]).concat(Array.from({ length: s.older ?? 0 }, (_, k) => 14 + k).flatMap((back) => [
    // older mornings: high HRV after short nights, which would change the pattern if any screen read past the last 14
    { metric: 'hrv_rmssd_night', value: 80, unit: 'ms', date: dayOf(back), source: 'polar', tier: 'F' },
    { metric: 'sleep_duration', value: 360 * 60, unit: 's', date: dayOf(back), source: 'polar', tier: 'F' }
  ])).concat((s.jumps ?? []).flatMap(([back, cm]) => [
    { metric: 'cmj_height', value: cm + 1.5, unit: 'cm', date: dayOf(back), source: 'self', tier: 'F' },
    { metric: 'cmj_height_avg', value: cm, unit: 'cm', date: dayOf(back), source: 'self', tier: 'F' }
  ]));
  await page.evaluate(async ({ s, rows }) => {
    const req = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings', 'markerLogs', 'doseLog'], 'readwrite');
      const set = t.objectStore('settings');
      set.put({ key: 'setup', value: { v: 1, picks: s.picks ?? ['athlete'], tags: {}, sports: [], polar: s.polar ?? ['volleyball'], has: s.has ?? ['watch'], matchSport: {}, science: true, at: '2026-10-01' } });
      for (const k of ['today.focus.feed', 'today.focus.workout', 'today.focus.metabolism', 'today.focus.cardio', 'today.focus.pairs']) set.put({ key: k, value: true });
      set.put({ key: 'today.focus', value: ['pairs', 'plan'] });
      if (s.test) set.put({ key: 'pairs.test', value: s.test });
      for (const r of rows) t.objectStore('markerLogs').add(r);
      // a tick on a dose that is not in today's plan: the day counts as recorded, with nothing of the plan taken
      for (const date of s.dosesOn ?? []) t.objectStore('doseLog').add({ date, ingredientId: 'I999', window: 'wake', taken: true });
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
    for (const mode of ['production', 'staging']) localStorage.setItem(`mi-${mode}-setup`, 'done');
  }, { s, rows });
  await page.reload();
  await expect(page.getByTestId('you')).toBeVisible();
}

const PATTERN = 'Your 5 best HRV mornings all followed nights of 7 h 30 or more.';

test('day pairs, what came before, and the same pattern on Today and in the Week', async ({ page }) => {
  await seed(page, { dosesOn: [dayOf(1)] });
  await page.goto('/#/today');
  const card = page.getByTestId('yesterday-today');
  await expect(card).toContainText('Yesterday → Today');
  await expect(card).toContainText('Sleep 8 h 08');
  await expect(page.getByTestId('yt-today')).toContainText('72 ms');
  await expect(page.getByTestId('yt-today')).toContainText('vs your 13-morning median');
  await expect(page.getByTestId('yt-pattern')).toContainText('nights of 7 h 30 or more came before all 5 of them');
  await axe(page);
  await page.getByTestId('yt-pairs').click();
  await expect(page).toHaveURL(/#\/today\/pairs$/);
  await expect(page.getByTestId('pairs-sub')).toHaveText('14 mornings · each morning HRV with what came before it');
  await expect(page.getByTestId('pairs-pattern')).toContainText(PATTERN);
  await expect(page.getByTestId('pairs-pattern')).toContainText('So did 1 of the other 9.');
  await expect(page.getByTestId('pairs-list').locator('li')).toHaveCount(14);
  await expect(page.getByTestId('pairs-list').locator('li[data-best="yes"]')).toHaveCount(5);
  await expect(page.getByTestId(`pair-${TODAY}`)).toHaveAttribute('data-best', 'yes');
  await expect(page.getByTestId(`pair-${TODAY}`).locator('[data-chip="sleep"]')).toHaveClass(/chip--gold/);
  // doses count only on a day with a tick: yesterday (today's row) has one, the others none
  await expect(page.getByTestId(`pair-${TODAY}`).locator('[data-chip="doses"]')).toHaveText(/^Doses 0\/\d+$/);
  await expect(page.getByTestId(`pair-${dayOf(1)}`).locator('[data-chip="doses"]')).toHaveCount(0);
  // the measures this profile has: HRV leads, energy is not checked in, jump is the volleyball quick test
  await expect(page.getByTestId('pairs-m-hrv')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('pairs-m-jump')).toBeVisible();
  await axe(page);
  await page.getByTestId('pairs-before').click();
  await expect(page).toHaveURL(/#\/today\/before$/);
  await expect(page.getByTestId('before-sub')).toHaveText('Your 5 best HRV mornings against the other 9 mornings');
  await expect(page.getByTestId('before-sleep')).toContainText('7 h 55');
  await expect(page.getByTestId('before-sleep')).toContainText('7 h 01');
  await expect(page.getByTestId('before-caveat')).toContainText('14 mornings is a small sample');
  await expect(page.getByTestId('before-age')).toBeVisible();
  await axe(page);
  // one engine: the Week shows the same line
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-pattern')).toContainText(PATTERN);
  await expect(page.getByTestId('week-pattern')).toContainText('5 of 5 · lined up, not proven');
  // and Insights' "Seen in Your Data" too (1.10.0-alpha.48): one card, the same line, no correlation figures
  await page.goto('/#/insights/cards');
  await expect(page.getByTestId('seen-pattern')).toContainText('Seen in Your Data');
  await expect(page.getByTestId('seen-pattern')).toContainText(PATTERN);
  await expect(page.getByTestId('seen-pattern')).toContainText('5 of 5 · lined up, not proven');
  await expect(page.locator('[data-testid^="pattern-"]')).toHaveCount(0);
  await expect(page.getByTestId('insights-by-domain')).not.toContainText('r = ');
  await expect(page.getByTestId('insights-by-domain')).toContainText('The pattern is the one Day pairs show');
  await axe(page);
});

test('with months of older mornings, every screen still reads the last 14 with what came before each', async ({ page }) => {
  // the older mornings carry their value only (Today stays quick with years of data); the last 14 carry it all
  await seed(page, { older: 70, dosesOn: [dayOf(1), dayOf(30)] });
  await page.goto('/#/today');
  await expect(page.getByTestId('yt-pattern')).toContainText('nights of 7 h 30 or more came before all 5 of them');
  await expect(page.getByTestId('yt-today')).toContainText('vs your 14-morning median');
  await page.goto('/#/today/pairs');
  await expect(page.getByTestId('pairs-sub')).toHaveText('14 mornings · each morning HRV with what came before it');
  await expect(page.getByTestId('pairs-pattern')).toContainText(PATTERN);
  await expect(page.getByTestId('pairs-list').locator('li')).toHaveCount(14);
  await expect(page.getByTestId(`pair-${dayOf(13)}`).locator('[data-chip="sleep"]')).toBeVisible();
  await expect(page.getByTestId(`pair-${TODAY}`).locator('[data-chip="doses"]')).toHaveText(/^Doses 0\/\d+$/);
  await page.goto('/#/today/before');
  await expect(page.getByTestId('before-sleep')).toContainText('7 h 55');
  await expect(page.getByTestId('before-sleep')).toContainText('7 h 01');
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-pattern')).toContainText(PATTERN);
  await page.goto('/#/insights/cards');
  await expect(page.getByTestId('seen-pattern')).toContainText(PATTERN);
});

test('the two-week test: started from the pattern, shown in Plan, the Week and Today, and stopped', async ({ page }) => {
  await seed(page);
  await page.goto('/#/today/before');
  await page.getByTestId('before-test').click();
  await expect(page.getByTestId('before-running')).toContainText('A test is running: Sleep 7 h 30 or more · day 1 of 14');
  await page.goto('/#/plan');
  const t = page.getByTestId('pair-test');
  await expect(t).toContainText('Your Test · Day 1 of 14');
  await expect(t).toContainText('Sleep 7 h 30 or more, two weeks');
  await expect(t).toContainText('Nothing is concluded before day 14.');
  await axe(page);
  await page.goto('/#/today/week');
  await expect(page.getByTestId('pair-test')).toContainText('Your Test · Day 1 of 14');
  await page.goto('/#/today');
  await expect(page.getByTestId('yt-test')).toHaveText('Testing: Sleep 7 h 30 or more · day 1 of 14. Nothing is concluded before day 14.');
  await page.goto('/#/plan');
  await page.getByTestId('pair-test-stop').click();
  await page.getByTestId('pair-test-stop-yes').click();
  await expect(page.getByTestId('pair-test')).toHaveCount(0);
  await page.goto('/#/today');
  await expect(page.getByTestId('yt-pattern')).toBeVisible();
});

test('after day 14 the test shows what you kept and the middle values, nothing more, until you close it', async ({ page }) => {
  await seed(page, { test: { cond: 'sleep', measure: 'hrv', start: dayOf(15) } });
  await page.goto('/#/today/pairs');
  const t = page.getByTestId('pair-test');
  await expect(t).toHaveAttribute('data-day', 'done');
  await expect(t).toContainText('Your Test · Done');
  await expect(page.getByTestId('pair-test-kept')).toContainText('Kept on 5 of the 13 days it was recorded.');
  await expect(page.getByTestId('pair-test-result')).toContainText('over 13 mornings of the test; there were no mornings before it to set beside.');
  await expect(t).not.toContainText(/worked|caused|improved|because/i);
  await axe(page);
  await page.getByTestId('pair-test-close').click();
  await expect(page.getByTestId('pair-test')).toHaveCount(0);
});

test('before 14 mornings: a count, no line, no test; energy leads without a watch', async ({ page }) => {
  await seed(page, { mornings: 9, has: [], polar: ['running'], energy: true });
  await page.goto('/#/today');
  await expect(page.getByTestId('yt-wait')).toHaveText('After 14 mornings, one line says what came before your best days: 9 of 14 so far.');
  await page.goto('/#/today/pairs');
  await expect(page.getByTestId('pairs')).toHaveAttribute('data-measure', 'energy');
  await expect(page.getByTestId('pairs-wait')).toContainText('9 of 14 so far');
  await expect(page.getByTestId('pairs-m-hrv')).toBeVisible();
  await page.goto('/#/today/before');
  await expect(page.getByTestId('before-test')).toHaveCount(0);
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-pattern')).toContainText('one line comes after 14 mornings, 9 so far');
  await page.goto('/#/insights/cards');
  await expect(page.getByTestId('seen-pattern')).toContainText('one line comes after 14 mornings, 9 so far');
});

test('dark mode: the day-pairs screens pass axe', async ({ page }) => {
  await seed(page, { test: { cond: 'sleep', measure: 'hrv', start: TODAY } });
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const at of ['/#/today', '/#/today/pairs', '/#/today/before', '/#/plan', '/#/today/week']) {
    await page.goto(at);
    await page.waitForTimeout(700);
    await axe(page);
  }
});

test('under 18 (board 115): sleep counts from 8 h, and no doses or food in the pairs', async ({ page }) => {
  await seed(page, { dosesOn: [dayOf(1)] });
  const born = new Date(); born.setFullYear(born.getFullYear() - 16); born.setDate(born.getDate() - 30);
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(born.toISOString().slice(0, 10));
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await page.goto('/#/today/pairs');
  // board 80's best nights include 7 h 41 to 7 h 55: no gold under 8 h, no sleep line; no doses chip
  await expect(page.getByTestId(`pair-${TODAY}`).locator('[data-chip="sleep"]')).toHaveClass(/chip--gold/); // 8 h 08
  await expect(page.getByTestId(`pair-${dayOf(2)}`).locator('[data-chip="sleep"]')).not.toHaveClass(/chip--gold/); // 7 h 55
  await expect(page.getByTestId(`pair-${TODAY}`).locator('[data-chip="doses"]')).toHaveCount(0);
  await expect(page.getByText('Gold chip: 8 h of sleep or more.')).toBeVisible();
  await expect(page.getByTestId('pairs-pattern')).toHaveCount(0);
  await page.goto('/#/today/before');
  await expect(page.getByTestId('before-doses')).toHaveCount(0);
  await expect(page.getByTestId('before-test')).toHaveCount(0);
});

test('jump height is a switch on test days: the average of the tries, its own mornings', async ({ page }) => {
  await seed(page, { jumps: [[0, 36.2], [3, 33.9], [7, 35.1]] });
  await page.goto('/#/today/pairs');
  await page.getByTestId('pairs-m-jump').click();
  await expect(page).toHaveURL(/#\/today\/pairs\/jump$/);
  await expect(page.getByTestId('pairs')).toHaveAttribute('data-measure', 'jump');
  await expect(page.getByTestId('pairs-sub')).toHaveText('3 mornings · each jump height with what came before it');
  await expect(page.getByTestId('pairs-list')).toContainText('average of the tries · cm');
  await expect(page.getByTestId(`pair-${TODAY}`)).toContainText('36.2');
  await expect(page.getByTestId('pairs-wait')).toContainText('3 of 14 so far');
  // the lead (HRV) still drives Today and the Week
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-pattern')).toContainText(PATTERN);
});
