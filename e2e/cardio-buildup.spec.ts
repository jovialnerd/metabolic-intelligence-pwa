import AxeBuilder from '@axe-core/playwright';
import { strToU8, zipSync } from 'fflate';
import { expect, test, type Page } from '@playwright/test';

/**
 * Today › Cardio Load Buildup (1.10.0-alpha.54, Draft A, boards 129–134), from a made-up Polar export: a workout of 60
 * every other day from 38 days ago to 2 days ago, and three today (21, 9 and 34, 64 in all).
 *   Today: Strain (0–6 days ago) = (64 + 3 × 60) / 7 = 34.9; Tolerance (0–27) = (64 + 13 × 60) / 28 = 30.1; ratio 1.16,
 *   Productive. Yesterday: Strain = 3 × 60 / 7 = 25.7; Tolerance = 14 × 60 / 28 = 30; ratio 0.86, Maintaining.
 *   38 days ago, the first day: 1 workout in its 28 days, so no word yet ("1 so far").
 */
const DAYS_BACK = 38;

async function seed(page: Page) {
  await page.goto('/');
  const { days, off } = await page.evaluate((n) => {
    const pad = (x: number) => String(x).padStart(2, '0');
    const out: string[] = [];
    for (let i = 0; i <= n; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    }
    return { days: out, off: -new Date().getTimezoneOffset() };
  }, DAYS_BACK);
  const phys = { sex: 'MALE', maximumHeartRate: 180, restingHeartRate: 50 };
  let i = 0;
  const session = (day: string, hhmm: string, load: number, sport: string) => {
    const [h, m] = hhmm.split(':');
    i++;
    return [
      `training-session_${day}T${h}-${m}-00_b${i}.json`,
      JSON.stringify({ identifier: { id: `b${i}` }, startTime: `${day}T${hhmm}:00`, stopTime: `${day}T${String(Number(h) + 1).padStart(2, '0')}:${m}:00`, durationMillis: 3_600_000, timezoneOffsetMinutes: off, sport: { id: sport }, trainingLoadReport: { cardioLoad: load }, physicalInformation: phys })
    ] as const;
  };
  const rows = [session(days[0]!, '00:10', 21, '17'), session(days[0]!, '00:20', 9, '1'), session(days[0]!, '00:30', 34, '17')];
  for (let k = 2; k <= DAYS_BACK; k += 2) rows.push(session(days[k]!, '18:00', 60, '1'));
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'Polar-data.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(Object.fromEntries(rows.map(([k, v]) => [k, strToU8(v)])))) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Polar Export');
  await page.getByTestId('read').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toContainText(`${rows.length} workouts`);
  return days;
}

/** "Wed 7 Oct 2026", as the screen writes it; today is "Today, Wed 7 Oct". */
const dayText = (day: string) => {
  const t = new Date(`${day}T00:00:00Z`);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][t.getUTCDay()];
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()];
  return `${wd} ${t.getUTCDate()} ${mon} ${t.getUTCFullYear()}`;
};

async function swipe(page: Page, id: string, dx: number) {
  const el = page.getByTestId(id);
  await el.scrollIntoViewIfNeeded();
  const box = (await el.boundingBox())!;
  const x0 = box.x + box.width / 2 - dx / 2;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let k = 1; k <= 12; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * k) / 12, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(900);
}

