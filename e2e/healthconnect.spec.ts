import AxeBuilder from '@axe-core/playwright';
import { strToU8, zipSync } from 'fflate';
import { expect, test, type Page } from '@playwright/test';

/** The Weekly review opens on last week on a Monday (by design); these checks are about this week. */
async function openReviewThisWeek(page: Page): Promise<void> {
  await page.goto('/#/insights');
  const next = page.getByTestId('week-next');
  await expect(next).toBeVisible();
  if (await next.isEnabled()) await next.click();
}


/**
 * Phase 1, step 3: a fake Metabolic Intelligence app (bridge protocol v2) syncs Health Connect into
 * the web app over a real MessageChannel. One workout, one night and one Withings scan, all made up,
 * dated today. Then every screen that shows them has to agree: Inputs, Today, Train, Insights, Profile.
 */

interface FakeApp {
  records: unknown[];
  deletedIds: string[];
  syncs: { full: boolean }[];
  acks: { ok: boolean; batchId: number | null }[];
}

/** Installs the fake app in the page and says hello the way Chrome delivers it: from android-app://<this host>. */
async function connectApp(page: Page, weightKg = 81.234, opts: { noAccess?: boolean; silent?: boolean } = {}) {
  await page.evaluate(([kg, o]) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const offMin = -new Date().getTimezoneOffset();
    const off = `${offMin < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offMin) / 60))}:${pad(Math.abs(offMin) % 60)}`;
    const at = (daysAgo: number, h: number, m: number) => {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      d.setHours(h, m, 0, 0);
      return d.toISOString();
    };
    const plus = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();
    const polar = { origin: 'fi.polar.polarflow', method: 1, device: { type: 1, maker: 'Polar', model: 'Vantage V2' } };
    const scale = { origin: 'com.withings.wiscale2', method: 2, device: { type: 3, maker: 'Withings' }, offset: off };
    // a night from 23:00 yesterday: light 240, deep 90, REM 60, awake 20 minutes; asleep 6 h 30 min
    let t = at(1, 23, 0);
    const stages = ([[4, 240], [5, 90], [1, 20], [6, 60]] as [number, number][]).map(([stage, m]) => {
      const s = { start: t, end: plus(t, m), stage };
      t = s.end;
      return s;
    });
    const weighIn = at(0, 0, 2);
    // The workout's heart-rate curve, as the Android app (1.0.3) sends it: 5-second means, 100 bpm for 15 min, 140 for 20, 160 for 10.
    const hrCurve = { step: 5, bpm: Array.from({ length: 540 }, (_, i) => (i < 180 ? 100 : i < 420 ? 140 : 160)) };
    const records = [
      { ...polar, id: 'w1', type: 'ExerciseSession', start: at(0, 0, 5), end: at(0, 0, 50), offset: off, exerciseType: 78, title: 'Beach volley', hrAvg: 128, hrMax: 165, activeKcal: 520, hrCurve },
      { ...polar, method: 2, id: 'n1', type: 'SleepSession', start: at(1, 23, 0), end: t, offset: off, stages },
      { ...scale, id: 's-w', type: 'Weight', time: weighIn, kg },
      { ...scale, id: 's-f', type: 'BodyFat', time: weighIn, percent: 18.7 },
      { ...scale, id: 's-b', type: 'BoneMass', time: weighIn, kg: 3.41 },
      { ...scale, id: 's-h2o', type: 'BodyWaterMass', time: weighIn, kg: 47.9 },
      { ...scale, id: 's-lbm', type: 'LeanBodyMass', time: weighIn, kg: 66.01 },
      { ...scale, id: 's-bmr', type: 'BasalMetabolicRate', time: weighIn, kcalPerDay: 1780 },
      { ...scale, id: 's-hr', type: 'HeartRate', start: weighIn, end: weighIn, samples: [{ time: weighIn, bpm: 64 }] },
      // skipped by the rules: Fitbit's typed-in weight
      { origin: 'com.fitbit.FitbitMobile', method: 3, id: 'fb', type: 'Weight', time: weighIn, offset: off, kg: 80 }
    ];
    const app = { records, deletedIds: [] as string[], syncs: [] as { full: boolean }[], acks: [] as { ok: boolean; batchId: number | null }[], noAccess: !!o.noAccess, silent: !!o.silent };
    const w = window as unknown as { __app: typeof app; __port: MessagePort };
    w.__app = app;
    const ch = new MessageChannel();
    w.__port = ch.port1;
    const reply = (x: object) => ch.port1.postMessage(JSON.stringify({ v: 2, ...x }));
    ch.port1.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.op === 'sync') {
        app.syncs.push({ full: m.full });
        if (app.silent) return;
        if (app.noAccess) return reply({ op: 'error', id: m.id, code: 'noAccess', message: 'No Health Connect access is allowed yet.' });
        reply({ op: 'records', sync: m.id, seq: 0, records: app.records });
        reply({ op: 'syncDone', id: m.id, count: app.records.length, deletedIds: app.deletedIds });
      } else if (m.op === 'ack') {
        app.acks.push({ ok: m.ok, batchId: m.batchId ?? null });
        reply({ op: 'acked', id: m.id });
      } else if (m.op === 'requestPermissions') {
        app.noAccess = false;
        reply({ op: 'permissions', id: m.id, granted: ['EXERCISE', 'SLEEP', 'WEIGHT'] });
      } else if (m.op === 'ping') reply({ op: 'pong', id: m.id });
      else reply({ op: 'error', id: m.id, code: 'unknownOp' });
    };
    const hello = { op: 'hello', shell: '1.0.0', hc: 'available', history: false, background: false, granted: ['EXERCISE', 'SLEEP', 'WEIGHT'], asked: 14, ops: ['ping', 'status', 'requestPermissions', 'sync', 'ack'], features: ['hrCurve'] };
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ v: 2, ...hello }), origin: `android-app://${location.host}`, ports: [ch.port2] }));
  }, [weightKg, opts] as const);
}

