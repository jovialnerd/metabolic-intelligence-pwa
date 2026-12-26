import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

/**
 * Values to Watch (1.10.0-alpha.40): a value outside its range stays at the top of Today, on the bell and in Inbox,
 * with no way to dismiss it, until a newer reading is back in range; then "Back in Range" for a week. Plus the
 * build E gaps: joint pain 4 or more, travel, youth body data, the match tag, the guardrail choice and the
 * Why screen's buttons. Made-up values only.
 */

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const LAB_HEADER = 'draw_date,lab,marker,value,unit,ref_low,ref_high,fasting';
const MORNING_HEADER = 'date,hrv_rmssd_ms,hr_night_bpm,breathing_rate_per_min,ans_charge,nightly_recharge_1to6,sleep_h,sleep_score,soreness_1to5,joints_1to5,energy_1to5,stress_1to5,note';

async function importFile(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name, mimeType, buffer });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('check')).toBeVisible();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

const labs = (page: Page, rows: string[]) => importFile(page, 'labs.csv', 'text/csv', Buffer.from([LAB_HEADER, ...rows].join('\n')));

/** 48 steady mornings (HRV 57 to 63, night heart rate 48 to 52, 7.5 h sleep) with check-ins for the last 29. */
async function steadyMornings(page: Page) {
  const rows = Array.from({ length: 48 }, (_, k) => {
    const i = 47 - k;
    const feel = i <= 28 ? '2,,4' : ',,';
    return `${day(i)},${60 + 3 * ((k % 3) - 1)},${50 + 2 * ((k % 3) - 1)},,,,7.5,,${feel},,`;
  });
  await importFile(page, 'polar_daily.csv', 'text/csv', Buffer.from(`${MORNING_HEADER}\n${rows.join('\n')}\n`));
}

async function bellCount(page: Page): Promise<number> {
  const label = (await page.getByTestId('bell').getAttribute('aria-label')) ?? '';
  return Number(/, (\d+) new$/.exec(label)?.[1] ?? 0);
}

async function inbox(page: Page) {
  await page.goto('/#/you');
  await expect(page.getByTestId('pack-status')).toContainText(/v\d+ · \d+ ingredients/);
  await page.evaluate(() => { location.hash = '#/inbox'; });
  await expect(page.getByTestId('alerts')).toBeVisible();
}

async function axe(page: Page) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

async function birthYearsAgo(page: Page, years: number) {
  const born = new Date();
  born.setFullYear(born.getFullYear() - years);
  born.setDate(born.getDate() - 30);
  await page.goto('/#/markers/profile');
  await page.getByTestId('birth-date').fill(born.toISOString().slice(0, 10));
  await page.getByTestId('save-personal').click();
  await expect(page.getByTestId('save-personal')).toHaveText('Saved');
}

