import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The morning briefing (Phase 6, build B, 1.10.0-alpha.37), from a made-up morning CSV: 41 mornings of HRV 57, 60, 63
 * and night heart rate 48, 50, 52 in turn, then 7 nights of HRV 50 (usual range 59–61); check-ins of energy 4, soreness 2 for 28 days, then today.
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

/** One CSV row a morning; `last7` sets HRV (and `pulse7` night heart rate) for the last 7 mornings, `today` the check-in. */
async function importMornings(page: Page, last7: number, today: { energy: number; soreness: number }, pulse7?: number) {
  const ds = await days(page, 48);
  const rows = ds.map((d, i) => {
    const recent = i >= ds.length - 7;
    const hrv = recent ? last7 : 60 + 3 * ((i % 3) - 1);
    const hr = recent && pulse7 !== undefined ? pulse7 : 50 + 2 * ((i % 3) - 1);
    const feel = i === ds.length - 1 ? today : i >= ds.length - 29 ? { energy: 4, soreness: 2 } : null;
    return `${d},${hrv},${hr},,,,7.5,,${feel?.soreness ?? ''},,${feel?.energy ?? ''},,`;
  });
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'polar_daily.csv', mimeType: 'text/csv', buffer: Buffer.from(`${HEADER}\n${rows.join('\n')}\n`) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Morning Check-In CSV');
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

test('Recover when two signals agree; Why ticks both; the same range on every screen', async ({ page }) => {
  await page.goto('/');
  await importMornings(page, 50, { energy: 2, soreness: 4 });
  await page.goto('/#/today');
  const brief = page.getByTestId('briefing');
  await expect(brief.getByTestId('briefing-status')).toHaveText('Recover');
  await expect(brief.getByTestId('briefing-lead')).toHaveText('A recovery day. Two signals agree: your week has run ahead of your recovery.');
  await expect(brief.getByTestId('briefing-foot')).toHaveText('2 signals agree · 7-day trends');
  const sig = brief.getByTestId('briefing-signals');
  await expect(sig).toContainText('HRV · 7-day50 ms↓Your usual 59–61');
  await expect(sig).toContainText('Check-inEnergy 2↓Your usual 4');
  await expect(sig.locator('.on')).toHaveCount(2);
  // the same range on Your Numbers, Night Signals and the Recovery Status insight card
  await expect(page.getByTestId('focus-readiness')).toContainText('↓ under 59–61');
  await expect(page.getByTestId('signals-hrv-tag')).toHaveText('Under your usual · 7-day');
  await page.goto('/#/today/insight/recovery');
  await expect(page.getByTestId('insight-detail')).toContainText('Your usual range: 59–61 ms');
  // Why this status
  await page.goto('/#/today');
  await brief.getByTestId('briefing-why').click();
  await expect(page).toHaveURL(/#\/today\/readiness$/);
  await expect(page.getByTestId('why-h1')).toHaveText('Why Recover'); // its own screen since 1.10.0-alpha.42 (board 104)
  await expect(page.getByTestId('why')).toContainText('Two Signals Agree');
  await expect(page.getByTestId('why-hrv')).toHaveClass(/why__row--on/);
  await expect(page.getByTestId('why-checkin')).toHaveClass(/why__row--on/);
  await expect(page.getByTestId('why-checkin')).toContainText('Energy 2, soreness 4: further below your usual than your normal day-to-day spread.');
  await expect(page.getByTestId('why-sleep')).not.toHaveClass(/why__row--on/);
  await expect(page.getByTestId('why-night')).toContainText('HRV 50 ms. One night is noisy');
  await expect(page.getByTestId('why-chart')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/injur|illness risk|diagnos|0–100/i); // no forecasts, no 0–100 readiness score
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }

  // Feeling as usual this morning: one signal alone is a note, and the day is Steady
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#/today/checkin');
  await page.getByRole('group', { name: 'Energy, 1 to 5' }).getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('group', { name: 'Muscle soreness, 1 to 5' }).getByRole('button', { name: '2', exact: true }).click();
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toBeVisible();
  await page.goto('/#/today');
  await expect(brief.getByTestId('briefing-status')).toHaveText('Steady');
  await expect(brief.getByTestId('briefing-note')).toHaveText('7-day HRV 50 ms, under your usual 59–61 ms. One signal alone is a note, not a change.');
  await expect(brief.getByTestId('briefing-foot')).toHaveText('1 soft signal · a note, not a change');
});

test('Primed when every signal is at or above your usual; feeling unwell rules it out', async ({ page }) => {
  await page.goto('/');
  await importMornings(page, 64, { energy: 5, soreness: 1 }, 48);
  await page.goto('/#/today');
  const brief = page.getByTestId('briefing');
  await expect(brief.getByTestId('briefing-status')).toHaveText('Primed');
  await expect(brief.getByTestId('briefing-lead')).toHaveText('A primed day. Every signal is at or above your usual: the day for the key session.');
  await brief.getByTestId('briefing-why').click();
  await expect(page.getByTestId('why-h1')).toHaveText('Why Primed');
  await expect(page.getByTestId('why')).toContainText('Every Signal at or Above Your Usual');

  await page.goto('/#/today/checkin');
  await page.getByTestId('unwell-yes').click();
  await page.getByTestId('sym-cold').click();
  await page.getByTestId('checkin-save').click();
  await expect(page.getByTestId('checkin-saved')).toBeVisible();
  await page.goto('/#/today');
  await expect(brief.getByTestId('briefing-status')).toHaveText('Steady');
  await expect(brief.getByTestId('briefing-lead')).toHaveText('A steady day by your numbers. You feel unwell, so an easy day only.');
  await expect(brief.getByTestId('briefing-guardrail')).toHaveText('Guardrail · feeling unwell: an easy day only today.');

  // A symptom that needs a person pauses the briefing
  await page.goto('/#/today/checkin');
  await page.getByTestId('sym-chest').click();
  await page.getByTestId('checkin-save').click();
  await expect(page).toHaveURL(/#\/today\/talk$/);
  await page.goto('/#/today');
  await expect(brief.getByTestId('briefing-status')).toHaveText('Paused');
  await expect(brief.getByTestId('briefing-talk')).toHaveAttribute('href', '#/today/talk');
});
