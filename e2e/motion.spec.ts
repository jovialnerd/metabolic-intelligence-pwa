import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Daily activity from Health Connect (design Phase 7, revised 21 December; boards 117–121; 1.10.0-alpha.51). Made-up
 * values shaped like the boards: nine hikes before today's (your usual hike 9.4 km), eight beach-volley games before
 * one 3 days ago (your usual peak 149), a week of nights with last night's stages. Every screen must show the same
 * day's number and the same usual.
 */

/** No part of the screen wider than the phone: a wide row makes a phone zoom the page out. */
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function axe(page: Page) {
  await page.waitForTimeout(300);
  await fits(page);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOf = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return iso(d); };

const HIKES = [8.1, 9.6, 10.4, 7.9, 8.8, 12.0, 9.4, 9.4, 9.4];
const HIKE_BACK = [33, 30, 27, 24, 21, 18, 15, 12, 6];
const PEAKS = [149, 151, 146, 156, 148, 147, 150, 145];
const PEAK_BACK = [40, 37, 34, 31, 28, 25, 22, 19];

interface Seed { today?: 'hike' | 'volley' | 'none' | 'both'; watch?: boolean; empty?: boolean; peakIdx?: number; hikeAt?: string }

/**
 * Today in Motion is one line before the day's first workout (1.10.0-alpha.64, board 157): open it, as a person
 * taps it, and wait until the live card (not its picture from the last start) is on screen.
 */
async function openMotion(page: Page) {
  const either = page.locator('[data-testid="motion-card"]:visible, [data-testid="motion-slim"]:visible').first();
  await either.waitFor();
  if (await page.getByTestId('motion-slim').count()) await page.getByTestId('motion-slim').click();
  await page.getByTestId('motion-card').first().waitFor({ state: 'visible' });
}