test('a lab out of range stays on Today, the bell and Inbox until a newer reading is back in range', async ({ page }) => {
  await page.goto('/');
  await labs(page, [`${day(20)},LifeLabs,vitamin_d_25oh,40,nmol/L,75,250,`]);

  await page.goto('/#/today');
  const card = page.getByTestId('values');
  await expect(card).toBeVisible();
  await expect(card.getByTestId('values-count')).toHaveText('1');
  const row = card.getByTestId('watch-vitamin_d_25oh');
  await expect(row).toHaveAttribute('data-level', 'staff');
  await expect(row).toContainText(/25\(OH\)D 40/);
  await expect(row).toContainText('the lab’s printed range');
  await expect(row).toContainText('Below the range. A professional may help: share it with your staff or doctor.');
  await expect(row).not.toContainText(/deficien|disease|diagnos/i);
  await expect(card.getByRole('button')).toHaveCount(0); // nothing to dismiss
  await expect(card.getByTestId('values-share')).toHaveAttribute('href', '#/you/share/medical');
  // it sits on Today itself, not on Week (one feed since 1.10.0-alpha.42)
  await page.goto('/#/today/week');
  await expect(page.getByTestId('values')).toHaveCount(0);

  // the bell and Inbox say the same, and lead to the full list
  await inbox(page);
  const alert = page.getByTestId('alert-health');
  await expect(alert).toContainText('1 value to talk to your staff about');
  await expect(alert).toContainText('25(OH)D');
  await page.evaluate(() => { location.hash = '#/today'; });
  await expect.poll(() => bellCount(page)).toBeGreaterThanOrEqual(1);
  await inbox(page);
  await page.getByTestId('alert-health').click();
  await expect(page).toHaveURL(/#\/today\/watch$/);
  await expect(page.getByTestId('watch')).toContainText('How Ranges Are Chosen');
  await expect(page.getByTestId('watch-vitamin_d_25oh')).toContainText('See the readings ›');
  await axe(page);

  // still there after a reload: it is not put away by being seen
  await page.goto('/#/today');
  await page.reload();
  await expect(page.getByTestId('values')).toBeVisible();

  // a newer reading back in range clears it everywhere, with a week of "Back in Range"
  await labs(page, [`${day(1)},LifeLabs,vitamin_d_25oh,90,nmol/L,75,250,`]);
  await page.goto('/#/today');
  await expect(page.getByTestId('values-back')).toContainText(/25\(OH\)D 90/);
  await expect(page.getByTestId('values')).toHaveCount(0);
  await inbox(page);
  await expect(page.getByTestId('alert-health')).toHaveCount(0);
  await page.goto('/#/today/watch');
  await expect(page.getByTestId('watch-none')).toBeVisible();
  await expect(page.getByTestId('watch-back')).toContainText('25(OH)D');
});

test('a sourced range when the lab printed none, the athlete iron line, and a re-test after 12 weeks', async ({ page }) => {
  await page.goto('/');
  await labs(page, [`${day(100)},LifeLabs,crp,3.2,mg/L,,,`, `${day(10)},LifeLabs,ferritin,28,µg/L,15,200,`]);
  await page.goto('/#/today');
  const card = page.getByTestId('values');
  await expect(card.getByTestId('values-count')).toHaveText('2');
  await expect(card.getByTestId('watch-crp')).toContainText('Pearson 2003');
  await expect(card.getByTestId('watch-retest-crp')).toContainText('this reading is 14 weeks old');
  await expect(card.getByTestId('watch-ferritin')).toContainText('the athlete iron line (AIS 2022)');
  await expect(card.getByTestId('watch-ferritin')).toContainText('Talk to your staff before any iron');
  await inbox(page);
  await expect(page.getByTestId('alert-health')).toContainText('2 values to talk to your staff about');
});

test('a very high blood pressure reading: talk to your doctor today, first on Today and in Inbox', async ({ page }) => {
  const files = {
    'README.txt': "Below are the details of the data you've exported from Health Mate:\n",
    'weight.csv': ['Date,"Weight (kg)","Fat mass (kg)","Bone mass (kg)","Muscle mass (kg)","Hydration (kg)",Comments', `"${day(0)} 07:25:00",81.00,,,,,`].join('\n'),
    'bp.csv': ['Date,"Heart rate",Systolic,Diastolic,Comments', `"${day(0)} 07:30:00",72,186,112,`].join('\n')
  };
  await page.goto('/');
  await importFile(page, 'Withings_data.zip', 'application/zip', Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))));
  await page.goto('/#/today');
  const card = page.getByTestId('values');
  await expect(card).toHaveAttribute('role', 'alert');
  const row = card.getByTestId('watch-bp_high');
  await expect(row).toHaveAttribute('data-level', 'now');
  await expect(row).toContainText('186/112 mmHg');
  await expect(row).toContainText('Please talk to your doctor today.');
  await expect(row).toContainText('call emergency services');
  await inbox(page);
  await expect(page.getByTestId('alerts').locator('[data-testid^="alert-"]').first()).toHaveAttribute('data-testid', 'alert-health');
  await expect(page.getByTestId('alert-health')).toContainText('Talk to your doctor today');
  await page.goto('/#/today/watch');
  await axe(page);
});

