import AxeBuilder from '@axe-core/playwright';
import { strToU8, zipSync } from 'fflate';
import { expect, test } from '@playwright/test';

/**
 * Cardio Load (1.10.0-alpha.35), from a made-up Polar export: a workout of 80 on each of the 27 days before today and
 * one of 70 at 00:30 today. Strain (7 days) is (6 × 80 + 70) / 7 = 78.6, Tolerance (28 days) is (27 × 80 + 70) / 28
 * = 79.6, a ratio of 0.99: Polar's "Maintaining". The average session before today is 80, so today's range is
 * Medium for you, 60–100; today's 70 is Medium too (0.875 of 80).
 */
test('Cardio Load: Strain, Tolerance, Polar’s word and today’s range on My Focus agree with Train › Workouts', async ({ page }) => {
  await page.goto('/');
  const { days, off } = await page.evaluate(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const out: string[] = [];
    for (let i = 0; i <= 27; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    }
    return { days: out, off: -new Date().getTimezoneOffset() };
  });
  const phys = { sex: 'MALE', maximumHeartRate: 180, restingHeartRate: 50 };
  const session = (day: string, hhmm: string, load: number, i: number) => {
    const [h, m] = hhmm.split(':');
    return [
      `training-session_${day}T${h}-${m}-00_c${i}.json`,
      JSON.stringify({ identifier: { id: `c${i}` }, startTime: `${day}T${hhmm}:00`, stopTime: `${day}T${String(Number(h) + 1).padStart(2, '0')}:${m}:00`, durationMillis: 3_600_000, timezoneOffsetMinutes: off, sport: { id: '1' }, trainingLoadReport: { cardioLoad: load }, physicalInformation: phys })
    ] as const;
  };
  const files = Object.fromEntries([session(days[0]!, '00:30', 70, 0), ...days.slice(1).map((d, i) => session(d, '18:00', 80, i + 1))]);
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'Polar-data.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Polar Export');
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText('28 workouts');

  await page.goto('/#/today');
  const card = page.getByTestId('focus-cardio');
  await expect(card.getByTestId('cardio-today')).toHaveText('70');
  await expect(card.getByTestId('cardio-range')).toHaveText('Range 60–100, medium for you · in it'); // shorter since 1.10.0-alpha.69 (Phase 12)
  await expect(card.getByTestId('cardio-word')).toHaveText('Maintaining'); // 1.10.0-alpha.54, board 133
  await expect(card.getByTestId('cardio-strain')).toContainText('Strain 79');
  await expect(card.getByTestId('cardio-strain')).toContainText('Tolerance 80');
  await expect(card.getByTestId('cardio-status')).toHaveCount(0);
  // 1.10.0-alpha.55: the range's reason and the word's meaning sit behind the ⓘ
  await card.getByTestId('cardio-info').click();
  const sheet = page.getByTestId('cardio-info-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId('cardio-why')).toContainText('Today: 60–100, medium for you; no status until this morning’s check-in.');
  await expect(sheet).toContainText('Your last 7 days are close to your last 28.');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(card.getByTestId('cardio-info')).toBeFocused();
  // No risk claims beside Polar's word.
  await expect(card).not.toContainText(/injur|illness|risk/i);
  if (process.env.WORKOUT_SHOTS) {
    await card.scrollIntoViewIfNeeded();
    await card.screenshot({ path: `${process.env.WORKOUT_SHOTS}/cardio-full.png` });
  }
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include('[data-testid="focus-cardio"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }

  // 1.10.0-alpha.54: the card opens Cardio Load Buildup, where today reads the same.
  await card.click();
  await expect(page).toHaveURL(/#\/today\/cardio$/);
  await expect(page.getByTestId('cl-word')).toHaveText('Maintaining');
  await expect(page.getByTestId('cl-load')).toContainText('70');
  await expect(page.getByTestId('cl-strain')).toContainText('79');
  await expect(page.getByTestId('cl-tol')).toContainText('80');
  await expect(page.getByTestId('cl-row')).toHaveCount(1);
  await expect(page.getByTestId('cl-row')).toContainText('medium for you · 70');
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-cardio')).toContainText('Strain 79 a day against Tolerance 80');
  await expect(page.getByTestId('week-cardio')).toContainText('Maintaining');

  // The same loads on Train › Workouts: 28 workouts, today's 70 with its step against the 90 days before it.
  await page.goto('/#/train/workouts');
  await expect(page.getByTestId('workouts')).toContainText('28 in all');
  const today = page.getByTestId('workout-row').first();
  await expect(today).toContainText('· cardio load 70');
  await expect(page.getByTestId('workout-row').nth(1)).toContainText('· cardio load 80');
  await today.click();
  await expect(page.getByTestId('wcell-cardio-load')).toContainText('70');
  await expect(page.getByTestId('wcell-cardio-load')).toHaveText(/medium for you$/); // no source words since 1.10.0-alpha.67
});