async function seed(page: Page, s: Seed = {}) {
  await page.goto('/#/you');
  await expect(page.getByTestId('you')).toBeVisible();
  const today = s.today ?? 'hike';
  const rows: Record<string, unknown>[] = [];
  const sessions: Record<string, unknown>[] = [];
  if (!s.empty) {
    for (let back = 0; back < 7; back++) {
      rows.push(
        { metric: 'sleep_duration', value: (back === 0 ? 438 : 420 + back * 5) * 60, unit: 's', date: dayOf(back), source: 'polar', tier: 'F' },
        { metric: 'sleep_start', value: -8, unit: 'min', date: dayOf(back), source: 'polar', tier: 'F' },
        { metric: 'sleep_end', value: 430, unit: 'min', date: dayOf(back), source: 'polar', tier: 'F' }
      );
    }
    HIKES.forEach((km, i) => sessions.push({ start: `${dayOf(HIKE_BACK[i]!)}T10:05:00`, durationMin: 120, kind: 'polar:Hiking', distanceM: km * 1000, hrMax: 135 + i, source: 'polar' }));
    PEAKS.forEach((bpm, i) => sessions.push({ start: `${dayOf(PEAK_BACK[i]!)}T18:00:00`, durationMin: 110, kind: 'polar:Beach volley', hrMax: bpm, hrAvg: 125, source: 'polar' }));
    sessions.push({ start: `${dayOf(3)}T18:00:00`, durationMin: 112, kind: 'polar:Beach volley', hrMax: 152, hrAvg: 128, kcal: 1010, kcalKind: 'active', kcalTotal: 1150, source: 'polar' });
    if (today === 'hike' || today === 'both') sessions.push({ start: `${dayOf(0)}T${s.hikeAt ?? '10:05'}:00`, durationMin: 125, kind: 'polar:Hiking', distanceM: 11_200, hrMax: 141, hrAvg: 118, kcal: 1050, kcalKind: 'active', kcalTotal: 1190, source: 'polar', externalId: 'hc:w0' });
    if (today === 'volley' || today === 'both') sessions.push({ start: `${dayOf(0)}T${today === 'both' ? '17:30' : '09:00'}:00`, durationMin: 112, kind: 'polar:Beach volley', hrMax: 152, hrAvg: 128, kcal: 1010, kcalKind: 'active', kcalTotal: 1150, source: 'polar' });
  }
  const curve = { key: 'hc:w0', start: `${dayOf(0)}T${s.hikeAt ?? '10:05'}:00`, step: 5, bpm: Array.from({ length: 125 * 12 }, (_, i) => Math.round(100 + 41 * Math.exp(-(((i - (s.peakIdx ?? 700)) / 80) ** 2)))) };
  const stages = s.empty ? [] : [{ key: 'hc:n0', date: dayOf(0), start: `${dayOf(1)}T23:52:00`, segs: [[0, 3600, 'l'], [3600, 9000, 'd'], [9000, 14_000, 'l'], [14_000, 14_500, 'w'], [14_500, 26_280, 'r']] }];
  const watch = s.watch ?? true;
  await page.evaluate(async ({ rows, sessions, curve, stages, watch, hike }) => {
    const req = indexedDB.open('mi-personal');
    const db: IDBDatabase = await new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
    await new Promise<void>((ok, no) => {
      const t = db.transaction(['settings', 'markerLogs', 'sessions', 'workoutHr', 'sleepStages'], 'readwrite');
      const set = t.objectStore('settings');
      set.put({ key: 'setup', value: { v: 1, picks: ['athlete'], tags: {}, sports: [], polar: ['volleyball'], has: watch ? ['watch'] : [], matchSport: {}, science: true, at: '2026-10-01' } });
      for (const k of ['today.focus.feed', 'today.focus.workout', 'today.focus.metabolism', 'today.focus.cardio', 'today.focus.pairs', 'today.focus.next']) set.put({ key: k, value: true });
      set.put({ key: 'today.focus', value: ['plan'] });
      set.put({ key: 'hc.lastSync', value: { at: new Date().toISOString(), trigger: 'open', batchId: null, readings: 0, workouts: 1, alreadyStored: 0, held: 0, skipped: [] } });
      for (const r of rows) t.objectStore('markerLogs').add(r);
      for (const x of sessions) t.objectStore('sessions').add(x);
      if (hike) t.objectStore('workoutHr').put(curve);
      for (const x of stages) t.objectStore('sleepStages').put(x);
      t.oncomplete = () => ok();
      t.onerror = () => no(t.error);
    });
    db.close();
    for (const mode of ['production', 'staging']) localStorage.setItem(`mi-${mode}-setup`, 'done');
  }, { rows, sessions, curve, stages, watch, hike: (today === 'hike' || today === 'both') && !s.empty });
  await page.reload();
  await expect(page.getByTestId('you')).toBeVisible();
}

/** Monday of this week, as the screens count it. */
function monday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
const backOf = (date: Date) => Math.round((new Date(iso(new Date())).getTime() - new Date(iso(date)).getTime()) / 86_400_000);


const at = (hhmm: string) => new Date(`${dayOf(0)}T${hhmm}:00`);