test('Buildup: today under the line two thirds across, Polar’s fixed scale, the same numbers as My Focus, and its workouts', async ({ page }) => {
  const days = await seed(page);
  await page.goto('/#/today');
  const card = page.getByTestId('focus-cardio');
  await expect(card.getByTestId('cardio-today')).toHaveText('64');
  await expect(card.getByTestId('cardio-word')).toHaveText('Productive');
  await expect(card.getByTestId('cardio-strain')).toContainText('Strain 35');
  await expect(card.getByTestId('cardio-strain')).toContainText('Tolerance 30');
  // 1.10.0-alpha.69: the range bar left the card; its 28 days beside the number, scaled to themselves
  await expect(card.getByTestId('cardio-mini')).toBeVisible();
  await expect(card.getByTestId('cardio-rangebar')).toHaveCount(0);
  await card.click();
  await expect(page).toHaveURL(/#\/today\/cardio$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Cardio Load');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cardio Load Buildup');

  await expect(page.getByTestId('cl-date')).toHaveText(`Today, ${dayText(days[0]!).replace(/ \d{4}$/, '')}`);
  await expect(page.getByTestId('cl-word')).toHaveText('Productive');
  await expect(page.getByTestId('cl-means')).toHaveText('Your last 7 days are somewhat above your last 28.');
  await expect(page.getByTestId('cl-load')).toContainText('3 workouts that day');
  await expect(page.getByTestId('cl-load').locator('b')).toHaveText('64');
  await expect(page.getByTestId('cl-strain').locator('b')).toHaveText('35');
  await expect(page.getByTestId('cl-tol').locator('b')).toHaveText('30');
  await expect(page.getByTestId('cl-next')).toBeDisabled();
  // the three workouts that made the day, in the order they started, each with Polar's step in words
  const rows = page.getByTestId('cl-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('00:10–01:10');
  await expect(rows.nth(0)).toContainText('for you · 21');
  await expect(rows.nth(1)).toContainText('for you · 9');
  await expect(rows.nth(2)).toContainText('for you · 34');
  await expect(rows.nth(0).locator('.cl-steps i')).toHaveCount(5);
  // Polar's fixed scale: 0 to 300 in steps of 60; the line two thirds across the strip
  await expect(page.locator('.cl-axis text')).toHaveText(['0', '60', '120', '180', '240', '300']);
  const at = await page.evaluate(() => {
    const strip = document.querySelector('[data-testid="cl-scrub"]')!.getBoundingClientRect();
    const line = document.querySelector('[data-testid="cl-line"] line')!.getBoundingClientRect();
    return (line.left + line.width / 2 - strip.left) / strip.width;
  });
  expect(at).toBeGreaterThan(0.64);
  expect(at).toBeLessThan(0.68);
  // the page itself never scrolls sideways
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('main')).not.toContainText(/injur|illness|risk/i);

  // a workout opens its page, and coming back keeps the day
  await page.getByTestId('cl-prev').click();
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[1]!));
  await page.getByTestId('cl-prev').click();
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[2]!));
  await rows.first().click();
  await expect(page).toHaveURL(/#\/train\/workout\//);
  await expect(page.getByTestId('wcell-cardio-load')).toContainText('60');
  await page.goBack();
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[2]!));
});

test('Buildup: the arrows, the keys and a swipe move the days; words, values and the announcement follow; the tick plays', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { ticks: number[] }).ticks = [];
    navigator.vibrate = ((p: number) => { (window as unknown as { ticks: number[] }).ticks.push(p); return true; }) as typeof navigator.vibrate;
  });
  const days = await seed(page);
  await page.goto('/#/today/cardio');
  await expect(page.getByTestId('cl-word')).toHaveText('Productive');

  await page.getByTestId('cl-prev').click();
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[1]!));
  await expect(page.getByTestId('cl-word')).toHaveText('Maintaining');
  await expect(page.getByTestId('cl-strain').locator('b')).toHaveText('26');
  await expect(page.getByTestId('cl-tol').locator('b')).toHaveText('30');
  await expect(page.getByTestId('cl-load')).toContainText('no workout that day');
  await expect(page.getByTestId('cl-row')).toHaveCount(0);
  await expect(page.getByTestId('cl-said')).toHaveText(`${dayText(days[1]!)}: Cardio Load 0, Maintaining.`);
  expect(await page.evaluate(() => (window as unknown as { ticks: number[] }).ticks.length)).toBeGreaterThan(0);

  // keys on the strip: Home is the first day, End is today, PageUp a week back
  const strip = page.getByTestId('cl-scrub');
  await strip.focus();
  await page.keyboard.press('Home');
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[DAYS_BACK]!));
  await expect(page.getByTestId('cl-word')).toHaveText('Not enough yet');
  await expect(page.getByTestId('cl-means')).toHaveText('Strain, Tolerance and the word need 3 workouts with heart rate in 28 days: 1 so far.');
  await expect(page.getByTestId('cl-strain').locator('b')).toHaveText('–');
  await expect(page.getByTestId('cl-prev')).toBeDisabled();
  await expect(strip).toHaveAttribute('aria-valuenow', '1');
  await expect(strip).toHaveAttribute('aria-valuemax', String(DAYS_BACK + 1));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[DAYS_BACK - 4]!));
  await expect(page.getByTestId('cl-word')).not.toHaveText('Not enough yet'); // 3 workouts in its 28 days
  await page.keyboard.press('End');
  await expect(page.getByTestId('cl-date')).toHaveText(/^Today, /);
  await page.keyboard.press('PageUp');
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[7]!));
  await expect(strip).toHaveAttribute('aria-valuetext', new RegExp(`^${dayText(days[7]!)}: Cardio Load`));
  await page.keyboard.press('End');
  await expect(page.getByTestId('cl-date')).toHaveText(/^Today, /);

  // a swipe to the right brings earlier days under the line
  await swipe(page, 'cl-scrub', 160);
  await expect(page.getByTestId('cl-date')).not.toHaveText(/^Today, /);
  await expect(page.getByTestId('cl-next')).toBeEnabled();
  const n = Number(await strip.getAttribute('aria-valuenow'));
  expect(n).toBeLessThan(DAYS_BACK + 1);
  expect(n).toBeGreaterThan(1);
});

