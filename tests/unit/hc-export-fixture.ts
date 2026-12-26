import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { zipSync } from 'fflate';

/**
 * A made-up Health Connect export, built with the real export's table definitions (tests/fixtures/
 * hc-export-schema.sql) and invented values. It has the cases the real file of 2026-12-15 showed:
 * Polar workouts with second-by-second heart rate, staged nights, weekly Withings scans with the scale's
 * one-sample heart rate, a blood-pressure cuff, Withings copies of a workout and a night, Polar's profile
 * values, a Fitbit weigh-in, steps (not read) from Polar Flow, the phone and Withings, and a route. No real data.
 */

export const OFF = -18_000; // UTC−5, in seconds as Health Connect stores it

/** A record id: 16 bytes, version 3 as Health Connect makes them. */
export function uuidBytes(n: number): Uint8Array {
  const b = new Uint8Array(16);
  b[0] = 0x5a;
  b[1] = 0x11;
  b[6] = 0x30;
  b[8] = 0x80;
  new DataView(b.buffer).setUint32(12, n);
  return b;
}
export const uuidOf = (n: number) => `5a110000-0000-3000-8000-0000${n.toString(16).padStart(8, '0')}`;

export const APP = { gms: 1, phone: 3, withings: 4, polar: 5, fitbit: 7 } as const;
export const DEV = { none: 2, watch: 3, scale: 4, cuff: 5, phone: 6 } as const;

/** Ids of the records the tests look at. */
export const ID = {
  volley: 101,
  strength: 102,
  old: 103,
  withingsCopy: 104,
  night1: 201,
  night2: 202,
  withingsNight: 203,
  vo2Test: 301,
  vo2Profile: 302,
  bp: 401,
  outlierWeight: 905,
  /** Polar's day records are this plus the day of the month. */
  stepsPolar: 500,
  stepsPhoneMidnight: 601
} as const;

/** Polar Flow's whole days of steps (local dates); 2 December is still running in the export. */
export const STEPS_POLAR: [string, number][] = [
  ['2026-11-28', 6100],
  ['2026-11-29', 11250],
  ['2026-11-30', 9800],
  ['2026-12-01', 4300]
];

/** The scans' times and weights (g); the fifth is someone else on the scale. */
export const SCANS: [string, number][] = [
  ['2026-11-20T12:00:00Z', 85_000],
  ['2026-11-27T12:00:00Z', 84_800],
  ['2026-12-04T12:00:00Z', 84_600],
  ['2026-12-08T12:00:00Z', 64_000],
  ['2026-12-11T12:00:00Z', 84_500]
];

export interface ExportFixture {
  db: Uint8Array;
  zip: Uint8Array;
}

/** Second-by-second heart rate of the volleyball workout: 100 + (i mod 60) bpm. */
export const VOLLEY = { start: '2026-11-30T15:00:00Z', end: '2026-11-30T16:30:00Z', samples: 5400 };

/**
 * `shiftMs` moves every record by that much (an end-to-end test puts the newest scan at yesterday); the constants
 * above are the unshifted times.
 */