test('Today in Motion: the 24-hour dial, your usual below it, then calories, last night and the workout', async ({ page }) => {
  await page.clock.setFixedTime(at('12:40'));
  await seed(page);
  await page.goto('/#/today');
  await openMotion(page);
  const card = page.getByTestId('motion-card');
  await expect(card).toContainText('Today in Motion');
  await expect(card).toContainText('so far · 12:40');
  await expect(page.getByTestId('mo-big')).toHaveText('11.2km');
  await expect(page.getByTestId('mo-sub')).toHaveText('Hiking');
  const lead = page.getByTestId('mo-lead');
  await expect(lead).toHaveText('1.8 km more than your usual hike, 9.4');
  await expect(lead).toHaveAttribute('href', '#/today/sport');
  await expect(page.getByTestId('mo-kcal')).toContainText('1,190');
  await expect(page.getByTestId('mo-kcal')).toContainText('kcal, 1,050 of them active');
  await expect(page.getByTestId('mo-sleep')).toContainText('7 h 18');
  await expect(page.getByTestId('mo-sleep')).toContainText('asleep, 23:52 to 07:10');
  await expect(page.getByTestId('mo-work')).toContainText('2 h 05');
  await expect(page.getByTestId('mo-work')).toContainText('average 118, peak 141');
  await expect(page.getByTestId('mo-peak')).toHaveText('141');
  await expect(page.getByTestId('mo-src')).toContainText('Synced today 12:40'); // no source words since 1.10.0-alpha.67
  const dial = page.getByTestId('mo-dial');
  await expect(dial).toHaveAttribute('aria-label', 'Today as a 24-hour dial, up to 12:40. Asleep until 07:10; Hiking 10:05 to 12:10, 11.2 km, heart rate peaking at 141.');
  await expect(dial.locator('path[data-stage="r"]')).toHaveCount(1);
  await expect(page.getByTestId('mo-dial-w')).toHaveCount(1);
  await expect(page.getByTestId('mo-now')).toHaveCount(1);
  await expect(page.getByTestId('mo-later')).toHaveCount(1);
  await expect(card).not.toContainText('%');
  await expect(card).not.toContainText(/goal|score|steps/i);
  await axe(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await axe(page);
});

test('one number and one usual on every screen: Today, Week, Month and By Sport', async ({ page }) => {
  await page.clock.setFixedTime(at('12:40'));
  await seed(page);
  await page.goto('/#/today');
  await openMotion(page);
  await expect(page.getByTestId('mo-lead')).toContainText('your usual hike, 9.4');

  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-motion')).toBeVisible();
  await expect(page.locator(`[data-testid="mow-day"][data-date="${dayOf(0)}"]`)).toHaveAttribute('data-km', '11.2');
  // this week's kilometres, worked out here: today's hike, and the hike 6 days back and the game 3 days back when they fall this week
  const mon = monday();
  let km = 11.2, count = 1, far = 1;
  if (6 <= backOf(mon)) { km += 9.4; count++; far++; }
  if (3 <= backOf(mon)) count++;
  await expect(page.getByTestId('mow-total')).toHaveText(`${km.toFixed(1)}km`);
  await expect(page.getByTestId('mow-sub')).toContainText(`in ${far} hike${far === 1 ? '' : 's'} · ${count} workout${count === 1 ? '' : 's'}`);
  if (3 <= backOf(mon)) await expect(page.locator(`[data-testid="mow-day"][data-date="${dayOf(3)}"]`)).toHaveAttribute('data-peak', '152');
  await expect(page.getByTestId('week-motion')).toContainText('DISTANCE · KM');
  await expect(page.getByTestId('week-motion')).toContainText('HEART RATE · BPM');
  await expect(page.getByTestId('mow-longest')).toContainText('11.2 km');
  await expect(page.getByTestId('mow-longest')).toContainText('Hiking, today');
  await expect(page.getByTestId('mow-longest')).toContainText('1.8 km more than your usual hike, 9.4');
  await expect(page.getByTestId('mow-peak')).toContainText(3 <= backOf(mon) ? '152 bpm' : '141 bpm');
  await expect(page.getByTestId('mow-workouts')).toContainText(`${count} workout${count === 1 ? '' : 's'}`);
  await expect(page.getByTestId('week-sleep')).toContainText('a night, on average');
  await expect(page.getByTestId('mow-row').first()).toContainText('Hiking · today');
  await expect(page.getByTestId('week-motion')).not.toContainText('0.0 km');
  await axe(page);

  await page.goto('/#/today/month');
  await expect(page.getByTestId('month-motion')).toBeVisible();
  await expect(page.locator(`[data-testid="mom-day"][data-date="${dayOf(0)}"]`)).toHaveAttribute('data-km', '11.2');
  const cells = page.locator('[data-testid="mom-day"][data-km]');
  const n = await cells.count();
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Number(await cells.nth(i).getAttribute('data-km'));
  await expect(page.getByTestId('mom-total')).toContainText(`${sum.toFixed(1)} km`);
  await axe(page);

  await page.goto('/#/today');
  await openMotion(page);
  await page.getByTestId('mo-lead').click();
  await expect(page).toHaveURL(/#\/today\/sport$/);
  await expect(page.getByTestId('sport-chart')).toContainText('Your Hikes');
  await expect(page.getByTestId('sport-latest')).toHaveText('today 11.2 km');
  await expect(page.getByTestId('sport-usual')).toContainText('Your usual hike: 9.4 km, the middle of the 8 before today’s');
  await expect(page.getByTestId('sport-usual-line')).toHaveCount(1);
  const hiking = page.getByTestId('sport-row').filter({ hasText: 'Hiking' });
  await expect(hiking).toContainText('usual 9.4 km');
  // "Where These Come From" left By Sport in 1.10.0-alpha.67: no data sources on detail screens
  await expect(page.getByTestId('sport-sources')).toHaveCount(0);
  await axe(page);
  await page.getByTestId('sub-back').click();
  await expect(page).toHaveURL(/#\/today$/);
  // dark: the same screens pass the same checks
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const to of ['/#/today', '/#/today/week', '/#/today/month', '/#/today/sport']) {
    await page.goto(to);
    await page.waitForTimeout(300);
    await axe(page);
  }
});

test('a day without distance: the peak in the middle of the dial, beside your usual peak', async ({ page }) => {
  await page.clock.setFixedTime(at('12:40'));
  await seed(page, { today: 'volley' });
  await page.goto('/#/today');
  await openMotion(page);
  await expect(page.getByTestId('mo-big')).toHaveText('152bpm');
  await expect(page.getByTestId('mo-sub')).toHaveText('Peak · Beach volley');
  // the 8 games before today: 151, 146, 156, 148, 147, 150, 145 and 3 days back 152; their middle is 149
  await expect(page.getByTestId('mo-lead')).toHaveText('3 above your usual peak, 149');
  await expect(page.getByTestId('mo-work')).toContainText('average 128, peak 152');
  await axe(page);
  // the week: a heart-rate lane, and a distance lane only when a workout this week has distance
  await page.goto('/#/today/week');
  const hikeThisWeek = 6 <= backOf(monday());
  await expect(page.getByTestId('week-motion')).toContainText('HEART RATE · BPM');
  if (hikeThisWeek) await expect(page.getByTestId('week-motion')).toContainText('DISTANCE · KM');
  else {
    await expect(page.getByTestId('week-motion')).not.toContainText('DISTANCE');
    await expect(page.getByTestId('mow-longest')).toHaveCount(0);
    await expect(page.getByTestId('mow-total')).toHaveText(/^\dworkouts?$/);
  }
  await expect(page.locator(`[data-testid="mow-day"][data-date="${dayOf(0)}"]`)).toHaveAttribute('data-peak', '152');
  await axe(page);
});

test('two workouts today: both on the ring, the kilometres in the middle, the time and highest peak in a tile', async ({ page }) => {
  await page.clock.setFixedTime(at('19:30'));
  await seed(page, { today: 'both' });
  await page.goto('/#/today');
  await openMotion(page);
  await expect(page.getByTestId('mo-dial-w')).toHaveCount(2);
  await expect(page.getByTestId('mo-big')).toHaveText('11.2km');
  await expect(page.getByTestId('mo-sub')).toHaveText('Hiking');
  await expect(page.getByTestId('mo-work')).toContainText('3 h 57');
  await expect(page.getByTestId('mo-work')).toContainText('2 workouts, peak 152');
  await expect(page.getByTestId('mo-kcal')).toContainText('2,340');
  await expect(page.getByTestId('mo-dial')).toHaveAttribute('aria-label', /Hiking 10:05 to 12:10, 11\.2 km, heart rate peaking at 141; Beach volley 17:30 to 19:22\.$/);
  await axe(page);
});

test('the dial without a legend (1.10.0-alpha.55, boards 135 and 136): the bezel, square-ended workouts, a bar in each tile, the ⓘ', async ({ page }) => {
  await page.clock.setFixedTime(at('19:27'));
  await seed(page, { today: 'both' });
  await page.goto('/#/today');
  await openMotion(page);
  const card = page.getByTestId('motion-card');
  await expect(card).toContainText('Today in Motion');
  // the legend is gone from the card; the ⓘ holds it
  await expect(page.getByText('Inner ring: last night, by stage')).toHaveCount(0);
  await expect(card.locator('.mo-leg')).toHaveCount(0);
  await expect(card.locator('.mo-dial .btk')).toHaveCount(24);
  await expect(card.locator('.mo-dial .btk--6')).toHaveCount(4);
  await expect(card).toBeVisible();
  expect(await card.locator('.mo-dial .wk').first().evaluate((e) => getComputedStyle(e).strokeLinecap)).toBe('butt');
  await expect(card.getByTestId('mo-work').locator('.mo-mini rect')).toHaveCount(2);
  const sheet = page.getByTestId('mo-info-sheet');
  await card.getByTestId('mo-info').click();
  await expect(sheet).toBeVisible();
  for (const w of ['The 24 hours', 'Outer ring: workouts', 'Inner ring: the night', 'The middle', 'Your usual']) await expect(sheet.getByText(w, { exact: true })).toBeVisible();
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(card.getByTestId('mo-info')).toBeFocused();
  // only the page in view has an ⓘ
  await expect(page.getByTestId('mo-info')).toHaveCount(1);
});

test('a scroll the person did not make keeps the day in view (1.10.0-alpha.55)', async ({ page }) => {
  await page.clock.setFixedTime(at('19:27'));
  await seed(page, { today: 'both' });
  await page.goto('/#/today');
  await openMotion(page);
  const card = page.getByTestId('motion-card');
  await expect(card).toContainText('Today in Motion');
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-testid="mo-pager"]')!.scrollLeft = 0; });
  await page.waitForTimeout(800);
  await expect(card).toContainText('Today in Motion');
  await page.screenshot({ fullPage: true });
  await page.waitForTimeout(800);
  await expect(card).toContainText('Today in Motion');
  // the arrow still moves it
  await card.getByTestId('mo-prev').click();
  await expect(page.getByTestId('motion-card')).toContainText('Yesterday in Motion');
});

test('this morning, before a workout: last night in the middle, and the pill says none yet', async ({ page }) => {
  await page.clock.setFixedTime(at('07:42'));
  await seed(page, { today: 'none' });
  await page.goto('/#/today');
  await openMotion(page);
  await expect(page.getByTestId('mo-lead')).toHaveText('No workout yet today');
  await expect(page.getByTestId('mo-big')).toHaveText('7 h 18');
  await expect(page.getByTestId('mo-sub')).toHaveText('asleep last night');
  await expect(page.getByTestId('mo-kcal')).toContainText('Workout kcal');
  await expect(page.getByTestId('mo-sleep')).toContainText('7 h 18');
  await expect(page.getByTestId('mo-dial')).toHaveAttribute('aria-label', 'Today as a 24-hour dial, up to 07:42. Asleep until 07:10.');
  await axe(page);
});

test('no watch and nothing from Health Connect: the dial is empty and says what a watch brings', async ({ page }) => {
  await seed(page, { watch: false, empty: true });
  await page.goto('/#/today');
  await openMotion(page);
  await expect(page.getByTestId('mo-lead')).toHaveText('Comes with a watch');
  await expect(page.getByTestId('mo-big')).toHaveText('—');
  await expect(page.getByTestId('mo-dial')).toHaveAttribute('aria-label', 'Today: no workouts or sleep in Health Connect.');
  await expect(page.getByTestId('mo-now')).toHaveCount(0);
  await axe(page);
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-motion-none')).toContainText('No workouts with distance or heart rate yet.');
  await page.goto('/#/today/month');
  await expect(page.getByTestId('month-motion-none')).toBeVisible();
  await page.goto('/#/today/sport');
  await expect(page.getByTestId('sport-empty')).toContainText('No workouts with distance or heart rate yet');
});

test('a peak near the dial’s edge: its number moves above the heart and stays on the card, clear of the spikes', async ({ page }) => {
  // a hike from 05:00, peaking near 06:00: the heart sits at the dial’s right edge
  await page.clock.setFixedTime(at('12:40'));
  await seed(page, { hikeAt: '05:00', peakIdx: 720 });
  await page.goto('/#/today');
  await openMotion(page);
  const dial = (await page.getByTestId('mo-dial').locator('svg').boundingBox())!;
  const pk = (await page.getByTestId('mo-peak').boundingBox())!;
  expect(pk.x).toBeGreaterThanOrEqual(dial.x);
  expect(pk.x + pk.width).toBeLessThanOrEqual(dial.x + dial.width);
  // and it touches no spike: none of the spikes' ends lies inside its box
  const ends = await page.locator('[data-testid="mo-dial-w"] line.spk').evaluateAll((ls) => ls.map((l) => (l as SVGLineElement).getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })));
  for (const e of ends) expect(e.x + e.w <= pk.x || pk.x + pk.width <= e.x || e.y + e.h <= pk.y || pk.y + pk.height <= e.y).toBe(true);
  await fits(page);
});