const fakeApp = (page: Page) => page.evaluate(() => (window as unknown as { __app: FakeApp }).__app);

test('no Health Connect card in a browser', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('source-polar')).toBeVisible();
  await expect(page.getByTestId('source-health-connect')).toHaveCount(0);
});

test('a sync on opening reaches every screen; Undo takes it back, Sync now brings it again', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('source-polar')).toBeVisible();
  await connectApp(page);

  const card = page.getByTestId('source-health-connect');
  await expect(card.getByTestId('hc-status')).toHaveText('SYNCED');
  await expect(card.getByTestId('hc-last')).toContainText('14 readings and 1 workout new');
  await expect.poll(async () => (await fakeApp(page)).acks).toEqual([{ ok: true, batchId: expect.any(Number) }]);
  await card.getByText('Skipped by the rules (1)').click();
  await expect(card.getByTestId('hc-skipped')).toContainText('1 body readings from Fitbit: body scans come from Withings only');
  await expect(page.getByTestId('status-polar')).toHaveText('FRESH');
  await expect(page.getByTestId('status-withings')).toHaveText('FRESH');
  // Board 121 (1.10.0-alpha.51): what came in today, each workout with its distance or peak, and the night
  const came = page.getByTestId('hc-came');
  await expect(came).toContainText('Beach volley, today 00:05 · peak 165 · 520 kcal active');
  await expect(came).toContainText('Sleep, last night · 6 h 30, with stages');
  await expect(page.getByTestId('hc-outside')).toContainText('The app syncs each time you open it');

  // Today: the night that ended this morning
  await page.goto('/#/today');
  await expect(page.getByTestId('signals-sleep')).toContainText('6 h 30 min'); // 1.10.0-alpha.37: last night on Night Signals
  // Today in Motion (board 117): the synced workout has no distance, so its peak leads; no usual yet
  // the dial (board 127, 1.10.0-alpha.52): the peak in the middle, beside your usual below it
  await expect(page.getByTestId('mo-big')).toHaveText('165bpm');
  await expect(page.getByTestId('mo-sub')).toHaveText('Peak · Beach volley');
  await expect(page.getByTestId('mo-lead')).toHaveText('Your usual peak shows after 3 workouts of this sport');
  await expect(page.getByTestId('mo-dial')).toHaveAttribute('aria-label', /Beach volley \d\d:\d\d to \d\d:\d\d/);
  await expect(page.getByTestId('mo-sleep')).toContainText('6 h 30');
  await expect(page.getByTestId('mo-src')).toContainText('Synced today'); // no source words since 1.10.0-alpha.67
  // Train: the workout this week
  await page.goto('/#/train');
  await expect(page.getByText(/1 sessions logged this week/)).toBeVisible();
  // Insights › weekly review: the same workout and weigh-in
  await openReviewThisWeek(page);
  await expect(page.getByTestId('data-polar')).toContainText('1 workout this week');
  await expect(page.getByTestId('data-withings')).toContainText('Reading this week');
  // Profile: the scan, fat-free mass included
  await page.goto('/#/markers/profile');
  await expect(page.getByText('weight kg').locator('..')).toContainText('81.2');
  await page.goto('/#/markers/profile/body');
  await expect(page.locator('label[for="f-fat_free_mass"]')).toContainText('last 66.01 kg');

  // Undo the sync: every screen goes back
  await page.goto('/#/markers/inputs');
  await card.getByTestId('hc-undo').click();
  await expect(card.getByTestId('hc-note')).toContainText('The last sync is undone');
  await expect(card.getByTestId('hc-last')).toContainText('(undone)');
  await expect(page.getByTestId('hc-came')).toHaveCount(0);
  await page.goto('/#/train');
  await expect(page.getByText(/0 sessions logged this week/)).toBeVisible();
  await page.goto('/#/markers/profile/body');
  await expect(page.locator('label[for="f-fat_free_mass"]')).not.toContainText('last');

  // Sync now asks for everything again, and it all comes back
  await page.goto('/#/markers/inputs');
  await card.getByTestId('hc-sync').click();
  // the undone line also says "14 readings and 1 workout new", so wait for the new one
  await expect(card.getByTestId('hc-last')).not.toContainText('(undone)');
  await expect(card.getByTestId('hc-last')).toContainText('14 readings and 1 workout new');
  await expect.poll(async () => (await fakeApp(page)).syncs).toEqual([{ full: false }, { full: true }]);
  await page.goto('/#/train');
  await expect(page.getByText(/1 sessions logged this week/)).toBeVisible();
});

