import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { commitImport, liveRows, planImport, undoImport } from '../../src/import/pipeline';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { LEGACY, MOST, POLAR, WITHINGS } from '../../src/import/sources/hc-choice';
import { offsetText, readHcExport, uuidText } from '../../src/import/sources/hc-export';
import { hcExport } from '../../src/import/sources/hc-export-source';
import { parseHealthConnect, type HcRecord } from '../../src/import/sources/healthconnect';
import { memoryFile, SqliteFile } from '../../src/import/sqlite';
import type { ParsedImport } from '../../src/import/types';
import { buildExport, ID, SCANS, uuidOf, VOLLEY, type ExportFixture } from './hc-export-fixture';

let fx: ExportFixture;
beforeAll(() => {
  fx = buildExport();
});

const read = (opts: Parameters<typeof readHcExport>[1] = {}) => readHcExport(new SqliteFile(memoryFile(fx.db)), opts).records;
const byId = (recs: HcRecord[], n: number) => recs.find((r) => r.id === uuidOf(n));

async function parseZip(opts: Parameters<typeof hcExport.parse>[1] = {}): Promise<ParsedImport> {
  const src = await openSource(new Blob([new Uint8Array(fx.zip)]), 'Health Connect.zip');
  return hcExport.parse(src, opts);
}

let dbs: PersonalDB[] = [];
let n = 0;
function freshDb(): PersonalDB {
  const d = openPersonalDb(`hcx-${n++}`);
  dbs.push(d);
  return d;
}
afterEach(async () => {
  for (const d of dbs) {
    d.close();
    await Dexie.delete(d.name);
  }
  dbs = [];
});

describe('Health Connect export: the database', () => {
  it('writes record ids and offsets as the Android app did', () => {
    expect(uuidText(new Uint8Array([0x5a, 0x11, 0, 0, 0, 0, 0x30, 0, 0x80, 0, 0, 0, 0, 0, 0, 0x65]))).toBe('5a110000-0000-3000-8000-000000000065');
    expect(uuidText(new Uint8Array(15))).toBeNull();
    expect(offsetText(-18_000, 0)).toBe('-05:00');
    expect(offsetText(19_800, 0)).toBe('+05:30');
    expect(offsetText(0, 0)).toBe('+00:00');
  });

  it('works out a workout’s totals and curve from its own app’s rows, as the phone did', () => {
    const w = byId(read(), ID.volley) as Extract<HcRecord, { type: 'ExerciseSession' }>;
    expect(w).toMatchObject({ origin: POLAR, method: 1, device: { type: 1, maker: 'Watchmaker', model: 'Model 2' }, offset: '-05:00', exerciseType: 52, title: 'Beach volley' });
    expect(w.start).toBe(new Date(VOLLEY.start).toISOString());
    // Samples 100 + (i mod 60): mean 129.5, maximum 159.
    expect(w.hrAvg).toBeCloseTo(129.5, 9);
    expect(w.hrMax).toBe(159);
    // 500 kcal inside, plus half of a 60 kcal row that crosses the end.
    expect(w.activeKcal).toBeCloseTo(530, 9);
    expect(w.totalKcal).toBeCloseTo(650, 9);
    expect(w.distanceM).toBe(3000);
    expect(w.hrCurve!.step).toBe(5);
    expect(w.hrCurve!.bpm).toHaveLength(1080);
    expect(w.hrCurve!.bpm.slice(0, 3)).toEqual([102, 107, 112]);
    expect(w.hrCurve!.bpm[12]).toBe(102);
    // The Withings copy of the same workout gets nothing from Polar's rows.
    const copy = byId(read(), ID.withingsCopy) as Extract<HcRecord, { type: 'ExerciseSession' }>;
    expect(copy.hrAvg).toBeUndefined();
    expect(copy.activeKcal).toBeUndefined();
    const strength = byId(read(), ID.strength) as Extract<HcRecord, { type: 'ExerciseSession' }>;
    expect(strength.activeKcal).toBeCloseTo(300, 9);
    expect(strength.hrAvg).toBeUndefined();
    expect(strength.hrCurve).toBeUndefined();
  });

  it('reads nights with stages, body readings in kg and kcal/day, and leaves profile values without a device', () => {
    const recs = read();
    const n1 = byId(recs, ID.night1) as Extract<HcRecord, { type: 'SleepSession' }>;
    expect(n1.stages.map((s) => s.stage)).toEqual([4, 5, 6, 1, 4]);
    const weights = recs.filter((r) => r.type === 'Weight') as Extract<HcRecord, { kg: number }>[];
    expect(weights.filter((w) => w.origin === WITHINGS).map((w) => w.kg)).toEqual(SCANS.map(([, g]) => g / 1000));
    const profile = weights.find((w) => w.origin === POLAR)!;
    expect(profile.device).toBeUndefined();
    expect(profile.method).toBe(0);
    const bmr = recs.find((r) => r.type === 'BasalMetabolicRate') as Extract<HcRecord, { type: 'BasalMetabolicRate' }>;
    expect(bmr.kcalPerDay).toBeCloseTo((86 * 86_400) / 4184, 6);
    // One-sample heart-rate records go on (5 scale readings and the cuff's); the workout's series does not.
    const hr = recs.filter((r) => r.type === 'HeartRate') as Extract<HcRecord, { type: 'HeartRate' }>[];
    expect(hr).toHaveLength(6);
    expect(hr.every((h) => h.samples.length === 1)).toBe(true);
    expect(hr.filter((h) => h.device?.type === 3)).toHaveLength(5);
    // Steps, routes and resting heart rate are not read (steps: 1.10.0-alpha.51, as the app's own sync does not bring them).
    expect(new Set(recs.map((r) => r.type))).toEqual(new Set(['ExerciseSession', 'SleepSession', 'Weight', 'BoneMass', 'BodyWaterMass', 'LeanBodyMass', 'BodyFat', 'BasalMetabolicRate', 'HeartRate', 'BloodPressure', 'Vo2Max']));
  });

  it('reads only workouts on or after the chosen date', () => {
    expect(read().filter((r) => r.type === 'ExerciseSession')).toHaveLength(4);
    expect(read({ sessionsSince: '2026-11-01' }).filter((r) => r.type === 'ExerciseSession').map((r) => r.id)).not.toContain(uuidOf(ID.old));
  });
});

