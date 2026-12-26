import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * 1.10.0-alpha.41, from Nova's phone on 19 December: after a beach-volley match the top of My Focus still showed the
 * morning briefing at 18:25, Three for Today said 0 of 3, and Cardio Load read 0 because the heart-rate settings were
 * missing. Now: Today So Far takes the top once the day's main workout has ended or from 18:00, the logged workout
 * ticks the training action (undo sticks), and Cardio Load asks for the settings instead of counting zero.
 * Made-up data only; the clock is set where the hour matters.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = localDay();
const ago = (n: number) => { const d = new Date(`${TODAY}T12:00:00`); d.setDate(d.getDate() - n); return localDay(d); };

const MORNING_HEADER = 'date,hrv_rmssd_ms,hr_night_bpm,breathing_rate_per_min,ans_charge,nightly_recharge_1to6,sleep_h,sleep_score,soreness_1to5,joints_1to5,energy_1to5,stress_1to5,note';

async function importFile(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name, mimeType, buffer });
  await page.getByTestId('read').click();
  await expect(page.getByTestId('check')).toBeVisible();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();
}

/** 48 steady mornings with check-ins for the last 29, today's included: a Steady status. */
async function steadyMornings(page: Page) {
  const rows = Array.from({ length: 48 }, (_, k) => {
    const i = 47 - k;
    const feel = i <= 28 ? '2,,4' : ',,';
    return `${ago(i)},${60 + 3 * ((k % 3) - 1)},${50 + 2 * ((k % 3) - 1)},,,,7.5,,${feel},,`;
  });
  await importFile(page, 'polar_daily.csv', 'text/csv', Buffer.from(`${MORNING_HEADER}\n${rows.join('\n')}\n`));
}

async function dayType(page: Page, type: 'training' | 'match' | 'rest') {
  await page.goto('/#/train');
  const wd = await page.evaluate(() => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()]!);
  await page.getByTestId(`type-${wd}-${type}`).click();
  await expect(page.getByTestId(`type-${wd}-${type}`)).toHaveAttribute('aria-pressed', 'true');
}

/** A fake Android app (bridge v2) sends one Polar workout through Health Connect, with its 5-second heart-rate curve. */
async function syncWorkout(page: Page, from: string, to: string) {
  await page.goto('/#/markers/inputs');
  await page.evaluate(([day, a, b]) => {
    const p2 = (n: number) => String(n).padStart(2, '0');
    const offMin = -new Date().getTimezoneOffset();
    const off = `${offMin < 0 ? '-' : '+'}${p2(Math.floor(Math.abs(offMin) / 60))}:${p2(Math.abs(offMin) % 60)}`;
    const iso = (hm: string) => new Date(`${day}T${hm}:00`).toISOString();
    const min = (Date.parse(iso(b)) - Date.parse(iso(a))) / 60_000;
    const n = Math.round((min * 60) / 5);
    const hrCurve = { step: 5, bpm: Array.from({ length: n }, (_, i) => (i < n / 3 ? 110 : i < (2 * n) / 3 ? 140 : 155)) };
    const polar = { origin: 'fi.polar.polarflow', method: 1, device: { type: 1, maker: 'Polar', model: 'Vantage V2' } };
    const records = [{ ...polar, id: 'w1', type: 'ExerciseSession', start: iso(a), end: iso(b), offset: off, exerciseType: 78, title: 'Beach volley', hrAvg: 132, hrMax: 157, activeKcal: 900, hrCurve }];
    const ch = new MessageChannel();
    (window as unknown as { __port: MessagePort }).__port = ch.port1;
    const reply = (x: object) => ch.port1.postMessage(JSON.stringify({ v: 2, ...x }));
    ch.port1.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.op === 'sync') {
        reply({ op: 'records', sync: m.id, seq: 0, records });
        reply({ op: 'syncDone', id: m.id, count: records.length, deletedIds: [] });
      } else if (m.op === 'ack') reply({ op: 'acked', id: m.id });
      else if (m.op === 'ping') reply({ op: 'pong', id: m.id });
      else reply({ op: 'error', id: m.id, code: 'unknownOp' });
    };
    const hello = { op: 'hello', shell: '1.0.0', hc: 'available', history: false, background: false, granted: ['EXERCISE', 'SLEEP', 'WEIGHT'], asked: 14, ops: ['ping', 'status', 'requestPermissions', 'sync', 'ack'], features: ['hrCurve'] };
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ v: 2, ...hello }), origin: `android-app://${location.host}`, ports: [ch.port2] }));
  }, [TODAY, from, to] as const);
  await expect(page.getByTestId('source-health-connect').getByTestId('hc-last')).toContainText('1 workout new');
}