test('a Polar export after a sync replaces the synced workout and night without asking; every screen shows one of each', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await connectApp(page);
  const card = page.getByTestId('source-health-connect');
  await expect(card.getByTestId('hc-last')).toContainText('14 readings and 1 workout new');

  // The same workout (today 00:05) and night (ending this morning) as Polar's export has them:
  // Polar's own totals, 3 minutes more sleep and deep sleep than the stages it wrote to Health Connect.
  const { day, off } = await page.evaluate(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, off: -d.getTimezoneOffset() };
  });
  const files = {
    [`training-session_${day}T00-05-00_e2e.json`]: JSON.stringify({ identifier: { id: 'e2e-1' }, startTime: `${day}T00:05:00`, stopTime: `${day}T00:50:00`, durationMillis: 2_700_000, calories: 530, timezoneOffsetMinutes: off, sport: { id: '49' }, trainingLoadReport: { cardioLoad: 88, muscleLoad: 640 }, physicalInformation: { sex: 'MALE', maximumHeartRate: 175, restingHeartRate: 55 } }),
    'sleep_result_1-e2e.json': JSON.stringify([{ night: day, evaluation: { sleepType: 'SLEEP_PLUS_STAGES', asleepDuration: 'PT6H33M', analysis: { efficiencyPercent: 92 }, phaseDurations: { wake: 'PT20M', rem: 'PT1H', light: 'PT4H', deep: 'PT1H33M', unknown: 'PT0S' } } }])
  };
  await page.goto('/#/markers/import');
  await page.getByTestId('import-file').setInputFiles({ name: 'Polar-data.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))) });
  await expect(page.getByTestId('recognised')).toHaveText('Recognised: Polar Export');
  await page.getByTestId('read').click();
  await expect(page.getByTestId('replaces')).toHaveText('1 workout, 2 sleep values');
  await expect(page.getByTestId('held')).toHaveText('0');
  await expect(page.getByTestId('duplicates')).toHaveText('3');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('done')).toBeVisible();

  await page.goto('/#/today');
  await expect(page.getByTestId('signals-sleep')).toContainText('6 h 33 min'); // 1.10.0-alpha.37: last night on Night Signals
  await page.goto('/#/train');
  await expect(page.getByText(/1 sessions logged this week/)).toBeVisible();
  await openReviewThisWeek(page);
  await expect(page.getByTestId('data-polar')).toContainText('1 workout this week');

  // Cardio Load (1.10.0-alpha.35): Polar's own number wins over the formula, the same on every screen, and Polar's
  // physical settings fill in the heart-rate settings until you type your own.
  await page.goto('/#/train/workouts');
  await expect(page.getByTestId('workout-row')).toHaveCount(1);
  await expect(page.getByTestId('workout-row')).toContainText('· cardio load 88');
  await expect(page.getByTestId('hrmax-now')).toHaveText('Now 175, from your workouts');
  await expect(page.getByTestId('hrrest-now')).toHaveText('Now 55, from your workouts');
  await expect(page.getByTestId('hrmax')).toContainText('Now A, from your workouts');
  await page.getByTestId('workout-row').click();
  await expect(page.getByTestId('wcell-cardio-load')).toContainText('88');
  await expect(page.getByTestId('wcell-cardio-load')).not.toContainText('Polar');
  await expect(page.getByTestId('wcell-muscle-load')).toContainText('640 kJ');
  await expect(page.getByTestId('workout-detail')).toContainText('of 175 bpm, from your workouts');
  await page.goto('/#/today');
  await expect(page.getByTestId('focus-cardio').getByTestId('cardio-today')).toHaveText('88');
});