export function buildExport(opts: { extraWorkouts?: number; samplesPerWorkout?: number; shiftMs?: number } = {}): ExportFixture {
  const shift = opts.shiftMs ?? 0;
  const T = (iso: string) => Date.parse(iso) + shift;
  const dir = mkdtempSync(join(tmpdir(), 'mi-hcx-'));
  const path = join(dir, 'health_connect_export.db');
  try {
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = DELETE;');
    db.exec(readFileSync(join(process.cwd(), 'tests/fixtures/hc-export-schema.sql'), 'utf8'));
    const dev = db.prepare('INSERT INTO device_info_table (row_id, manufacturer, model, device_type) VALUES (?, ?, ?, ?)');
    dev.run(DEV.none, null, null, 0);
    dev.run(DEV.watch, 'Watchmaker', 'Model 2', 1);
    dev.run(DEV.scale, 'Scalemaker', null, 3);
    dev.run(DEV.cuff, 'Scalemaker', null, 0);
    dev.run(DEV.phone, 'Phonemaker', 'Phone 1', 2);
    const app = db.prepare('INSERT INTO application_info_table (row_id, package_name, app_name, app_icon) VALUES (?, ?, ?, ?)');
    app.run(APP.gms, 'com.google.android.gms', 'Google Play services', null);
    app.run(APP.phone, 'com.android.healthconnect.phone.abc123', null, null);
    // An icon larger than a page's share, so the row spills onto overflow pages.
    app.run(APP.withings, 'com.withings.wiscale2', 'Withings', new Uint8Array(6000).fill(7));
    app.run(APP.polar, 'fi.polar.polarflow', 'Polar Flow', new Uint8Array(900).fill(3));
    app.run(APP.fitbit, 'com.fitbit.FitbitMobile', 'Health', null);

    db.exec('BEGIN');
    const ex = db.prepare(
      'INSERT INTO exercise_session_record_table (row_id, uuid, last_modified_time, device_info_id, app_info_id, recording_method, start_time, start_zone_offset, end_time, end_zone_offset, exercise_type, title, has_route) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)'
    );
    const workout = (row: number, app: number, device: number, method: number, start: string, end: string, type: number, title: string | null) =>
      ex.run(row, uuidBytes(row), T(end) + 60_000, device, app, method, T(start), OFF, T(end), OFF, type, title);
    workout(ID.volley, APP.polar, DEV.watch, 1, VOLLEY.start, VOLLEY.end, 52, 'Beach volley');
    workout(ID.strength, APP.polar, DEV.watch, 1, '2026-12-02T23:00:00Z', '2026-12-02T23:45:00Z', 45, 'Strength training');
    workout(ID.old, APP.polar, DEV.watch, 1, '2026-06-01T14:00:00Z', '2026-06-01T15:00:00Z', 21, 'Hiking');
    workout(ID.withingsCopy, APP.withings, DEV.cuff, 2, VOLLEY.start, VOLLEY.end, 52, null);

    const interval = (table: string, column: string) =>
      db.prepare(`INSERT INTO ${table} (uuid, device_info_id, app_info_id, recording_method, start_time, start_zone_offset, end_time, end_zone_offset, ${column}) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)`);
    const active = interval('active_calories_burned_record_table', 'energy');
    const total = interval('total_calories_burned_record_table', 'energy');
    const dist = interval('distance_record_table', 'distance');
    let u = 10_000;
    active.run(uuidBytes(u++), DEV.watch, APP.polar, T(VOLLEY.start), OFF, T(VOLLEY.end), OFF, 500_000);
    // Half of this one falls inside the workout (16:15–16:45 against an end at 16:30): 30 of its 60 kcal count.
    active.run(uuidBytes(u++), DEV.watch, APP.polar, T('2026-11-30T16:15:00Z'), OFF, T('2026-11-30T16:45:00Z'), OFF, 60_000);
    total.run(uuidBytes(u++), DEV.watch, APP.polar, T(VOLLEY.start), OFF, T(VOLLEY.end), OFF, 650_000);
    dist.run(uuidBytes(u++), DEV.watch, APP.polar, T(VOLLEY.start), OFF, T(VOLLEY.end), OFF, 3000);
    active.run(uuidBytes(u++), DEV.watch, APP.polar, T('2026-12-02T23:00:00Z'), OFF, T('2026-12-02T23:45:00Z'), OFF, 300_000);
    // Fitbit's all-day calories: not read.
    total.run(uuidBytes(u++), DEV.none, APP.fitbit, T('2026-11-30T15:00:00Z'), OFF, T('2026-11-30T15:01:00Z'), OFF, 1500);
    // Steps, as the export of 2026-12-15 showed them: Polar Flow one record a day, local midnight to 23:59 (UTC−5
    // here), the last one still running; the phone's own counter in pieces, one across midnight; Withings. Read by
    // staging 1.10.0-alpha.50 only; since alpha.51 the reader leaves them out, and a test checks it.
    const stepsRec = db.prepare('INSERT INTO steps_record_table (uuid, device_info_id, app_info_id, recording_method, start_time, start_zone_offset, end_time, end_zone_offset, count) VALUES (?, ?, ?, 2, ?, ?, ?, ?, ?)');
    for (const [day, n] of STEPS_POLAR) stepsRec.run(uuidBytes(ID.stepsPolar + Number(day.slice(8, 10))), DEV.watch, APP.polar, T(`${day}T05:00:00Z`), OFF, T(`${day}T05:00:00Z`) + 1439 * 60_000, OFF, n);
    stepsRec.run(uuidBytes(ID.stepsPolar + 2), DEV.watch, APP.polar, T('2026-12-02T05:00:00Z'), OFF, T('2026-12-02T20:00:00Z'), OFF, 3000);
    stepsRec.run(uuidBytes(u++), DEV.phone, APP.phone, T('2026-11-30T15:00:00Z'), OFF, T('2026-11-30T16:00:00Z'), OFF, 4200);
    stepsRec.run(uuidBytes(ID.stepsPhoneMidnight), DEV.phone, APP.phone, T('2026-11-27T04:30:00Z'), OFF, T('2026-11-27T05:30:00Z'), OFF, 600);
    stepsRec.run(uuidBytes(u++), DEV.phone, APP.phone, T('2026-11-27T15:00:00Z'), OFF, T('2026-11-27T15:10:00Z'), OFF, 400);
    stepsRec.run(uuidBytes(u++), DEV.scale, APP.withings, T('2026-11-29T05:00:00Z'), OFF, T('2026-11-30T04:59:00Z'), OFF, 7000);
    const route = db.prepare('INSERT INTO exercise_route_table VALUES (?, ?, ?, ?, 5, 5, 80)');
    for (let i = 0; i < 50; i++) route.run(ID.volley, T(VOLLEY.start) + i * 1000, -79 + i / 1e5, 43 + i / 1e5);

    const hrRec = db.prepare(
      'INSERT INTO heart_rate_record_table (row_id, uuid, device_info_id, app_info_id, recording_method, start_time, start_zone_offset, end_time, end_zone_offset) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const hrSample = db.prepare('INSERT INTO heart_rate_record_series_table (parent_key, beats_per_minute, epoch_millis) VALUES (?, ?, ?)');
    let hrRow = 1;
    hrRec.run(hrRow, uuidBytes(500 + hrRow), DEV.watch, APP.polar, 1, T(VOLLEY.start), OFF, T(VOLLEY.end), OFF);
    for (let i = 0; i < VOLLEY.samples; i++) hrSample.run(hrRow, 100 + (i % 60), T(VOLLEY.start) + i * 1000);
    hrRow++;

    const sleep = db.prepare(
      'INSERT INTO sleep_session_record_table (row_id, uuid, device_info_id, app_info_id, recording_method, start_time, start_zone_offset, end_time, end_zone_offset) VALUES (?, ?, ?, ?, 2, ?, ?, ?, ?)'
    );
    const stage = db.prepare('INSERT INTO sleep_stages_table VALUES (?, ?, ?, ?)');
    const night = (row: number, app: number, device: number, start: string, parts: [number, number][]) => {
      const end = T(start) + parts.reduce((m, [, x]) => m + x, 0) * 60_000;
      sleep.run(row, uuidBytes(row), device, app, T(start), OFF, end, OFF);
      let t = T(start);
      for (const [code, m] of parts) {
        stage.run(row, t, t + m * 60_000, code);
        t += m * 60_000;
      }
    };
    // 23:30 → 06:10 local: light 120, deep 60, REM 90, awake 20, light 110 minutes.
    night(ID.night1, APP.polar, DEV.watch, '2026-12-01T04:30:00Z', [[4, 120], [5, 60], [6, 90], [1, 20], [4, 110]]);
    night(ID.night2, APP.polar, DEV.watch, '2026-12-02T05:00:00Z', [[4, 200], [5, 100], [6, 100], [1, 20]]);
    night(ID.withingsNight, APP.withings, DEV.cuff, '2026-12-01T04:40:00Z', [[4, 400]]);

    const inst = (table: string, column: string) =>
      db.prepare(`INSERT INTO ${table} (row_id, uuid, device_info_id, app_info_id, recording_method, time, zone_offset, ${column}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const weight = inst('weight_record_table', 'weight');
    const fat = inst('body_fat_record_table', 'percentage');
    const bone = inst('bone_mass_record_table', 'mass');
    const water = inst('body_water_mass_record_table', 'body_water_mass');
    const lean = inst('lean_body_mass_record_table', 'mass');
    const bmr = inst('basal_metabolic_rate_record_table', 'basal_metabolic_rate');
    SCANS.forEach(([time, g], i) => {
      const id = 900 + i + 1;
      const other = g < 70_000;
      weight.run(id, uuidBytes(id), DEV.scale, APP.withings, 1, T(time), OFF, g);
      fat.run(id, uuidBytes(id + 100), DEV.scale, APP.withings, 1, T(time), OFF, other ? 27.5 : 18.5);
      bone.run(id, uuidBytes(id + 200), DEV.scale, APP.withings, 1, T(time), OFF, other ? 2600 : 3400);
      water.run(id, uuidBytes(id + 300), DEV.scale, APP.withings, 1, T(time), OFF, other ? 33_000 : 47_000);
      lean.run(id, uuidBytes(id + 400), DEV.scale, APP.withings, 1, T(time), OFF, other ? 46_400 : 69_000);
      bmr.run(id, uuidBytes(id + 500), DEV.scale, APP.withings, 2, T(time), OFF, other ? 70 : 86);
      hrRec.run(hrRow, uuidBytes(500 + hrRow), DEV.scale, APP.withings, 1, T(time), OFF, T(time), OFF);
      hrSample.run(hrRow, 62 + i, T(time));
      hrRow++;
    });
    // Polar's profile values (no device, unknown method) and a Fitbit weigh-in typed by hand.
    weight.run(950, uuidBytes(950), DEV.none, APP.polar, 0, T('2026-10-01T09:00:00Z'), OFF, 85_100);
    weight.run(951, uuidBytes(951), DEV.none, APP.fitbit, 3, T('2026-12-11T03:00:00Z'), OFF, 85_000);
    db.prepare('INSERT INTO resting_heart_rate_record_table (uuid, device_info_id, app_info_id, recording_method, time, zone_offset, beats_per_minute) VALUES (?, ?, ?, 0, ?, ?, 51)').run(
      uuidBytes(960), DEV.none, APP.polar, T('2026-12-01T09:00:00Z'), OFF
    );
    const vo2 = db.prepare('INSERT INTO vo2_max_record_table (row_id, uuid, device_info_id, app_info_id, recording_method, time, zone_offset, measurement_method, vo2_milliliters_per_minute_kilogram) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    vo2.run(ID.vo2Test, uuidBytes(ID.vo2Test), DEV.watch, APP.polar, 1, T('2026-11-15T14:00:00Z'), OFF, 0, 47.5);
    vo2.run(ID.vo2Profile, uuidBytes(ID.vo2Profile), DEV.none, APP.polar, 0, T('2024-06-03T09:00:00Z'), OFF, 0, 46);
    // A blood-pressure cuff, which also writes its heart rate (not a scale's reading).
    db.prepare('INSERT INTO blood_pressure_record_table (row_id, uuid, device_info_id, app_info_id, recording_method, time, zone_offset, measurement_location, systolic, diastolic, body_position) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)').run(
      ID.bp, uuidBytes(ID.bp), DEV.cuff, APP.withings, T('2026-12-03T13:00:00Z'), OFF, '0', 124, 79, '0'
    );
    hrRec.run(hrRow, uuidBytes(500 + hrRow), DEV.cuff, APP.withings, 1, T('2026-12-03T13:00:00Z'), OFF, T('2026-12-03T13:00:00Z'), OFF);
    hrSample.run(hrRow, 66, T('2026-12-03T13:00:00Z'));
    hrRow++;

    // Optional bulk: a long history, for the timing test.
    const extra = opts.extraWorkouts ?? 0;
    const per = opts.samplesPerWorkout ?? 600;
    for (let k = 0; k < extra; k++) {
      const start = T('2024-12-01T15:00:00Z') + k * 86_400_000;
      const row = 20_000 + k;
      ex.run(row, uuidBytes(row), start, DEV.watch, APP.polar, 1, start, OFF, start + per * 1000, OFF, 52, 'Beach volley');
      hrRec.run(hrRow, uuidBytes(100_000 + hrRow), DEV.watch, APP.polar, 1, start, OFF, start + per * 1000, OFF);
      for (let i = 0; i < per; i++) hrSample.run(hrRow, 110 + (i % 30), start + i * 1000);
      hrRow++;
      night(40_000 + k, APP.polar, DEV.watch, new Date(start + 13 * 3_600_000).toISOString(), [[4, 240], [5, 90], [6, 90]]);
    }
    db.exec('COMMIT');
    db.close();
    const bytes = new Uint8Array(readFileSync(path));
    return { db: bytes, zip: zipSync({ 'health_connect_export.db': bytes }, { level: 6 }) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