test('joint pain of 4 or more on the check-in opens the talk-to-someone screen', async ({ page }) => {
  await page.goto('/#/today/checkin');
  await page.getByRole('group', { name: 'Knees, shoulders, Achilles, 1 to 5' }).getByRole('button', { name: '4', exact: true }).click();
  await page.getByTestId('checkin-save').click();
  await expect(page).toHaveURL(/#\/today\/talk$/);
  await expect(page.getByTestId('talk-card')).toContainText('You noted joint pain of 4 or more.');
});

test('travel over 3 time zones: a guardrail with an easy session to choose, on Today and in the week', async ({ page }) => {
  await page.goto('/');
  await page.goto('/#/train');
  const wd = await page.evaluate(() => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!);
  await page.getByTestId(`type-${wd}-training`).click();
  await steadyMornings(page);
  await page.goto('/#/today/checkin');
  await page.getByTestId('travel-zones').selectOption('5');
  await page.getByTestId('travel-east').click();
  await expect(page.getByTestId('travel-east')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/#/today');
  const acts = page.getByTestId('actions');
  await expect(acts.getByTestId('guardrail-text')).toHaveText('About a day per zone eastward, half a day westward; keep training moderate.');
  await expect(acts.getByTestId('guardrail-detail')).toContainText('5 time zones east');
  await expect(acts.getByTestId('guardrail-detail')).toContainText('5 more days to adjust.');
  // 1.10.0-alpha.42 (board 112): the choice is on the guardrail's own screen
  await acts.getByTestId('guardrail-open').click();
  await expect(page.getByTestId('guardrail-h1')).toHaveText('Across Time Zones');
  await expect(page.getByTestId('guardrail-choice')).toBeVisible();
  await page.getByTestId('guardrail-easy').click();
  await expect(page.getByTestId('guardrail-easy')).toHaveAttribute('aria-pressed', 'true');
  await axe(page);
  await page.getByTestId('guardrail-back').click();
  await expect(acts.getByTestId('act-0')).toContainText(/easy/i);
  await axe(page);
  // the Why screen's buttons (Briefing tab) lead to the check-in and its note
  await page.goto('/#/today/readiness');
  await expect(page.getByTestId('why-feel')).toHaveAttribute('href', '#/today/checkin');
  await page.getByTestId('why-note').click();
  await expect(page.getByTestId('in-note')).toBeFocused();
});

test('under 18: no weight on Body or in a shared summary, height each quarter, and the week counts training and sleep', async ({ page }) => {
  await page.goto('/');
  await birthYearsAgo(page, 15);
  await steadyMornings(page);
  await page.goto('/#/today/body');
  await expect(page.getByTestId('focus-body')).toHaveAttribute('data-hidden', 'youth');
  await expect(page.getByTestId('body-hidden')).toBeVisible();
  await expect(page.getByTestId('focus-weight')).toHaveCount(0);
  await page.goto('/#/you/share');
  await expect(page.getByTestId('share-tick-body')).toBeDisabled();
  await expect(page.locator('.tick', { has: page.getByTestId('share-tick-body') })).toContainText('Off under 18');
  await page.goto('/#/today');
  await expect(page.getByTestId('watch-height_due')).toHaveAttribute('data-level', 'watch');
  await expect(page.getByTestId('youth-mode')).toContainText('No food streaks');
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-plan')).toContainText('A day counts when you did its training or sleep action');
  await page.goto('/#/plan');
  await expect(page.getByTestId('ask-staff')).toHaveAttribute('href', '#/you/share');
  await expect(page.getByTestId('food-source')).toContainText('USDA');
});

test('an adult keeps the body tick, and the plan says where food values come from', async ({ page }) => {
  await page.goto('/');
  await birthYearsAgo(page, 35);
  await page.goto('/#/you/share');
  await expect(page.getByTestId('share-tick-body')).toBeEnabled();
  await page.goto('/#/today');
  await expect(page.getByTestId('values')).toHaveCount(0); // nothing out of range, nothing due
});
