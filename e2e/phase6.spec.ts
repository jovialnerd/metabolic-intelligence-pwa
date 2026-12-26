import AxeBuilder from '@axe-core/playwright';
import { strToU8, zipSync } from 'fflate';
import { expect, test, type Page } from '@playwright/test';

/** Phase 6, build A (1.10.0-alpha.36): stress and your usual, feeling unwell, the weekly check and the effort tap. */

const axe = async (page: Page, selector: string) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include(selector).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
};

const daysBack = (page: Page, n: number) =>
  page.evaluate((n) => {
    const pad = (x: number) => String(x).padStart(2, '0');
    return Array.from({ length: n }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i - 1);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    });
  }, n);

test('the check-in shows your usual, takes stress, and a symptom that needs a person opens the talk screen', async ({ page }) => {
  await page.goto('/');
  const days = await daysBack(page, 5);
  const header = 'date,hrv_rmssd_ms,hr_night_bpm,breathing_rate_per_min,ans_charge,nightly_recharge_1to6,sleep_h,sleep_score,soreness_1to5,joints_1to5,energy_1to5,stress_1to5,note';
  const csv = `${header}\n${days.map((d) => `${d},,,,,,,,2,1,4,3,`).join('\n')}\n`;
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'polar_daily.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('new-values')).toHaveText('20');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();

  await page.goto('/#/today/checkin');
  await expect(page.getByTestId('usual-energy')).toHaveText('Your usual 4');
  await expect(page.getByTestId('usual-soreness')).toHaveText('Your usual 2');
  await expect(page.getByTestId('usual-stress')).toHaveText('Your usual 3');
  await page.getByRole('group', { name: 'Stress, 1 to 5' }).getByRole('button', { name: '2', exact: true }).click();
  await page.getByTestId('unwell-yes').click();
  await page.getByTestId('sym-fever').click();
  await expect(page.getByTestId('unwell-advice')).toHaveText('Please skip training today and talk to your doctor or medical staff.');
  await axe(page, 'main');
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-unwell-advice')).toHaveText('Please skip training today and talk to your doctor or medical staff.');

  await page.goto('/#/today');
  await expect(page.getByTestId('unwell-card')).toContainText('You noted a fever this morning.');
  await expect(page.getByTestId('body')).toContainText('Stress: 2/5'); // the body card on Today
  await expect(page.getByTestId('body')).toContainText('Low');

  // A symptom that needs a person: saving opens the talk screen.
  await page.goto('/#/today/checkin');
  await expect(page.getByTestId('sym-fever')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('sym-chest').click();
  await expect(page.getByTestId('unwell-advice')).toContainText('After you save, a screen points you to a person.');
  await page.getByTestId('checkin-save').click();
  await expect(page).toHaveURL(/#\/today\/talk$/);
  await expect(page.getByTestId('talk-card')).toContainText('You noted chest pain or pressure.');
  await expect(page.getByTestId('talk-advice')).toHaveText('Please stop training and talk to your doctor or medical staff now. If it’s happening now or is severe, call emergency services.');
  await expect(page.getByTestId('talk-call')).toHaveAttribute('href', /^tel:\d{3}$/);
  await expect(page.locator('main')).not.toContainText(/diagnos|myocard|infection|heart attack/i);
  await axe(page, 'main');
  await page.goto('/#/today');
  await expect(page.getByTestId('unwell-card')).toContainText('chest pain or pressure');
  await page.getByTestId('unwell-talk').click();
  await page.getByTestId('talk-spoken').click();
  await expect(page.getByTestId('talk-done')).toBeVisible();
  await page.goto('/#/today');
  await expect(page.getByTestId('focus-signals')).toBeVisible();
  await expect(page.getByTestId('unwell-card')).toHaveCount(0);
});

test('the weekly health check: four questions, scored 0 to 100, once a week', async ({ page }) => {
  await page.goto('/#/today');
  await expect(page.getByTestId('for-you-open')).toContainText(/this week’s health check/i); // behind one line since 1.10.0-alpha.64
  await page.getByTestId('for-you-open').click();
  await page.getByTestId('weekly-due').click();
  await expect(page.getByRole('heading', { name: 'Weekly Health Check', level: 1 })).toBeVisible();
  await expect(page.getByTestId('weekly-form')).toContainText('1. Could you do your usual exercise fully?');
  await page.getByTestId('wq1-1').click();
  await page.getByTestId('wq2-1').click();
  await page.getByTestId('wq3-0').click();
  await page.getByTestId('wq4-1').click();
  await expect(page.getByTestId('weekly-score')).toHaveText('This week: Minor · 24 of 100.');
  await page.getByTestId('weekly-save').click();
  await expect(page.getByRole('status')).toHaveText('Say whether it was an injury, an illness or something else.');
  await page.getByTestId('wkind-injury').click();
  await page.getByTestId('wwhere').fill('Left knee');
  await axe(page, 'main');
  await page.getByTestId('weekly-save').click();
  await expect(page.getByTestId('weekly-level')).toHaveText('Minor · 24 of 100');
  await expect(page.getByTestId('weekly-saved')).toContainText('An injury or pain: Left knee.');
  await page.getByRole('link', { name: 'Back to Home ›' }).click();
  await expect(page.getByTestId('focus-signals')).toBeVisible();
  await expect(page.getByTestId('weekly-due')).toHaveCount(0);
  // "Fully, no problems" ends the check at 0
  await page.goto('/#/today/weekly');
  await expect(page.getByTestId('wq1-1')).toHaveAttribute('aria-pressed', 'true'); // this week's answers, to change
  await page.getByTestId('wq1-0').click();
  await expect(page.getByTestId('wq2-0')).toHaveCount(0);
  await expect(page.getByTestId('weekly-score')).toHaveText('This week: No problem · 0 of 100.');
  await page.getByTestId('weekly-save').click();
  await expect(page.getByTestId('weekly-level')).toHaveText('No problem · 0 of 100');
});

test('rating a workout gives Perceived Load; Polar Flow’s rating counts until then', async ({ page }) => {
  await page.goto('/');
  const t = await page.evaluate(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const loc = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
    const recent = new Date(Date.now() - 2 * 3_600_000);
    const old = new Date(Date.now() - 3 * 86_400_000);
    const mon = new Date();
    mon.setHours(0, 0, 0, 0);
    mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
    const week = (recent >= mon ? 420 : 0) + (old >= mon ? 180 : 0);
    return { recent: [loc(recent), loc(new Date(recent.getTime() + 3_600_000))], old: [loc(old), loc(new Date(old.getTime() + 3_600_000))], off: -new Date().getTimezoneOffset(), week };
  });
  const s = (id: string, [start, stop]: string[], extra: object): [string, string] => [
    `training-session_${start!.replace(/:/g, '-')}_${id}.json`,
    JSON.stringify({ identifier: { id }, startTime: start, stopTime: stop, durationMillis: 3_600_000, timezoneOffsetMinutes: t.off, sport: { id: '1' }, ...extra })
  ];
  const files = Object.fromEntries([s('e1', t.recent, {}), s('e0', t.old, { trainingLoadReport: { perceivedLoad: 180, sessionRpe: 'RPE_LIGHT' } })]);
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'Polar-data.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('2 workouts');

  await page.goto('/#/today');
  await expect(page.getByTestId('focus-workout-rate')).toHaveText('How hard was it? Rate it ›');
  await page.getByTestId('focus-workout').click();
  await expect(page.getByTestId('effort-minutes')).toHaveValue('60');
  await page.getByTestId('rpe-7').click();
  await expect(page.getByTestId('effort-load')).toContainText('Perceived load 7 × 60 = 420.');
  await axe(page, '[data-testid="effort"]');
  // 1.10.0-alpha.40: a match or competition is tagged, and kept apart in the week
  await expect(page.getByTestId('effort-match')).not.toBeChecked();
  await page.getByTestId('effort-match').check();
  await page.getByTestId('effort-save').click();
  await expect(page.getByTestId('effort-msg')).toHaveText('Saved: perceived load 7 × 60 = 420.');
  if (t.week >= 420) await expect(page.getByTestId('effort-week')).toContainText('Of this week’s, 420 from matches or competitions.');
  await expect(page.getByTestId('wcell-perceived-load')).toContainText('420');
  await expect(page.getByTestId('wcell-perceived-load')).toContainText('effort 7 × 60 min');
  // this week's Perceived Load, Monday on: 420 typed here, plus Polar Flow's 180 when that workout was this week too
  await expect(page.locator('.loadbar').first()).toContainText(`This week${t.week}`);
  await expect(page.getByTestId('effort-week')).not.toContainText(/injur|risk/i);

  await page.goto('/#/today');
  await expect(page.getByTestId('focus-workout')).toBeVisible();
  await expect(page.getByTestId('focus-workout-rate')).toHaveCount(0);

  // The older workout: Polar Flow's rating, past the 24 hours.
  await page.goto('/#/train/workouts');
  await page.getByTestId('workout-row').nth(1).click();
  await expect(page.getByTestId('effort-polar')).toHaveText('Rated with the workout: 3, moderate.');
  await expect(page.getByTestId('effort-closed')).toHaveText('Effort 3 (moderate) for 60 min: perceived load 180.');
  await expect(page.getByTestId('wcell-perceived-load')).toHaveText(/effort 3 × 60 min$/);
});