// ---------------------------------------------------------------- swiping between days, weeks and months (1.10.0-alpha.53)

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = (back: number) => { const d = new Date(`${dayOf(back)}T12:00:00`); return `${NAMES[d.getDay()]} ${d.getDate()} ${MON3[d.getMonth()]}`; };

/** A finger swipe, as touch events from the phone's screen: `dx` > 0 moves the finger to the right. */
async function swipe(page: Page, id: string, dx: number) {
  const el = page.getByTestId(id);
  await el.scrollIntoViewIfNeeded();
  const box = (await el.boundingBox())!;
  const x0 = box.x + box.width / 2 - dx / 2;
  const y = box.y + Math.min(400, box.height / 2);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / 12, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(900);
}

test('swipe right on Today: yesterday, then earlier days; the arrows step too, and the tick plays on Android', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { ticks: number[] }).ticks = [];
    navigator.vibrate = ((p: number) => { (window as unknown as { ticks: number[] }).ticks.push(p); return true; }) as typeof navigator.vibrate;
  });
  await page.clock.setFixedTime(at('12:40'));
  await seed(page);
  await page.goto('/#/today');
  await openMotion(page);
  await expect(page.getByTestId('mo-when')).toHaveText('Today, so far · 12:40');
  await expect(page.getByTestId('mo-next')).toBeDisabled();
  await swipe(page, 'mo-pager', 300);
  await expect(page.getByTestId('motion-card')).toContainText('Yesterday in Motion');
  await expect(page.getByTestId('mo-when')).toHaveText(dayLabel(1));
  await expect(page.getByTestId('mo-said')).toHaveText('Yesterday');
  // a past day: the whole day, no hand, and its own night
  await expect(page.getByTestId('mo-now')).toHaveCount(0);
  await expect(page.getByTestId('mo-big')).toHaveText(/\d h \d\d/);
  await expect(page.getByTestId('mo-sub')).toHaveText('asleep the night before');
  await expect(page.getByTestId('mo-lead')).toHaveText('No workout that day');
  expect(await page.evaluate(() => (window as unknown as { ticks: number[] }).ticks)).toEqual([8]);
  // only the page in view can be reached
  const pages = page.getByTestId('mo-pager').locator('.mo-page');
  await expect(pages).toHaveCount(3);
  await expect(page.getByTestId('mo-pager').locator('.mo-page[inert]')).toHaveCount(2);
  await axe(page);
  // the arrows: one more day back, then forward to today
  await page.getByTestId('mo-prev').click();
  await expect(page.getByTestId('mo-when')).toHaveText(dayLabel(2));
  await expect(page.getByTestId('mo-today')).toBeVisible();
  await page.getByTestId('mo-today').click();
  await expect(page.getByTestId('mo-when')).toHaveText('Today, so far · 12:40');
  await expect(page.getByTestId('mo-big')).toHaveText('11.2km');
  // a swipe the other way from today goes nowhere
  await swipe(page, 'mo-pager', -300);
  await expect(page.getByTestId('mo-when')).toHaveText('Today, so far · 12:40');
});

