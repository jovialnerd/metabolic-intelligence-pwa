import { expect, test, type Page } from '@playwright/test';

/** The Weekly review opens on last week on a Monday (by design); these checks are about this week. */
async function openReviewThisWeek(page: Page): Promise<void> {
  await page.goto('/#/insights');
  const next = page.getByTestId('week-next');
  await expect(next).toBeVisible();
  if (await next.isEnabled()) await next.click();
}


/**
 * Cross-screen regression: one change, every screen that shows it. Run with every data-related release.
 * Today (pill, plan line, plan card) · Train (Week grid, Match day) · Stack › Timing · Insights.
 */

const isoToday = (page: Page) => page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
const weekday = (page: Page) => page.evaluate(() => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!);
const inDays = (page: Page, n: number) => page.evaluate((k) => {
  const d = new Date();
  d.setDate(d.getDate() + k);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, n);

async function todayAs(page: Page, type: 'training' | 'match' | 'rest') {
  await page.goto('/#/today'); // a fresh Plan tab each time (a hash change alone keeps the open panel)
  await page.getByTestId('nav-plan').click();
  const plan = page.getByTestId('day-plan');
  await plan.getByTestId('change-day').click();
  await plan.getByTestId(`day-${type}`).click();
  await expect(plan.getByRole('heading', { level: 2 })).toContainText(type === 'training' ? 'Built Around Your' : type === 'match' ? 'Timed From Your' : 'Meals');
}

async function expectTodayMatch(page: Page, serve: string) {
  await page.goto('/#/plan');
  const plan = page.getByTestId('day-plan');
  await expect(plan.getByRole('heading', { level: 2 })).toHaveText(`Timed From Your ${serve} First Serve`);
  await expect(plan).toContainText(`First serve ${serve}`);
  await page.goto('/');
  await expect(page.getByTestId('focus-plan')).toContainText('Match Day Plan');
  await expect(page.getByTestId('focus-plan')).toContainText(`First serve ${serve}`);
  // ends on the Briefing tab, where the plan line is (inside the briefing since 1.10.0-alpha.37)
  await page.goto('/#/today/readiness');
  await expect(page.getByTestId('briefing')).toContainText('Game prep');
  await expect(page.getByTestId('plan-line')).toContainText(`Match day · first serve ${serve}`);
}

test('match set on Today, first serve changed in Train › Match day: Today, Week, Timing all follow', async ({ page }) => {
  await todayAs(page, 'match');
  await expectTodayMatch(page, '10:00');
  // Train › Match day opens on today's match
  await page.goto('/#/train/match');
  const today = await isoToday(page);
  await expect(page.getByTestId(`matchday-${today}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('match-date')).toHaveValue(today);
  await expect(page.getByTestId('first-serve')).toHaveValue('10:00');
  await expect(page.getByTestId('match-today-note')).toBeVisible();
  await page.getByTestId('first-serve').fill('18:00');
  await page.getByTestId('match-save').click();
  await expect(page.getByTestId('match-save')).toHaveText('Saved');
  await expect(page.getByTestId(`matchday-${today}`)).toContainText('Today · 18:00');
  await expectTodayMatch(page, '18:00');
  // Train › Week: today is a match day; Stack › Timing: the same match
  await page.goto('/#/train');
  await expect(page.locator('.weekgrid__day.is-today')).toContainText('Match');
  await page.goto('/#/stack/timing');
  await expect(page.getByTestId('your-day')).toContainText('Today, first serve 18:00');
  await page.getByTestId('timing-types').click();
  await expect(page.getByTestId('by-day-type')).toContainText('a 18:00 first serve');
});

test('first serve changed on Today: Train › Match day shows it', async ({ page }) => {
  await todayAs(page, 'match');
  const plan = page.getByTestId('day-plan');
  await plan.getByTestId('today-serve').fill('17:00');
  await expect(plan.getByRole('heading', { level: 2 })).toHaveText('Timed From Your 17:00 First Serve');
  await page.goto('/#/train/match');
  await expect(page.getByTestId('first-serve')).toHaveValue('17:00');
  await expect(page.getByTestId('match-plan')).toContainText('Timed From Your 17:00 First Serve');
});

test('a second match day: Today keeps today’s, the plan line names the next one; removing it clears it everywhere', async ({ page }) => {
  await todayAs(page, 'match');
  await page.goto('/#/train/match');
  const in2 = await inDays(page, 2);
  await page.getByTestId('matchday-new').click();
  await page.getByTestId('match-date').fill(in2);
  await page.getByTestId('first-serve').fill('09:00');
  await page.getByTestId('match-save').click();
  await expect(page.getByTestId(`matchday-${in2}`)).toContainText('09:00');
  await expectTodayMatch(page, '10:00');
  await expect(page.getByTestId('plan-line')).toContainText('first serve 09:00');
  await page.goto('/#/train/match');
  await page.getByTestId(`matchday-${in2}`).click();
  await page.getByTestId('match-remove').click();
  await expect(page.getByTestId(`matchday-${in2}`)).toHaveCount(0);
  await page.goto('/#/today/readiness');
  await expect(page.getByTestId('plan-line')).not.toContainText('Next match');
});

test('Rest from Today removes today’s match everywhere; the usual week again restores the week', async ({ page }) => {
  await page.goto('/#/train');
  const wd = await weekday(page);
  await page.getByTestId(`type-${wd}-training`).click();
  await todayAs(page, 'match');
  await todayAs(page, 'rest');
  await expect(page.getByTestId('day-plan')).toContainText('Rest Day Plan');
  await page.goto('/#/today/readiness'); // the day plan is Plan › Day since 1.10.0-alpha.30
  await expect(page.getByTestId('plan-line')).toContainText('Rest day');
  await page.goto('/#/train/match');
  await expect(page.getByTestId(`matchday-${await isoToday(page)}`)).toHaveCount(0);
  await page.goto('/#/train');
  await expect(page.locator('.weekgrid__day.is-today')).toContainText('Rest');
  await page.goto('/#/plan');
  const plan = page.getByTestId('day-plan');
  await plan.getByTestId('change-day').click();
  await plan.getByTestId('day-usual').click();
  await expect(plan).toContainText('Training Day Plan');
  await expect(plan.getByRole('heading', { level: 2 })).toContainText('Built Around Your 17:30 Session');
});

test('a usual-week match day: Today uses 10:00 until Train › Match day sets a first serve', async ({ page }) => {
  await page.goto('/#/train');
  const wd = await weekday(page);
  await page.getByTestId(`type-${wd}-match`).click();
  await expectTodayMatch(page, '10:00');
  await page.goto('/#/train/match');
  const today = await isoToday(page);
  await expect(page.getByTestId(`matchday-${today}`)).toContainText('(usual week)');
  await page.getByTestId('first-serve').fill('12:30');
  await page.getByTestId('match-save').click();
  await expect(page.getByTestId(`matchday-${today}`)).toContainText('Today · 12:30');
  await expectTodayMatch(page, '12:30');
});

test('session time, weight and a per-day-type choice reach Today and Train', async ({ page }) => {
  await page.goto('/#/train');
  const wd = await weekday(page);
  await page.getByTestId(`type-${wd}-training`).click();
  await page.getByTestId(`session-${wd}`).fill('08:00');
  await page.goto('/#/stack/timing');
  await expect(page.getByTestId('your-day')).toContainText(/08:00/);
  // weight: protein in grams on Today and in Train › Match day
  await page.goto('/#/markers/profile/body');
  await page.getByTestId('in-weight').fill('80');
  await page.getByTestId('entry-save').click();
  await expect(page.getByTestId('entry-saved')).toBeVisible();
  await page.goto('/#/plan');
  const plan = page.getByTestId('day-plan');
  await expect(plan.getByRole('heading', { level: 2 })).toHaveText('Built Around Your 08:00 Session');
  await expect(plan).toContainText('Protein ≈ 112–160 g today');
  await page.goto('/#/train/match');
  await expect(page.getByTestId('match-plan')).toContainText('Protein ≈ 112–160 g today');
  // a choice for training days moves the item on Today
  await page.goto('/#/stack/timing');
  await page.getByTestId('timing-types').click();
  await page.getByTestId('when-training-I07').selectOption('breakfast');
  await expect(page.getByTestId('overrides-reset')).toContainText('1 change');
  await page.goto('/#/plan');
  const breakfast = page.getByTestId('day-plan').locator('details.window', { has: page.locator('summary', { hasText: 'Breakfast' }) }).first();
  if (!(await breakfast.evaluate((d) => (d as HTMLDetailsElement).open))) await breakfast.locator('summary').first().click();
  await expect(breakfast).toContainText('Magnesium Glycinate');
});

test('a match next week shows in the Weekly review’s next-week line', async ({ page }) => {
  await page.goto('/#/train/match');
  const monday = await page.evaluate(() => (new Date().getDay() + 6) % 7);
  const n = 7 - monday + 5; // Saturday next week
  const date = await inDays(page, n);
  await page.getByTestId('match-date').fill(date);
  await page.getByTestId('first-serve').fill('11:00');
  await page.getByTestId('match-save').click();
  await expect(page.getByTestId('match-save')).toHaveText('Saved');
  await expect(page.getByTestId(`matchday-${date}`)).toContainText('11:00');
  const label = await page.evaluate((d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), date);
  await openReviewThisWeek(page);
  await expect(page.locator('main')).toContainText(`match ${label}`);
});

test('upgrade from v1.6.0: a match set on Today and the saved match both show, and Today and Train agree', async ({ page }) => {
  await page.goto('/#/plan');
  await expect(page.getByTestId('day-plan')).toBeVisible();
  const today = await isoToday(page);
  const in2 = await inDays(page, 2);
  // v1.6.0 kept a match set on Today in the day change, and Train's one match apart
  await page.evaluate(async ([t, d2]) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('mi-personal');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res) => {
      const tx = db.transaction('settings', 'readwrite');
      const s = tx.objectStore('settings');
      s.put({ key: 'plan.dayFor', value: { date: t, type: 'match', firstServe: '10:00' } });
      s.put({ key: 'train.match', value: { date: d2, firstServe: '18:00' } });
      s.delete('train.matches');
      tx.oncomplete = res;
    });
    db.close();
  }, [today, in2]);
  await page.reload();
  await expectTodayMatch(page, '10:00');
  await expect(page.getByTestId('plan-line')).toContainText('first serve 18:00');
  await page.goto('/#/train/match');
  await expect(page.getByTestId(`matchday-${today}`)).toContainText('Today · 10:00');
  await expect(page.getByTestId(`matchday-${in2}`)).toContainText('18:00');
  await page.getByTestId('first-serve').fill('18:00');
  await page.getByTestId('match-save').click();
  await expect(page.getByTestId('match-save')).toHaveText('Saved');
  await expectTodayMatch(page, '18:00');
});