async function axe(page: Page, sel: string) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).include(sel).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('Cardio Load asks for the heart-rate settings instead of reading zero, and the link opens the form', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T11:00:00`));
  await page.goto('/');
  await syncWorkout(page, '08:05', '09:20');

  await page.goto('/#/today');
  const card = page.getByTestId('focus-cardio');
  await expect(card.getByTestId('cardio-setup')).toContainText('Cardio Load needs your heart-rate settings. 1 workout in the last 28 days has heart rate but no Cardio Load yet');
  await expect(card.getByTestId('cardio-today')).toHaveCount(0); // no 0 that reads as a rest day
  await expect(card.getByTestId('cardio-status')).toHaveCount(0);
  await expect(card).toHaveAttribute('href', '#/train/workouts/settings');
  await page.goto('/#/today/week');
  await expect(page.getByTestId('week-cardio-wait')).toContainText('1 workout in the last 28 days waits for your heart-rate settings');

  // The workout's own page links to the same form.
  await page.goto('/#/train/workouts');
  await page.getByTestId('workout-row').first().click();
  await expect(page.getByTestId('wcell-cardio-load')).toContainText('needs the settings on Workouts');
  await page.getByTestId('workout-hr-settings').click();
  await expect(page).toHaveURL(/#\/train\/workouts\/settings$/);
  await expect(page.getByTestId('hrmax')).toBeFocused();
  await expect(page.getByTestId('hrmax')).toBeInViewport();

  await page.getByTestId('hrmax-input').fill('190');
  await page.getByTestId('hrrest-input').fill('50');
  await page.getByTestId('hrcurve-a').click();
  await page.getByTestId('hrmax-save').click();
  await expect(page.getByTestId('hrmax-msg')).toContainText('Saved');
  await expect(page.getByTestId('hrrest-now')).toHaveText('Now 50, typed here');

  // Now every screen has the same number.
  await page.goto('/#/today');
  const today = await card.getByTestId('cardio-today').textContent();
  expect(Number(today)).toBeGreaterThan(0);
  await expect(card.getByTestId('cardio-status')).toContainText('Needs 3 workouts in 28 days'); // one workout: no word yet (1.10.0-alpha.54 card)
  await page.goto('/#/train/workouts');
  await page.getByTestId('workout-row').first().click();
  await expect(page.getByTestId('wcell-cardio-load')).toContainText(today!);
  await expect(page.getByTestId('workout-hr-settings')).toHaveCount(0);
});

test('after the main workout, Today So Far takes the top; the training action ticks itself and an undo sticks', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await page.goto('/');
  await dayType(page, 'training');
  await steadyMornings(page);
  await syncWorkout(page, '13:08', '15:03'); // later today: not ended at 10:00

  // Morning: the briefing on top, nothing ticked yet.
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing')).toContainText('Morning briefing');
  await expect(page.getByTestId('today-so-far')).toHaveCount(0);
  await expect(page.getByTestId('actions-count')).toHaveText('0 of 3 done');

  // 15:30, the workout has ended.
  await page.clock.setFixedTime(new Date(`${TODAY}T15:30:00`));
  await page.reload();
  const top = page.getByTestId('today-so-far');
  await expect(top).toBeVisible();
  await expect(page.getByTestId('briefing')).toHaveCount(0);
  await expect(top.getByTestId('tsf-eyebrow')).toContainText('Today so far');
  await expect(top.getByTestId('tsf-eyebrow')).toContainText('Training day');
  const row = top.locator('[data-testid^="tsf-session-"]');
  await expect(row).toContainText('Beach Volley');
  await expect(row).toContainText('13:08–15:03 · 1 h 55 min');
  await expect(row.locator('[data-testid^="tsf-wait-"]')).toHaveAttribute('href', '#/train/workouts/settings');
  await expect(row.locator('[data-testid^="tsf-rate-"]')).toContainText('How hard was it? Rate it ›');
  await expect(top.getByTestId('tsf-bed')).toContainText('Lights out by');
  await expect(top.getByTestId('tsf-tomorrow')).toContainText('Tomorrow');
  await expect(top.getByTestId('tsf-morning')).toHaveText('This morning: Steady');
  await expect(top.getByTestId('tsf-briefing')).toHaveAttribute('href', '#/today/readiness');
  await axe(page, '[data-testid="today-so-far"]');

  // The workout ticked the training action.
  await expect(page.getByTestId('actions-count')).toHaveText('1 of 3 done');
  await expect(page.getByTestId('act-auto-0')).toContainText('Ticked from your logged workout: Beach Volley, 13:08–15:03.');
  // Undo it: it stays undone after a reload.
  await page.getByTestId('act-done-0').click();
  await expect(page.getByTestId('actions-count')).toHaveText('0 of 3 done');
  // The screen saves in the background: wait until the undo is stored before reloading (1.10.0-alpha.59; the
  // reload sometimes came first, about 1 run in 4).
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((ok, fail) => { const q = indexedDB.open('mi-personal'); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
        const row = await new Promise<{ value?: { undone?: string[] } } | undefined>((ok) => { const q = db.transaction('settings').objectStore('settings').get('today.actions'); q.onsuccess = () => ok(q.result); });
        db.close();
        return (row?.value?.undone ?? []).length;
      })
    )
    .toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByTestId('today-so-far')).toBeVisible();
  await expect(page.getByTestId('actions-count')).toHaveText('0 of 3 done');
  await expect(page.getByTestId('act-auto-0')).toHaveCount(0);

  // The Briefing tab keeps the morning briefing all day.
  await page.goto('/#/today/readiness');
  await expect(page.getByTestId('briefing')).toContainText('Morning briefing');
  await expect(page.getByTestId('today-so-far')).toHaveCount(0);
});

test('a match day says "after the match" once the match has ended, not "Game prep"', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T16:00:00`));
  await page.goto('/');
  await dayType(page, 'match');
  await steadyMornings(page);
  await syncWorkout(page, '13:08', '15:03');
  await page.goto('/#/today');
  await expect(page.getByTestId('tsf-eyebrow')).toContainText('Match day · after the match');
  await expect(page.getByTestId('act-auto-0')).toContainText('Beach Volley');
  await page.goto('/#/today/readiness');
  await expect(page.getByTestId('briefing')).toContainText('Match day');
  await expect(page.getByTestId('briefing')).not.toContainText('Game prep');
});

test('from 18:00 without a workout, Today So Far says so; before 18:00 the briefing stays', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T17:59:00`));
  await page.goto('/');
  await steadyMornings(page);
  await page.goto('/#/today');
  await expect(page.getByTestId('briefing')).toBeVisible();
  await page.clock.setFixedTime(new Date(`${TODAY}T18:30:00`));
  await page.reload();
  const top = page.getByTestId('today-so-far');
  await expect(top.getByTestId('tsf-none')).toContainText('No workout logged today');
  await expect(top.getByTestId('tsf-morning')).toHaveText('This morning: Steady');
  await expect(page.getByTestId('briefing')).toHaveCount(0);
});