test('the tick can be turned off in Settings › Your App', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { ticks: number[] }).ticks = [];
    navigator.vibrate = ((p: number) => { (window as unknown as { ticks: number[] }).ticks.push(p); return true; }) as typeof navigator.vibrate;
  });
  await page.clock.setFixedTime(at('12:40'));
  await seed(page);
  await page.goto('/#/you/settings');
  const sw = page.getByTestId('haptics-switch');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await page.goto('/#/today');
  await openMotion(page);
  await swipe(page, 'mo-pager', 300);
  await expect(page.getByTestId('mo-said')).toHaveText('Yesterday');
  expect(await page.evaluate(() => (window as unknown as { ticks: number[] }).ticks)).toEqual([]);
});

test('weeks and months page back to the first stored workout, and no further', async ({ page }) => {
  await page.clock.setFixedTime(at('12:40'));
  await seed(page);
  await page.goto('/#/today/week');
  await expect(page.getByTestId('mo-next')).toBeDisabled();
  await swipe(page, 'mow-pager', 300);
  await expect(page.getByTestId('mow-said')).toHaveText(/^Last week /);
  await expect(page.getByTestId('week-motion')).toContainText('Last Week in Motion');
  await expect(page.getByTestId('mow-row').first()).not.toContainText('today');
  await page.getByTestId('mo-prev').click();
  await expect(page.getByTestId('mo-today')).toHaveText('Back to this week ›');
  // keep going back: the oldest seeded workout is 40 days ago, so the arrow stops within 7 steps
  for (let i = 0; i < 8 && (await page.getByTestId('mo-prev').isEnabled()); i++) await page.getByTestId('mo-prev').click();
  await expect(page.getByTestId('mo-prev')).toBeDisabled();
  const first = new Date(`${dayOf(40)}T12:00:00`);
  const mon = new Date(first);
  mon.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  await expect(page.getByTestId('mo-when')).toContainText(`${mon.getDate()}`);
  await axe(page);
  await page.goto('/#/today/month');
  await expect(page.getByTestId('mo-next')).toBeDisabled();
  await page.getByTestId('mo-prev').click();
  const last = new Date(`${dayOf(0)}T12:00:00`);
  last.setDate(1);
  last.setMonth(last.getMonth() - 1);
  await expect(page.getByTestId('mom-said')).toHaveText(new RegExp(`^${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][last.getMonth()]}`));
  await expect(page.getByTestId('mo-when')).toContainText(`1–`);
  await axe(page);
});