test('a value changed in Withings waits for you; keeping it changes it everywhere', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await connectApp(page);
  const card = page.getByTestId('source-health-connect');
  await expect(card.getByTestId('hc-status')).toHaveText('SYNCED');
  // the same weigh-in, now 81.6 kg in Withings
  await page.evaluate(() => {
    const app = (window as unknown as { __app: { records: { id: string; kg?: number }[] } }).__app;
    app.records = app.records.filter((r) => r.id === 's-w').map((r) => ({ ...r, kg: 81.6 }));
  });
  await card.getByTestId('hc-sync').click();
  await expect(card.getByTestId('hc-last')).toContainText('nothing new');
  const item = card.getByTestId('hc-pending-item');
  await expect(item).toContainText('stored 81.23 kg, Withings now has 81.6 kg');
  await page.goto('/#/markers/profile');
  await expect(page.getByText('weight kg').locator('..')).toContainText('81.2');
  await page.goto('/#/markers/inputs');
  await card.getByRole('button', { name: 'Keep the new value' }).click();
  await expect(card.getByTestId('hc-pending')).toHaveCount(0);
  await page.goto('/#/markers/profile');
  await expect(page.getByText('weight kg').locator('..')).toContainText('81.6');
});

test('no access yet: the card offers Allow access, and the sync follows it', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('source-polar')).toBeVisible();
  await connectApp(page, 81.234, { noAccess: true });
  const card = page.getByTestId('source-health-connect');
  await expect(card.getByTestId('hc-error')).toContainText('no Health Connect access yet');
  await card.getByTestId('hc-allow').click();
  await expect(card.getByTestId('hc-status')).toHaveText('SYNCED');
  await expect(card.getByTestId('hc-last')).toContainText('14 readings and 1 workout new');
});

