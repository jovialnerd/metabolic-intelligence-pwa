import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Three for Today, guardrails, fuel by the day's work, staff cards and youth mode (Phase 6, build C, 1.10.0-alpha.38),
 * from a made-up morning CSV: 41 mornings of HRV 57, 60, 63 and night heart rate 48, 50, 52 in turn, then 7 mornings
 * set by each test; check-ins of energy 4, soreness 2 for 28 days, then today.
 */

const HEADER = 'date,hrv_rmssd_ms,hr_night_bpm,breathing_rate_per_min,ans_charge,nightly_recharge_1to6,sleep_h,sleep_score,soreness_1to5,joints_1to5,energy_1to5,stress_1to5,note';

async function days(page: Page, n: number): Promise<string[]> {
  return page.evaluate((n) => {
    const pad = (x: number) => String(x).padStart(2, '0');
    return Array.from({ length: n }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (n - 1 - i));
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    });
  }, n);
}

async function importMornings(page: Page, last7: number, today: { energy: number; soreness: number }, o: { pulse7?: number; sleep7?: number } = {}) {
  const ds = await days(page, 48);
  const rows = ds.map((d, i) => {
    const recent = i >= ds.length - 7;
    const hrv = recent ? last7 : 60 + 3 * ((i % 3) - 1);
    const hr = recent && o.pulse7 !== undefined ? o.pulse7 : 50 + 2 * ((i % 3) - 1);
    const sleep = recent && o.sleep7 !== undefined ? o.sleep7 : 7.5;
    const feel = i === ds.length - 1 ? today : i >= ds.length - 29 ? { energy: 4, soreness: 2 } : null;
    return `${d},${hrv},${hr},,,,${sleep},,${feel?.soreness ?? ''},,${feel?.energy ?? ''},,`;
  });
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'polar_daily.csv', mimeType: 'text/csv', buffer: Buffer.from(`${HEADER}\n${rows.join('\n')}\n`) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Morning Check-In CSV');
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

async function trainingToday(page: Page) {
  await page.goto('/#/train');
  const wd = await page.evaluate(() => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!);
  await page.getByTestId(`type-${wd}-training`).click();
}

async function axe(page: Page) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('Recover with short sleep: sleep leads, one guardrail, Done / Swap / Not today kept for the day; fuel steps down', async ({ page }) => {
  await page.goto('/');
  await trainingToday(page);
  await importMornings(page, 50, { energy: 2, soreness: 4 }, { sleep7: 6.5 });
  await page.goto('/#/today');
  const acts = page.getByTestId('actions');
  await expect(acts.getByTestId('act-0')).toBeVisible();
  await expect(acts.locator('.act__tag')).toHaveText(['Sleep', 'Train', 'Fuel']);
  await expect(acts.getByTestId('act-0')).toContainText('Lights out by 22:30');
  await expect(acts.getByTestId('act-why-0')).toHaveText('7-day sleep 6 h 30, under 7 h.');
  await expect(acts.getByTestId('act-1')).toContainText('Swap today’s session for 40 min easy');
  await expect(acts.getByTestId('act-why-1')).toHaveText('7-day HRV 50 ms, under your usual 59–61, and energy 2 against your usual 4.');
  await expect(acts.getByTestId('guardrail-text')).toHaveText('Your week’s sleep is below your range. Sleep is today’s first action.');
  await expect(acts.getByTestId('guardrail')).toHaveCount(1);
  // 1.10.0-alpha.42 (board 112): the choice is on the guardrail's own screen; Today shows that it was passed over
  await acts.getByTestId('guardrail-open').click();
  await expect(page).toHaveURL(/#\/today\/guardrail$/);
  await expect(page.getByTestId('guardrail-h1')).toHaveText('Your Week’s Sleep Is Short');
  await page.getByTestId('guardrail-not').click();
  await expect(page.getByTestId('guardrail-passed')).toBeVisible();
  await page.getByTestId('guardrail-back').click();
  await expect(acts.getByTestId('guardrail-passed')).toBeVisible();

  // Done, Swap and Not today hold for the day
  await acts.getByTestId('act-done-0').click();
  await expect(acts.getByTestId('actions-count')).toHaveText('1 of 3 done');
  await acts.getByTestId('act-swap-1').click();
  await expect(acts.getByTestId('act-1')).toContainText('Rest today, or 20 min easy');
  await acts.getByTestId('act-not-2').click();
  await expect(acts.getByTestId('act-2')).toContainText('Not today: a choice, not a failure.');
  await page.reload();
  await expect(acts.getByTestId('actions-count')).toHaveText('1 of 3 done');
  await expect(acts.getByTestId('act-1')).toContainText('Rest today, or 20 min easy');
  await expect(acts.getByTestId('act-done-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('main')).not.toContainText(/injury risk|illness risk|diagnos|0–100|\bbecause\b/i);
  await expect(page.getByTestId('briefing-guardrail')).toHaveCount(0); // the briefing card names only feeling unwell
  await axe(page);

  // 1.10.0-alpha.42: Why this status is a screen of its own (board 104); the actions stay on Today
  await page.getByTestId('briefing-why').click();
  await expect(page).toHaveURL(/#\/today\/readiness$/);
  await expect(page.getByTestId('why-h1')).toHaveText('Why Recover');
  await expect(page.getByTestId('actions')).toHaveCount(0);
  await page.getByTestId('sub-back').click();
  await expect(page.getByTestId('actions').getByTestId('actions-count')).toHaveText('1 of 3 done');

  // Plan › Day: a recovery day moves fuel to the light band, protein four times
  await page.goto('/#/plan');
  const fuel = page.getByTestId('fuel');
  await expect(fuel.getByTestId('fuel-band')).toHaveText('Light day');
  await expect(fuel.getByTestId('fuel-stepped')).toBeVisible();
  await expect(fuel.getByTestId('fuel-grams')).toContainText('3 to 5 g per kg a day');
  await expect(page.getByTestId('protein4').locator('li')).toHaveCount(4);
  await expect(page.getByTestId('new-to-stack')).toBeVisible();
  await axe(page);
});

test('Primed on a training day: the key session and the top fuel band; no guardrail', async ({ page }) => {
  await page.goto('/');
  await trainingToday(page);
  await importMornings(page, 64, { energy: 5, soreness: 1 }, { pulse7: 48 });
  await page.goto('/#/today');
  const acts = page.getByTestId('actions');
  await expect(acts.getByTestId('act-0')).toBeVisible();
  await expect(acts.locator('.act__tag')).toHaveText(['Train', 'Fuel', /Sleep|Stack|Test/]);
  await expect(acts.getByTestId('act-0')).toContainText('The key session: 90 min at 17:30');
  await expect(acts.getByTestId('act-1')).toContainText('Carbohydrate at every meal, plus a portion before training');
  await expect(acts.getByTestId('guardrail-none')).toBeVisible();
  await page.goto('/#/plan');
  await expect(page.getByTestId('fuel-band')).toHaveText('High day');
  await expect(page.getByTestId('fuel-stepped')).toHaveCount(0);
  await expect(page.getByTestId('fuel-portions')).toContainText('2Breakfast');
});

test('Youth mode under 18: food only, sleep 8 to 10 hours, and Values to Watch for a very low pulse', async ({ page }) => {
  await page.goto('/');
  const born = new Date(); born.setFullYear(born.getFullYear() - 16); born.setDate(born.getDate() - 30);
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(born.toISOString().slice(0, 10));
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
  await importMornings(page, 60, { energy: 4, soreness: 2 }, { pulse7: 45 });
  await page.goto('/#/today');
  const acts = page.getByTestId('actions');
  await expect(acts.getByTestId('act-0')).toBeVisible();
  // 7.5 h is under the 8 h youth range: the sleep guardrail, and sleep first
  await expect(acts.getByTestId('act-0')).toContainText('In bed by 22:30');
  await expect(acts.getByTestId('act-0')).toContainText('Your range is 8 to 10 hours.');
  await expect(acts.getByTestId('guardrail-detail')).toHaveText('7-day sleep 7 h 30, under 8 h.');
  await expect(acts.locator('.act__tag')).not.toContainText(['Stack']);
  await expect(acts).not.toContainText(/caffeine|creatine|supplement/i);
  await expect(page.getByTestId('youth-mode')).toContainText('Food only');
  // 1.10.0-alpha.40: the staff card became Values to Watch, at the top of Today until the value is back in range
  await expect(page.getByTestId('watch-pulse')).toContainText('Resting pulse, 7-day 45 bpm');
  await expect(page.getByTestId('watch-pulse')).toHaveAttribute('data-level', 'staff');
  await expect(page.getByTestId('watch-height_due')).toBeVisible();
  await axe(page);
  await page.goto('/#/plan');
  await expect(page.getByTestId('fuel-grams')).toHaveText('Under 18, portions only: no grams, weight or calories. Eat to your hunger on top.');
  await expect(page.getByTestId('protein4')).toContainText('a palm-sized portion each');
});
