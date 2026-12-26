import { expect, test, type Page } from '@playwright/test';
import { METABOLIC_HTML } from '../tests/unit/import-fixtures';

const today = (page: Page) => page.evaluate(() => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!);

async function setToday(page: Page, type: 'training' | 'match' | 'rest') {
  await page.goto('/#/today'); // a fresh Plan tab each time (a hash change alone keeps the open panel)
  await page.getByTestId('nav-plan').click();
  const plan = page.getByTestId('day-plan');
  await plan.getByTestId('change-day').click();
  await plan.getByTestId(`day-${type}`).click();
  await expect(plan.getByRole('heading', { level: 2 })).toContainText(type === 'training' ? 'Built Around Your' : type === 'match' ? 'Timed From Your' : 'Meals');
  await expect(plan).toContainText(type === 'match' ? 'Match Day Plan' : type === 'training' ? 'Training Day Plan · Changed for Today' : 'Rest Day Plan · Changed for Today');
}

test('day plan: no day type yet shows a rest-day plan and says so', async ({ page }) => {
  await page.goto('/#/plan');
  const plan = page.getByTestId('day-plan');
  await expect(plan).toContainText('No day type for today yet');
  await expect(plan.getByTestId('not-today')).toContainText('Caffeine 200 mg');
  await expect(plan.getByTestId('not-today')).toContainText('Beetroot Powder 15 g'); // pack v10: 15 g a day
});

test('day plan: training day follows the session time set in Train › Week', async ({ page }) => {
  await page.goto('/#/train');
  const wd = await today(page);
  await page.getByTestId(`type-${wd}-training`).click();
  await page.getByTestId(`session-${wd}`).fill('08:00');
  await page.goto('/#/stack/timing');
  await expect(page.getByTestId('your-day')).toContainText(/08:00/);
  await page.goto('/#/plan');
  const plan = page.getByTestId('day-plan');
  await expect(plan.getByRole('heading', { level: 2 })).toHaveText('Built Around Your 08:00 Session');
  await expect(plan).toContainText('Session 08:00 · 90 min');
  await expect(plan.getByTestId('not-today')).toHaveCount(0); // 07:00 caffeine is far from bedtime
  // an evening session: caffeine falls within 8 h of bedtime
  await page.goto('/#/train');
  await page.getByTestId(`session-${wd}`).fill('17:30');
  await page.goto('/#/stack/timing');
  await expect(page.getByTestId('your-day')).toContainText(/17:30/);
  await page.goto('/#/plan');
  await expect(plan.getByTestId('not-today')).toContainText('within 8 h of your 22:30 bedtime');
  await expect(plan).toContainText('Recovery dinner');
});

test('day plan: change today to a match day; Train › Match day shows the same plan', async ({ page }) => {
  await setToday(page, 'match');
  const plan = page.getByTestId('day-plan');
  await expect(plan).toContainText('Timed From Your 10:00 First Serve');
  await expect(plan).toContainText('Carbs 30–60 g per hour of play');
  await expect(plan).toContainText('Final hour');
  await page.goto('/#/train/match');
  await page.getByTestId('first-serve').fill('12:00');
  const mp = page.getByTestId('match-plan');
  await expect(mp).toContainText('Timed From Your 12:00 First Serve');
  await expect(mp).toContainText('Caffeine until 14:30');
});

test('day plan: ticks are kept, and a usual meal note is yours to set', async ({ page }) => {
  await setToday(page, 'rest');
  const plan = page.getByTestId('day-plan');
  const wd = plan.locator('details.window', { has: page.locator('summary', { hasText: 'Wind-down' }) });
  if (!(await wd.evaluate((d) => (d as HTMLDetailsElement).open))) await wd.locator('summary').first().click();
  await wd.getByLabel(/Magnesium Glycinate/).check();
  await expect(wd.locator('summary').first()).toContainText('1 of 3');
  await page.reload();
  await expect(page.getByTestId('day-plan').locator('details.window', { has: page.locator('summary', { hasText: 'Wind-down' }) }).locator('summary').first()).toContainText('1 of 3');
  const lunch = page.getByTestId('day-plan').locator('details.window', { has: page.locator('summary', { hasText: 'Lunch' }) });
  if (!(await lunch.evaluate((d) => (d as HTMLDetailsElement).open))) await lunch.locator('summary').first().click();
  await lunch.getByTestId('meal-edit-lunch').click();
  await lunch.getByTestId('meal-input-lunch').fill('Lentil soup and bread');
  await lunch.getByTestId('meal-save-lunch').click();
  await expect(lunch).toContainText('Your usual meal: Lentil soup and bread');
});

test('stack › timing: beetroot back on rest days, and the rest-day eating window', async ({ page }) => {
  await setToday(page, 'rest');
  await page.goto('/#/stack/timing');
  await page.getByTestId('timing-types').click();
  await expect(page.getByTestId('when-rest-I10')).toHaveValue('off');
  await page.getByTestId('when-rest-I10').selectOption('lunch');
  await expect(page.getByTestId('overrides-reset')).toContainText('1 change');
  await page.getByTestId('timing-day').click();
  await page.getByTestId('fast-switch').click();
  await expect(page.getByText('Fast between them: 17 h')).toBeVisible();
  await page.goto('/#/plan');
  const plan = page.getByTestId('day-plan');
  await expect(plan).toContainText('Eating 11:00–18:00');
  await expect(plan).toContainText('Break-fast');
  await expect(plan.getByTestId('not-today')).not.toContainText('Beetroot');
});

test('dashboard items: after importing the dashboard, uncovered items show, tagged; the switch hides them', async ({ page }) => {
  await page.goto('/#/markers/import/dashboard');
  await page.getByTestId('import-file').setInputFiles({ name: 'MetabolicIntelligence_Dashboard.html', mimeType: 'text/html', buffer: Buffer.from(METABOLIC_HTML) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Metabolic Intelligence Dashboard');
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
  await setToday(page, 'rest');
  const plan = page.getByTestId('day-plan');
  const closed = plan.locator('details.window:not([open]) > summary');
  while ((await closed.count()) > 0) await closed.first().click(); // a closed window's items are not drawn
  await expect(plan).toContainText('From your dashboard');
  await expect(plan).toContainText('Ginkgo');
  await expect(plan).toContainText('Dashboard · grade C · not in your stack');
  await page.goto('/#/stack/timing');
  await expect(page.getByTestId('your-day')).toBeVisible();
  await page.getByTestId('dash-switch').click();
  await expect(page.getByTestId('dash-switch')).toHaveAttribute('aria-checked', 'false');
  await page.goto('/#/plan');
  await expect(page.getByTestId('day-plan')).not.toContainText('From your dashboard');
});