test('a sync the app does not answer shows where it is, and Stop ends it', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('source-polar')).toBeVisible();
  await connectApp(page, 81.234, { silent: true });
  const card = page.getByTestId('source-health-connect');
  await expect(card.getByTestId('hc-status')).toHaveText('SYNCING');
  await expect(card.getByTestId('hc-step')).toContainText('Asking the Android app to read Health Connect');
  await card.getByTestId('hc-stop').click();
  await expect(card.getByTestId('hc-status')).toHaveText('FAILED');
  await expect(card.getByTestId('hc-error')).toContainText('Stopped. It was waiting for the Android app to read Health Connect.');
  await expect(card.getByTestId('hc-sync')).toBeEnabled();
});

test('the spike app, which cannot sync, gets no sync and says so', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await expect(page.getByTestId('source-polar')).toBeVisible();
  await page.evaluate(() => {
    const ch = new MessageChannel();
    (window as unknown as { __port: MessagePort }).__port = ch.port1;
    const hello = { v: 1, op: 'hello', shell: '0.1.0', hc: 'available', history: true, background: true, granted: [], asked: 21 };
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(hello), origin: `android-app://${location.host}`, ports: [ch.port2] }));
  });
  await expect(page.getByTestId('hc-cannot')).toContainText('This Android app (0.1.0) cannot sync yet');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`accessibility (${scheme}): the Health Connect card`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/#/markers/inputs');
    await expect(page.getByTestId('source-polar')).toBeVisible();
    await connectApp(page);
    const card = page.getByTestId('source-health-connect');
    await expect(card.getByTestId('hc-status')).toHaveText('SYNCED');
    await card.getByText('Skipped by the rules (1)').click();
    const r = await new AxeBuilder({ page }).include('[data-testid="source-health-connect"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
}