describe('Health Connect export: the import', () => {
  it('is recognised from the ZIP’s index and summarised before anything is unpacked', async () => {
    const src = await openSource(new Blob([new Uint8Array(fx.zip)]), 'Health Connect.zip');
    const hit = recognise(src)!;
    expect(hit.adapter.id).toBe('hcexport');
    expect(hit.confidence).toBeGreaterThan(0.9);
    const sum = hit.adapter.summarise(src);
    expect(sum.title).toBe('Health Connect export');
    expect(sum.lines.join(' ')).toMatch(/Not read: steps, routes \(GPS\)/);
  });

  it('applies the same rules as the sync: one app per kind, profile values and other apps skipped', async () => {
    const steps: string[] = [];
    const p = await parseZip({ onProgress: (d, t, unit) => steps.push(`${d}/${t} ${unit}`) });
    expect(p.source).toBe('hcexport');
    expect(p.sourceLabel).toBe('Health Connect export');
    expect(p.totalsWorkedOut).toBe(true);
    expect(steps.some((s) => s.endsWith('MB unpacked'))).toBe(true);
    expect(steps.at(-1)).toBe('8/8 kinds of data read');
    expect(p.sessions.map((s) => s.externalId)).toEqual([uuidOf(ID.volley), uuidOf(ID.strength), uuidOf(ID.old)].map((u) => `hc:${u}`));
    expect(p.sessions[0]).toMatchObject({ source: 'polar', kind: 'polar:Beach volley', durationMin: 90, hrAvg: 130, hrMax: 159, kcal: 530, kcalKind: 'active', distanceM: 3000, device: 'Watchmaker Model 2' });
    expect(p.workoutHr).toHaveLength(1);
    expect(p.workoutHr![0]!.key).toBe(`hc:${uuidOf(ID.volley)}`);
    const count = (m: string) => p.observations.filter((o) => o.metric === m).length;
    expect(count('sleep_duration')).toBe(2);
    expect(p.observations.find((o) => o.metric === 'sleep_duration' && o.date === '2026-12-01')!.value).toBe(380 * 60);
    expect(count('weight')).toBe(5);
    expect(count('hr_scale')).toBe(5);
    expect(count('bp_systolic')).toBe(1);
    // 47.5 rounds to the metric's whole number, as through the sync.
    expect(p.observations.filter((o) => o.metric === 'vo2max_fitness_test').map((o) => o.value)).toEqual([48]);
    expect(p.observations.every((o) => o.externalId?.startsWith('hc:'))).toBe(true);
    expect(p.sessions[0]!.kcalTotal).toBe(650);
    const skipped = p.skipped.map((s) => `${s.what}: ${s.why}`);
    expect(skipped).toEqual(
      expect.arrayContaining([
        '1 workouts from Withings: workouts come from Polar Flow only',
        '1 nights from Withings: sleep comes from Polar Flow only',
        "1 body readings from Polar Flow: Polar's are profile settings",
        '1 VO2max values from Polar Flow: they are profile settings, not a fitness test',
        '1 body readings from Fitbit: body scans come from Withings only'
      ])
    );
    expect(skipped.some((s) => s.startsWith('1 heart-rate records from Withings'))).toBe(true);
    expect(p.hc!.sources.choice).toEqual(LEGACY);
  });

  it('settles “most data” on the apps with the most records, counting a second export of the same data once', async () => {
    const p = await parseZip({ hc: { sources: { choice: MOST, from: 'new' }, tally: {} } });
    expect(p.hc!.sources).toEqual({ choice: { workouts: POLAR, sleep: POLAR, heart: WITHINGS, body: WITHINGS, bp: WITHINGS }, from: 'new' });
    // Workouts count the fitness test with the sessions (3 + 1); Polar's profile VO₂max does not count.
    expect(p.hc!.tally.workouts).toEqual({ [POLAR]: 4, [WITHINGS]: 1 });
    const again = await parseZip({ hc: p.hc! });
    expect(again.hc!.tally).toEqual(p.hc!.tally);
  });

  it('imports once: a second import of the same export adds nothing, and Undo takes out that batch only', async () => {
    const db = freshDb();
    const first = await planImport(db, await parseZip());
    expect(first.addSessions).toHaveLength(3);
    // The scan of someone else waits for Keep or Skip with its other readings: weight, fat, bone, water, lean, BMR, heart rate.
    expect(first.held.filter((h) => h.kind === 'unusual')).toHaveLength(7);
    expect(first.held.find((h) => h.obs?.metric === 'weight')!.reason).toMatch(/^64 kg is 24% below your other weigh-ins around then \(84\.\d kg\)\. Someone else on the scale, or a typo\?$/);
    const r1 = await commitImport(db, first);
    expect(r1.sessionsAdded).toBe(3);
    const second = await planImport(db, await parseZip());
    expect(second.add).toHaveLength(0);
    expect(second.addSessions).toHaveLength(0);
    expect(second.held.filter((h) => h.kind !== 'unusual')).toHaveLength(0);
    expect(second.sessionDuplicates).toBe(3);
    await undoImport(db, r1.batchId);
    expect(liveRows(await db.sessions.toArray())).toHaveLength(0);
    expect(liveRows(await db.markerLogs.toArray())).toHaveLength(0);
    expect(await db.workoutHr.count()).toBe(0);
  });

  it('meets a phone that synced through the Android app without duplicates or false changes', async () => {
    const db = freshDb();
    // What the sync stored: the same records, with Health Connect's own totals (truncated, rounded).
    const fromExport = read();
    const synced = fromExport.map((r) => (r.type === 'ExerciseSession' && r.id === uuidOf(ID.volley) ? { ...r, hrAvg: 129, activeKcal: 529.6, hrCurve: undefined } : r));
    const sync = parseHealthConnect({ records: synced, deletedIds: [] });
    const syncPlan = await planImport(db, sync);
    await commitImport(db, syncPlan, new Set(syncPlan.held.map((h) => h.key)));
    const plan = await planImport(db, await parseZip());
    expect(plan.add).toHaveLength(0);
    expect(plan.addSessions).toHaveLength(0);
    expect(plan.held).toHaveLength(0);
    // The curve the sync lacked is filled in.
    expect(plan.addWorkoutHr?.map((c) => c.key)).toEqual([`hc:${uuidOf(ID.volley)}`]);
    // A real change at the source is still held.
    const edited = parseHealthConnect({ records: fromExport.map((r) => (r.type === 'ExerciseSession' && r.id === uuidOf(ID.volley) ? { ...r, hrAvg: 140 } : r)), deletedIds: [] });
    const p2 = await planImport(db, { ...edited, totalsWorkedOut: true });
    expect(p2.held.map((h) => h.kind)).toEqual(['changed']);
  });

  it('reads two years of daily workouts and nights quickly', async () => {
    const big = buildExport({ extraWorkouts: 730, samplesPerWorkout: 600 });
    const t0 = performance.now();
    const p = await hcExport.parse(await openSource(new Blob([new Uint8Array(big.zip)]), 'Health Connect.zip'));
    const ms = performance.now() - t0;
    expect(p.sessions).toHaveLength(733);
    expect(p.workoutHr).toHaveLength(731);
    // 730 + 2 nights, but the last generated one ends the same morning as a fixture night: the longer stays.
    expect(p.observations.filter((o) => o.metric === 'sleep_duration').length).toBe(731);
    expect(ms).toBeLessThan(15_000);
  }, 60_000);

  it('says plainly when an export is empty', async () => {
    const empty = buildExport();
    // An export with no records at all: Health Connect's first export can be empty.
    const src = await openSource(new Blob([new Uint8Array((await import('fflate')).zipSync({ 'health_connect_export.db': stripRecords(empty.db) }))]), 'Health Connect.zip');
    const p = await hcExport.parse(src);
    expect(p.warnings.join(' ')).toMatch(/first export can be empty/);
    expect(p.observations).toHaveLength(0);
  });
});

