import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * Phase 6, build D (1.10.0-alpha.39): the payoff card, Today › Week and Month, the shared summary, proof cards off and
 * the usage counts, over three made-up mornings with the clock set: a Recover Tuesday (actions done), a Wednesday with
 * nothing ticked, and a Steady Thursday.
 */

const HEADER = 'date,hrv_rmssd_ms,hr_night_bpm,breathing_rate_per_min,ans_charge,nightly_recharge_1to6,sleep_h,sleep_score,soreness_1to5,joints_1to5,energy_1to5,stress_1to5,note';
const TUE = '2026-12-15', WED = '2026-12-16', THU = '2026-12-17';

async function at(page: Page, day: string) {
  await page.clock.setFixedTime(new Date(`${day}T09:00:00`));
}

async function importCsv(page: Page, name: string, body: string) {
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

/** 48 mornings to Tuesday: HRV 57, 60, 63 in turn, the last 7 at 50; check-ins of energy 4, soreness 2, Tuesday's 2 and 4. */
function mornings(): string {
  const rows: string[] = [];
  for (let i = 47; i >= 0; i--) {
    const d = new Date(`${TUE}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - i);
    const day = d.toISOString().slice(0, 10);
    const k = 47 - i;
    const hrv = i < 7 ? 50 : 60 + 3 * ((k % 3) - 1);
    const feel = i === 0 ? '4,,2' : i <= 28 ? '2,,4' : ',,';
    rows.push(`${day},${hrv},${50 + 2 * ((k % 3) - 1)},,,,7.5,,${feel},,`);
  }
  return `${HEADER}\n${rows.join('\n')}\n`;
}
const oneMorning = (day: string) => `${HEADER}\n${day},50,50,,,,8.2,,2,,4,,\n`;

async function axe(page: Page) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('a Recover Tuesday pays off on Thursday; the week counts it, Wednesday can still count; Month, Share and usage', async ({ page }) => {
  // Tuesday: a Recover morning, and its actions done
  await at(page, TUE);
  await page.goto('/');
  await importCsv(page, 'polar_daily.csv', mornings());
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing-status')).toHaveText('Recover');
  const acts = page.getByTestId('actions');
  await expect(acts.getByTestId('act-0')).toBeVisible();
  await acts.getByTestId('act-done-0').click();
  await acts.getByTestId('act-done-1').click();
  await expect(acts.getByTestId('actions-count')).toHaveText('2 of 3 done');
  await page.waitForTimeout(400);

  // Wednesday: the actions show, nothing ticked
  await at(page, WED);
  await importCsv(page, 'polar_daily.csv', oneMorning(WED));
  await page.goto('/#/today');
  await expect(page.getByTestId('actions').getByTestId('act-0')).toBeVisible();
  // Steady already (one soft signal): the payoff shows from the next morning on, for up to 3 days
  await expect(page.getByTestId('payoff-headline')).toHaveText('Back to Steady. Energy 4 and soreness 2: your usual again.');
  await page.waitForTimeout(400);

  // Thursday: Steady again; the payoff card above the briefing
  await at(page, THU);
  await importCsv(page, 'polar_daily.csv', `${HEADER}\n${THU},50,50,,,,7.9,,2,,4,,\n`);
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing-status')).toHaveText('Steady');
  const pay = page.getByTestId('payoff');
  await expect(pay.getByTestId('payoff-headline')).toHaveText('Back to Steady. Energy 4 and soreness 2: your usual again.');
  await expect(pay.getByTestId('payoff-did').locator('li')).toHaveCount(2);
  await expect(pay.getByTestId('payoff-did')).toContainText('Tue');
  await expect(pay.getByTestId('payoff-sleep')).toHaveText('You slept 8 h 12 on Tuesday night and 7 h 54 on Wednesday.');
  await expect(pay.getByTestId('payoff-before')).toHaveText('Your first recovery block');
  await expect(pay).toContainText('Came before, not proof');
  await expect(page.locator('main')).not.toContainText(/\bbecause\b|proves|injury risk/i);

  // Today › Week: Tuesday counts as a recovery day; Wednesday can still count
  await page.getByTestId('tab-week').click();
  const wk = page.getByTestId('week-plan');
  await expect(wk.getByTestId('week-count')).toHaveText('1 of 7 days');
  await expect(wk.getByTestId('week-days').locator('i').nth(1)).toHaveAttribute('data-kind', 'recover');
  await expect(wk.getByTestId('week-days').locator('i').nth(2)).toHaveAttribute('data-kind', 'fix');
  await expect(wk.getByTestId('week-days')).toHaveAttribute('aria-label', /Tuesday a recovery day that counts, Wednesday missed and can still count, Thursday today/);
  await expect(wk.getByTestId('week-fix')).toHaveText('Wednesday can still count:');
  await wk.getByTestId('week-repair').click();
  await expect(wk.getByTestId('week-count')).toHaveText('2 of 7 days');
  await expect(wk.getByTestId('week-repair')).toHaveCount(0);
  await expect(page.getByTestId('week-health')).toContainText('Weekly health check: not done yet this week. Guardrails this week: ');
  await expect(page.getByTestId('week-pattern')).toBeVisible();
  await page.getByTestId('week-target-keep').click();
  await expect(page.getByTestId('week-target-kept')).toHaveText('Kept for next week.');
  await expect(page.getByTestId('this-week')).toBeVisible(); // the momentum card stays below
  await axe(page);

  // Today › Month: labs against the lab's own range
  await importCsv(page, 'labs.csv', ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting', '2026-12-02,LifeLabs,ferritin,42,ug/L,30,400,', '2026-12-02,LifeLabs,vitamin_d,58,nmol/L,75,250,'].join('\n'));
  await page.goto('/#/today/month');
  await expect(page.getByTestId('month-story')).toContainText('Four weeks · 23 Nov to 20 Dec');
  await expect(page.getByTestId('month-story')).toContainText('After, not proof');
  await expect(page.getByTestId('month-actions')).toContainText('Days on plan');
  await expect(page.getByTestId('lab-vitamin_d_25oh')).toHaveAttribute('data-state', 'below');
  await expect(page.getByTestId('lab-vitamin_d_25oh')).toContainText('Below the lab’s printed range, 75–250. A professional may help: share it with your staff.');
  await expect(page.getByTestId('lab-ferritin')).toContainText('Inside the lab’s printed range, 30–400.');
  await expect(page.locator('main')).not.toContainText(/deficien|diagnos|start taking/i);
  await axe(page);

  // Share: medical staff from Month; the coach view leaves symptoms out; the PDF is made on the phone
  await page.getByTestId('month-share').click();
  await expect(page).toHaveURL(/#\/you\/share\/medical$/);
  const prev = page.getByTestId('share-preview');
  await expect(prev).toContainText('Wellness summary · 4–17 Dec');
  await expect(prev).toContainText('For medical staff');
  await expect(prev).toContainText('Symptoms noted');
  await expect(prev).toContainText('Member-generated wellness summary, not a medical record. Shared for the member’s support, not for selection.');
  await page.getByTestId('share-coach').click();
  await expect(prev).toContainText('For the coach');
  await expect(prev).not.toContainText('Symptoms noted');
  await expect(prev).not.toContainText('Weekly health check');
  await page.getByTestId('share-days-7').click();
  await expect(prev).toContainText('Wellness summary · 11–17 Dec');
  await expect(prev).toContainText(/Suggested15 Dec: .+\(done\)/);
  await axe(page);
  const dl = page.waitForEvent('download');
  await page.getByTestId('share-pdf').click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('wellness-summary-coach-2026-12-17.pdf');
  const bytes = readFileSync((await file.path())!).toString('latin1');
  expect(bytes.startsWith('%PDF-1.4')).toBe(true);
  expect(bytes).toContain('(Wellness summary \\267 11\\22617 Dec)');
  expect(bytes).toContain('%%EOF');
  await expect(page.getByTestId('share-sent')).toHaveText('Saved as a PDF on this device. Send it from your files.');

  // Usage, on this phone only
  await page.goto('/#/today/data');
  await expect(page.getByTestId('usage')).toContainText('Counted on this phone');
  await expect(page.getByTestId('usage-actions-done')).toHaveText(/^2 of \d+ · \d+%$/);
  await expect(page.getByTestId('usage-summaries-shared')).toHaveText('1');

  // Proof cards off in You
  await page.goto('/#/you');
  await page.getByTestId('proof-switch').click();
  await expect(page.getByTestId('proof-switch')).toHaveAttribute('aria-checked', 'false');
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing-status')).toHaveText('Steady');
  await page.waitForTimeout(300);
  await expect(page.getByTestId('payoff')).toHaveCount(0);
});