test('each workout one by one: My Focus, Train › Workouts and its detail, with its heart-rate curve and Polar’s zones', async ({ page }) => {
  await page.goto('/#/markers/inputs');
  await connectApp(page);
  await expect(page.getByTestId('source-health-connect').getByTestId('hc-last')).toContainText('1 workout new');

  // My Focus: the latest workout, data only.
  await page.goto('/#/today');
  const focus = page.getByTestId('focus-workout');
  await expect(focus).toContainText('Latest Workout');
  await expect(focus).toContainText('Beach volley');
  await expect(focus).toContainText('45 min');
  await expect(focus).toContainText('128 bpm avg');
  await expect(focus).toContainText('165 max · 100 min');
  await expect(focus).toContainText('520 kcal');
  await expect(focus).toContainText('active');
  if (process.env.WORKOUT_SHOTS) {
    await focus.scrollIntoViewIfNeeded();
    await focus.screenshot({ path: `${process.env.WORKOUT_SHOTS}/focus.png` });
  }

  // Train › Week names workouts in words; Train › Workouts lists it.
  await page.goto('/#/train');
  await expect(page.getByTestId('week')).toContainText('1 workout · 45 min');
  await expect(page.getByTestId('week')).not.toContainText('Polar workouts come from its export');
  await page.getByRole('link', { name: 'Workouts', exact: true }).click();
  await expect(page).toHaveURL(/#\/train\/workouts$/);
  const row = page.getByTestId('workout-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Beach volley');
  await expect(row).toContainText(/\d\d:05–\d\d:50 · 45 min · 128 bpm avg · 520 kcal active/);
  if (process.env.WORKOUT_SHOTS) await page.screenshot({ path: `${process.env.WORKOUT_SHOTS}/list.png` });
  await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze().then((r) => expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]));

  // The detail: the numbers, the curve, and time in zones against the highest heart rate on record (165).
  await row.click();
  await expect(page).toHaveURL(/#\/train\/workout\/\d+$/);
  await expect(page.getByTestId('wcell-lowest')).toContainText('100 bpm');
  await expect(page.getByTestId('wcell-calories')).toContainText('active');
  await expect(page.getByTestId('workout-curve')).toBeVisible();
  await expect(page.getByTestId('workout-curve')).toHaveAttribute('aria-label', 'Heart rate over 45 minutes: lowest 100, average 131, highest 160 bpm');
  await expect(page.getByTestId('zone-2')).toContainText('15:00 · 33%');
  await expect(page.getByTestId('zone-4')).toContainText('20:00 · 44%');
  await expect(page.getByTestId('zone-5')).toContainText('10:00 · 22%');
  await expect(page.getByTestId('workout-detail')).toContainText('of 165 bpm, your highest');
  if (process.env.WORKOUT_SHOTS) {
    await page.screenshot({ path: `${process.env.WORKOUT_SHOTS}/detail.png` });
    const chart = page.getByTestId('workout-curve').locator('xpath=ancestor::section[1]');
    await chart.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `${process.env.WORKOUT_SHOTS}/curve.png` });
  }
  await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze().then((r) => expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]));

  // Your Polar maximum moves the zones: 100 bpm is now zone 1.
  await page.goto('/#/train/workouts');
  await page.getByTestId('hrmax-input').fill('175');
  await page.getByTestId('hrmax-save').click();
  await expect(page.getByTestId('hrmax-msg')).toHaveText('Saved: zones use 175 bpm.');
  await row.click();
  await expect(page.getByTestId('zone-1')).toContainText('15:00');
  await expect(page.getByTestId('zone-2')).toContainText('0:00');
  await expect(page.getByTestId('workout-detail')).toContainText('of 175 bpm');
  // Cardio Load waits for the resting heart rate and the curve.
  await expect(page.getByTestId('wcell-cardio-load')).toContainText('needs the settings on Workouts');
  await page.getByRole('link', { name: 'Back to Workouts' }).click();
  await expect(page).toHaveURL(/#\/train\/workouts$/);

  // Cardio Load (1.10.0-alpha.35): Banister's formula over the stored curve, the same number on the list, the detail and
  // My Focus. 15 min at 100, 20 at 140, 10 at 160 bpm, with 175 and 55 and curve A: 72.8.
  await expect(page.getByTestId('hrrest-now')).toHaveText('Not set');
  await expect(page.getByTestId('hrmax-now')).toHaveText('Now 175, typed here');
  await page.getByTestId('hrrest-input').fill('55');
  await page.getByTestId('hrcurve-a').click();
  await page.getByTestId('hrmax-save').click();
  await expect(page.getByTestId('hrmax-msg')).toHaveText('Saved: zones use 175 bpm.');
  await expect(page.getByTestId('hrrest-now')).toHaveText('Now 55, typed here');
  if (process.env.WORKOUT_SHOTS) await page.getByTestId('hrmax').screenshot({ path: `${process.env.WORKOUT_SHOTS}/hr-settings.png` });
  await expect(row).toContainText('· cardio load 73');
  await row.click();
  await expect(page.getByTestId('wcell-cardio-load')).toContainText('73');
  await expect(page.getByTestId('wcell-cardio-load')).toContainText('from heart rate');
  await page.goto('/#/today');
  const cardio = page.getByTestId('focus-cardio');
  await expect(cardio.getByTestId('cardio-today')).toHaveText('73');
  await expect(cardio.getByTestId('cardio-range')).toContainText('A range after 3 workouts with heart rate');
  await expect(cardio.getByTestId('cardio-status')).toContainText('Needs 3 workouts in 28 days');
  if (process.env.WORKOUT_SHOTS) {
    await cardio.scrollIntoViewIfNeeded();
    await cardio.screenshot({ path: `${process.env.WORKOUT_SHOTS}/cardio.png` });
  }
  await new AxeBuilder({ page }).include('[data-testid="focus-cardio"]').withTags(['wcag2a', 'wcag2aa']).analyze().then((r) => expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]));

  // Data & backup lists the curve.
  await page.goto('/#/today/data');
  await expect(page.getByTestId('table-counts')).toContainText('Workout heart-rate curves');
});