describe('Health Connect export: sleep stages and workout calories (1.10.0-alpha.50)', () => {
  it('leaves steps out: no step rows, whatever the export holds', async () => {
    const p = await parseZip();
    expect(p.observations.filter((o) => o.metric === 'steps')).toEqual([]);
    expect(p.skipped.some((s) => /step/.test(s.what))).toBe(false);
  });

  it('stores each night’s stages in time order once, and Undo takes them out', async () => {
    const db = freshDb();
    const p = await parseZip();
    expect(p.sleepStages).toHaveLength(2);
    const n1 = p.sleepStages!.find((s) => s.key === `hc:${uuidOf(ID.night1)}`)!;
    expect(n1.date).toBe('2026-12-01');
    expect(n1.start.endsWith('-05:00')).toBe(true);
    expect(n1.segs.map((x) => x[2])).toEqual(['l', 'd', 'r', 'w', 'l']);
    expect(n1.segs.every(([a, b], i) => b > a && (i === 0 || a >= n1.segs[i - 1]![1]))).toBe(true);
    const plan = await planImport(db, p);
    expect(plan.addSleepStages).toHaveLength(2);
    const r = await commitImport(db, plan);
    expect(await db.sleepStages.count()).toBe(2);
    expect((await planImport(db, await parseZip())).addSleepStages).toHaveLength(0);
    await undoImport(db, r.batchId);
    expect(await db.sleepStages.count()).toBe(0);
  });

  it('adds the total calories to a workout stored before with its active calories only', async () => {
    const db = freshDb();
    const p = await parseZip();
    const old = { ...p, sessions: p.sessions.map(({ kcalTotal: _t, ...s }) => s) };
    await commitImport(db, await planImport(db, old));
    const plan = await planImport(db, p);
    expect(plan.addSessions).toHaveLength(0);
    expect(plan.labelSessions?.map((l) => l.kcalTotal)).toEqual([650]);
    await commitImport(db, plan);
    expect((await db.sessions.toArray()).find((s) => s.kind === 'polar:Beach volley')!.kcalTotal).toBe(650);
  });
});

/** The fixture's database with every record table emptied. */
function stripRecords(bytes: Uint8Array): Uint8Array {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  const fs = require('node:fs') as typeof import('node:fs');
  const os = require('node:os') as typeof import('node:os');
  const path = require('node:path') as typeof import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mi-hcx-empty-'));
  const p = path.join(dir, 'x.db');
  fs.writeFileSync(p, bytes);
  const db = new DatabaseSync(p);
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '%record_table'").all() as { name: string }[]).map((t) => t.name);
  for (const t of tables) db.exec(`DELETE FROM ${t}`);
  db.exec('VACUUM');
  db.close();
  const out = new Uint8Array(fs.readFileSync(p));
  fs.rmSync(dir, { recursive: true, force: true });
  return out;
}