test('Buildup: readable in light and dark, and with no workouts it says what it needs', async ({ page }) => {
  await seed(page);
  await page.goto('/#/today/cardio');
  await expect(page.getByTestId('cl-word')).toHaveText('Productive');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(' ')}`)).toEqual([]);
  }
  if (process.env.WORKOUT_SHOTS) await page.screenshot({ path: `${process.env.WORKOUT_SHOTS}/cardio-buildup.png`, fullPage: true });

  // Week and Workouts lead here too
  await page.goto('/#/today/week');
  await page.getByTestId('week-cardio-open').click();
  await expect(page).toHaveURL(/#\/today\/cardio$/);
  await page.goto('/#/train/workouts');
  await page.getByTestId('workouts-buildup').click();
  await expect(page).toHaveURL(/#\/today\/cardio$/);
});

test('Buildup without workouts: no chart, the settings one tap away', async ({ page }) => {
  await page.goto('/#/today/cardio');
  await expect(page.getByTestId('cl-notice')).toContainText('Cardio Load needs your resting heart rate, maximum heart rate and weighting curve');
  await expect(page.getByTestId('cl-scrub')).toHaveCount(0);
  await page.getByTestId('cl-settings').click();
  await expect(page).toHaveURL(/#\/train\/workouts\/settings$/);
});

test('Buildup (1.10.0-alpha.55, boards 137 and 138): no key on the screen, the ⓘ holds it; dot heads; one line per value', async ({ page }) => {
  await seed(page);
  await page.goto('/#/today/cardio');
  await expect(page.getByTestId('cl-word')).toHaveText('Productive');
  await expect(page.getByRole('heading', { level: 2, name: 'Cardio Load' })).toBeVisible();
  await expect(page.getByText('Band: Maintaining to Productive')).toHaveCount(0);
  await expect(page.getByText('Swipe: the days move under the line')).toHaveCount(0);
  await expect(page.locator('.cl-plot .cl-head')).toHaveCount(DAYS_BACK / 2 + 1);
  await expect(page.getByTestId('cl-strain')).toContainText('7-day average');
  await expect(page.getByTestId('cl-tol')).toContainText('28-day average');
  // the sheet: every mark and word, closed by Close, by Escape and by a tap outside; focus comes back to the ⓘ
  const info = page.getByTestId('cl-info');
  const sheet = page.getByTestId('cl-info-sheet');
  await expect(sheet).toBeHidden();
  await info.click();
  await expect(sheet).toBeVisible();
  for (const w of ['Cardio Load, each day', 'Strain', 'Tolerance', 'The band', 'Productive', 'Maintaining', 'Overreaching', 'Recovering', 'Detraining']) await expect(sheet.getByText(w, { exact: true })).toBeVisible();
  await expect(sheet).toContainText('Not a target.');
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  await page.getByTestId('cl-info-close').click();
  await expect(sheet).toBeHidden();
  await expect(info).toBeFocused();
  await info.click();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await info.click();
  await page.mouse.click(200, 40);
  await expect(sheet).toBeHidden();
  await expect(page.locator('main')).not.toContainText(/injur|illness|risk/i);
});

test('Buildup: a scroll the person did not make changes nothing (1.10.0-alpha.55)', async ({ page }) => {
  const days = await seed(page);
  await page.goto('/#/today/cardio');
  await expect(page.getByTestId('cl-date')).toHaveText(/^Today, /);
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-testid="cl-scrub"]')!.scrollLeft = 0; });
  await page.waitForTimeout(800);
  await expect(page.getByTestId('cl-date')).toHaveText(/^Today, /);
  await page.screenshot({ fullPage: true });
  await page.waitForTimeout(800);
  await expect(page.getByTestId('cl-date')).toHaveText(/^Today, /);
  // the person's own key still moves it
  await page.getByTestId('cl-scrub').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('cl-date')).toHaveText(dayText(days[1]!));
});