test('no stored days: nothing to swipe to', async ({ page }) => {
  await seed(page, { watch: false, empty: true });
  await page.goto('/#/today');
  await openMotion(page);
  await expect(page.getByTestId('mo-prev')).toBeDisabled();
  await expect(page.getByTestId('mo-next')).toBeDisabled();
  await expect(page.getByTestId('mo-pager').locator('.mo-page')).toHaveCount(1);
});

// ---------------------------------------------------------------- the week as a picture (board 128)

test('share the week: a square picture of its numbers, saved where the phone has no share sheet', async ({ page }) => {
  await page.clock.setFixedTime(at('12:40'));
  await seed(page);
  await page.goto('/#/today/week');
  await page.getByTestId('mo-prev').click();
  const span = (await page.getByTestId('mo-when').textContent())!;
  await page.getByTestId('mow-share').click();
  await expect(page).toHaveURL(/#\/today\/share$/);
  await expect(page.getByTestId('sub-crumb')).toHaveText('Home › Week › Share');
  const img = page.getByTestId('share-img');
  await expect(img).toHaveAttribute('alt', new RegExp(`^A square picture: My week in motion, ${span}\\.`));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('share-go').click()]);
  expect(dl.suggestedFilename()).toMatch(/^my-week-in-motion-\d{4}-\d\d-\d\d\.png$/);
  const file = await dl.path();
  const png = (await import('node:fs')).readFileSync(file!);
  // a PNG, 1080 by 1080
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBe(1080);
  await expect(page.getByTestId('share-said')).toHaveText('Saved as a picture in your downloads.');
  await axe(page);
});

test('share the week: the phone’s share sheet gets one PNG, and nothing else', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shared: { name: string; type: string; size: number }[][] };
    w.shared = [];
    navigator.canShare = () => true;
    navigator.share = async (d?: ShareData) => { w.shared.push((d?.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size }))); };
  });
  await page.clock.setFixedTime(at('12:40'));
  await seed(page);
  await page.goto('/#/today/week');
  await page.getByTestId('mow-share').click();
  await expect(page.getByTestId('share-img')).toBeVisible();
  await page.getByTestId('share-go').click();
  await expect(page.getByTestId('share-said')).toHaveText('Shared.');
  const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; type: string; size: number }[][] }).shared);
  expect(shared).toHaveLength(1);
  expect(shared[0]).toHaveLength(1);
  expect(shared[0]![0]!.type).toBe('image/png');
  expect(shared[0]![0]!.name).toMatch(/^my-week-in-motion-/);
});
