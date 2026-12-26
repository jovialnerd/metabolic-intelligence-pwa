import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { commitImport, liveRows, planImport, undoImport } from '../../src/import/pipeline';
import { localTime, nightDate, parseHealthConnect, type HcRecord, type HcSync } from '../../src/import/sources/healthconnect';
import type { ParsedImport, SessionRecord } from '../../src/import/types';

/**
 * A made-up phone shaped like the probe of 2026-12-11: Polar Flow workouts and staged nights,
 * one Withings scan (7 records at one moment), and the writers the rules skip. No real data.
 */

const POLAR = 'fi.polar.polarflow';
const WITHINGS = 'com.withings.wiscale2';
const WATCH = { type: 1, maker: 'Polar', model: 'Vantage V2' };
const SCALE = { type: 3, maker: 'Withings' };
const OFF = '-05:00';

function workout(id: string, start: string, end: string, exerciseType: number, title: string, extra: Partial<Extract<HcRecord, { type: 'ExerciseSession' }>> = {}): HcRecord {
  return { id, origin: POLAR, method: 1, device: WATCH, type: 'ExerciseSession', start, end, offset: OFF, exerciseType, title, ...extra };
}

const min = (iso: string, m: number) => new Date(Date.parse(iso) + m * 60_000).toISOString();

/** A night of stages laid end to end from `start`: [stage code, minutes]. */
function night(id: string, start: string, parts: [number, number][]): HcRecord {
  let t = start;
  const stages = parts.map(([stage, m]) => {
    const s = { start: t, end: min(t, m), stage };
    t = s.end;
    return s;
  });
  return { id, origin: POLAR, method: 2, device: WATCH, type: 'SleepSession', start, end: t, offset: OFF, stages };
}

function scan(prefix: string, time: string, weightKg = 81.234): HcRecord[] {
  const base = { origin: WITHINGS, method: 2, device: SCALE, time, offset: OFF };
  return [
    { ...base, id: `${prefix}-w`, type: 'Weight', kg: weightKg },
    { ...base, id: `${prefix}-f`, type: 'BodyFat', percent: 18.74 },
    { ...base, id: `${prefix}-b`, type: 'BoneMass', kg: 3.412 },
    { ...base, id: `${prefix}-h2o`, type: 'BodyWaterMass', kg: 47.91 },
    { ...base, id: `${prefix}-lbm`, type: 'LeanBodyMass', kg: 66.01 },
    { ...base, id: `${prefix}-bmr`, type: 'BasalMetabolicRate', kcalPerDay: 1781.6 },
    { origin: WITHINGS, method: 2, device: SCALE, id: `${prefix}-hr`, type: 'HeartRate', start: time, end: time, offset: OFF, samples: [{ time, bpm: 64 }] }
  ];
}

const PHONE: HcRecord[] = [
  workout('w1', '2026-12-10T23:30:33.725Z', '2026-12-11T00:15:33.725Z', 36, 'HIIT', { hrAvg: 131.4, hrMax: 168, activeKcal: 412.6, totalKcal: 480 }),
  workout('w2', '2026-12-06T15:00:00Z', '2026-12-06T18:00:00Z', 37, 'Hiking', { hrAvg: 112, hrMax: 151, activeKcal: 1020, distanceM: 11234.4 }),
  workout('w3', '2026-12-08T21:00:00Z', '2026-12-08T22:30:00Z', 78, 'Beach volley', { totalKcal: 700 }),
  // 00:10 to 05:57 local on Dec 10: light 60, awake 10, deep 45, REM 50, light 60, awake 11, unknown 1, deep 50 minutes
  night('n1', '2026-12-10T05:10:00Z', [[4, 60], [1, 10], [5, 45], [6, 50], [4, 60], [1, 11], [0, 1], [5, 50]]),
  ...scan('s1', '2026-12-11T15:04:31Z'),
  // skipped by the rules
  { id: 'p-wt', origin: POLAR, method: 0, type: 'Weight', time: '2026-12-07T09:02:15Z', offset: OFF, kg: 82 },
  { id: 'p-vo2', origin: POLAR, method: 0, type: 'Vo2Max', time: '2026-12-07T09:02:15Z', offset: OFF, value: 47, measurementMethod: 0 },
  { id: 'fb-wt', origin: 'com.fitbit.FitbitMobile', method: 3, type: 'Weight', time: '2026-12-11T03:03:43Z', offset: OFF, kg: 81 },
  { id: 'wi-ex', origin: WITHINGS, method: 2, type: 'ExerciseSession', start: '2026-12-09T12:00:00Z', end: '2026-12-09T12:30:00Z', offset: OFF, exerciseType: 79 },
  { id: 'ph-1', origin: 'com.android.healthconnect.phone.je9468', method: 2, device: { type: 2 }, type: 'Steps' } as unknown as HcRecord
];

const sync = (records: HcRecord[], deletedIds: string[] = []): HcSync => ({ records, deletedIds });

describe('Health Connect adapter', () => {
  const p = parseHealthConnect(sync(PHONE));

  it('turns Polar workouts into sessions, with the sport from Polar’s title', () => {
    expect(p.sessions).toHaveLength(3);
    const [hiit, hike, beach] = p.sessions;
    expect(hiit).toEqual({
      source: 'polar',
      start: '2026-12-10T18:30:33-05:00',
      end: '2026-12-10T19:15:33-05:00',
      kind: 'polar:HIIT',
      durationMin: 45,
      kcal: 413, // active calories first
      kcalKind: 'active',
      kcalTotal: 480, // and the total beside them (1.10.0-alpha.50)
      hrAvg: 131,
      hrMax: 168,
      device: 'Polar Vantage V2',
      externalId: 'hc:w1'
    });
    expect(hike).toMatchObject({ kind: 'polar:Hiking', durationMin: 180, distanceM: 11234 });
    expect(hike!.kcalTotal).toBeUndefined(); // only active calories: no total to show
    // Health Connect has no beach-volleyball type: 78 is plain Volleyball, so the title decides.
    expect(beach).toMatchObject({ kind: 'polar:Beach volley', kcal: 700, kcalKind: 'total' }); // total calories when active ones are missing
  });

  it('sums a night by stage: asleep is light + deep + REM, awake goes to sleep_wake, unknown counts for nothing', () => {
    const v = (m: string) => p.observations.find((o) => o.metric === m && o.date === '2026-12-10')?.value;
    expect(v('sleep_light')).toBe(120 * 60);
    expect(v('sleep_deep')).toBe(95 * 60);
    expect(v('sleep_rem')).toBe(50 * 60);
    expect(v('sleep_duration')).toBe((120 + 95 + 50) * 60);
    expect(v('sleep_wake')).toBe(21 * 60);
    // Bedtime and wake time: 00:10 and 04:57 local, as minutes from midnight of the night's date.
    expect(v('sleep_start')).toBe(10);
    expect(v('sleep_end')).toBe(297);
    expect(p.observations.filter((o) => o.metric.startsWith('sleep_')).every((o) => o.source === 'polar' && o.externalId === 'hc:n1')).toBe(true);
  });

  it('a night that began before midnight has a negative bedtime, filed under the morning you woke', () => {
    const late = parseHealthConnect(sync([night('n9', '2026-12-08T03:40:00Z', [[4, 300], [5, 120]])]));
    const v = (m: string) => late.observations.find((o) => o.metric === m)?.value;
    expect(late.observations.find((o) => o.metric === 'sleep_start')?.date).toBe('2026-12-08');
    expect(v('sleep_start')).toBe(-80); // 22:40 local the evening before
    expect(v('sleep_end')).toBe(340); // 05:40 local
  });

  it('stores a Withings scan as 7 readings at one local moment, lean body mass as fat-free mass', () => {
    const scanObs = p.observations.filter((o) => o.source === 'withings');
    expect(new Set(scanObs.map((o) => o.date))).toEqual(new Set(['2026-12-11T10:04:31']));
    const by = Object.fromEntries(scanObs.map((o) => [o.metric, o.value]));
    expect(by).toEqual({ weight: 81.23, fat_pct: 18.7, bone_mass: 3.41, body_water: 47.91, fat_free_mass: 66.01, bmr: 1782, hr_scale: 64 });
    expect(scanObs.find((o) => o.metric === 'bmr')?.estimate).toBe(true);
    expect(scanObs.find((o) => o.metric === 'weight')).toMatchObject({ originalValue: 81.234, originalUnit: 'kg', externalId: 'hc:s1-w' });
  });

  it('skips Polar profile values, Fitbit, Withings workouts and the phone’s own tracking, and says why', () => {
    expect(p.observations.some((o) => o.metric === 'vo2max_fitness_test')).toBe(false);
    expect(p.observations.filter((o) => o.metric === 'weight')).toHaveLength(1);
    const why = p.skipped.map((s) => `${s.what}: ${s.why}`);
    expect(why).toEqual(
      expect.arrayContaining([
        "1 body readings from Polar Flow: Polar's are profile settings",
        '1 body readings from Fitbit: body scans come from Withings only',
        '1 VO2max values from Polar Flow: they are profile settings, not a fitness test',
        '1 workouts from Withings: workouts come from Polar Flow only',
        '1 step records: steps are not used: each workout’s distance or peak heart rate is'
      ])
    );
    expect(p.rowsRead).toBe(3 + 1 + 7);
    expect(p.source).toBe('health-connect');
  });

  it('keeps a real fitness test, and the scale’s heart rate only as a single spot reading', () => {
    const q = parseHealthConnect(
      sync([
        { id: 't1', origin: POLAR, method: 1, device: WATCH, type: 'Vo2Max', time: '2026-12-01T12:00:00Z', offset: OFF, value: 48, measurementMethod: 2 },
        { id: 'h9', origin: POLAR, method: 1, device: WATCH, type: 'HeartRate', start: '2026-12-01T12:00:00Z', end: '2026-12-01T12:10:00Z', offset: OFF, samples: [{ time: '2026-12-01T12:00:00Z', bpm: 90 }, { time: '2026-12-01T12:00:01Z', bpm: 91 }] }
      ])
    );
    expect(q.observations).toMatchObject([{ metric: 'vo2max_fitness_test', value: 48, date: '2026-12-01T07:00:00', source: 'polar' }]);
    expect(q.skipped[0]?.why).toBe('only the heart rate during a workout is kept, as its curve');
  });

  it('files a night under the morning it ended, and keeps the longest sleep of a day', () => {
    expect(nightDate('2026-12-10T11:30:00Z', OFF)).toBe('2026-12-10'); // 22:30 to 06:30 local
    expect(localTime('2026-12-10T03:00:00Z', OFF)).toBe('2026-12-09T22:00:00');
    const q = parseHealthConnect(sync([night('a', '2026-12-10T04:00:00Z', [[4, 400]]), night('nap', '2026-12-10T19:00:00Z', [[4, 30]])]));
    expect(q.observations.find((o) => o.metric === 'sleep_duration')).toMatchObject({ value: 400 * 60, externalId: 'hc:a' });
    expect(q.skipped).toEqual([expect.objectContaining({ why: 'a longer sleep ends the same day; naps are not stored' })]);
  });

  it('passes deletions on as record ids', () => {
    expect(parseHealthConnect(sync([], ['w1', 's1-w'])).removals).toEqual(['hc:w1', 'hc:s1-w']);
  });
});

// ---------------------------------------------------------------- with the import pipeline

const opened: PersonalDB[] = [];
let n = 0;
function db(): PersonalDB {
  const d = openPersonalDb(`hc-${n++}`);
  opened.push(d);
  return d;
}
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
});

async function importAll(d: PersonalDB, parsed: ParsedImport, keep: (key: string) => boolean = () => false) {
  const plan = await planImport(d, parsed);
  const result = await commitImport(d, plan, new Set(plan.held.map((h) => h.key).filter(keep)));
  return { plan, result };
}

/** The same workout as a Polar export stores it: Polar's sport id as kind, training load, no Health Connect id. */
function exportWorkout(start: string, load = 80): SessionRecord {
  return { source: 'polar', start, end: '2026-12-10T19:15:33-05:00', kind: 'polar:12', durationMin: 45, load, kcal: 410, hrAvg: 131, hrMax: 168 };
}
const exportFile = (sessions: SessionRecord[], observations: ParsedImport['observations'] = [], source = 'polar'): ParsedImport => ({
  source,
  sourceLabel: source,
  fileName: `${source}-export.zip`,
  rowsRead: sessions.length + observations.length,
  observations,
  sessions,
  skipped: [],
  warnings: []
});

describe('Health Connect sync through the import pipeline', () => {
  it('a second sync of the same records adds nothing', async () => {
    const d = db();
    const first = await importAll(d, parseHealthConnect(sync(PHONE)));
    expect(first.result).toMatchObject({ sessionsAdded: 3, added: 7 + 7 });
    const again = await importAll(d, parseHealthConnect(sync(PHONE)));
    expect(again.result).toMatchObject({ sessionsAdded: 0, added: 0 });
    expect(again.plan.sessionDuplicates).toBe(3);
    expect(again.plan.duplicates).toBe(14);
  });

  it.each(['2026-12-10T18:30:33-05:00', '2026-12-10T18:30:00-05:00'])('a workout already imported from a Polar export (starting %s) is not stored again', async (start) => {
    const d = db();
    await importAll(d, exportFile([exportWorkout(start)]));
    const { plan } = await importAll(d, parseHealthConnect(sync(PHONE)));
    expect(plan.sessionDuplicates).toBe(1);
    expect(plan.addSessions.map((s) => s.kind)).toEqual(['polar:Hiking', 'polar:Beach volley']);
    expect(plan.held).toHaveLength(0);
  });

  it('an export imported after a sync takes the synced workout’s place, and Undo gives it back', async () => {
    const d = db();
    await importAll(d, parseHealthConnect(sync(PHONE)));
    const { plan, result } = await importAll(d, exportFile([exportWorkout('2026-12-10T18:30:33-05:00')]));
    expect(plan.replaceSessions).toHaveLength(1);
    expect(plan.held).toHaveLength(0);
    let live = liveRows(await d.sessions.toArray());
    expect(live).toHaveLength(3);
    expect(live.find((s) => s.start.startsWith('2026-12-10T18:30'))).toMatchObject({ kind: 'polar:12', load: 80 });
    await undoImport(d, result.batchId);
    live = liveRows(await d.sessions.toArray());
    expect(live.find((s) => s.start.startsWith('2026-12-10T18:30'))).toMatchObject({ kind: 'polar:HIIT', externalId: 'hc:w1' });
  });

  /** The test phone's night of 10 Dec as Polar's export stores it: Polar's own totals, no Health Connect id. */
  const exportNight = (values: Record<string, number>) =>
    Object.entries(values).map(([metric, value]) => ({ metric, date: '2026-12-10', value, unit: metric === 'sleep_efficiency' ? '%' : metric === 'sleep_start' || metric === 'sleep_end' ? 'min' : 's', source: 'polar', tier: 'F' as const }));
  const liveValue = async (d: PersonalDB, metric: string) => liveRows(await d.markerLogs.where('metric').equals(metric).toArray()).find((r) => r.date === '2026-12-10');

  it('an export’s night takes the place of the synced night’s values without asking, and Undo gives them back', async () => {
    const d = db();
    await importAll(d, parseHealthConnect(sync(PHONE)));
    expect(await liveValue(d, 'sleep_deep')).toMatchObject({ value: 5700, externalId: 'hc:n1' });
    // Polar's totals differ by a minute or two on two values; three are equal; efficiency only the export has.
    const night = exportNight({ sleep_duration: 16020, sleep_deep: 5640, sleep_rem: 3000, sleep_light: 7200, sleep_wake: 1260, sleep_efficiency: 91, sleep_start: 10, sleep_end: 296 });
    const { plan, result } = await importAll(d, exportFile([], night));
    expect(plan.held).toHaveLength(0);
    expect(plan.replaceValues.map((r) => r.obs.metric).sort()).toEqual(['sleep_deep', 'sleep_duration', 'sleep_end']);
    expect(plan.duplicates).toBe(4);
    expect(plan.add.map((o) => o.metric)).toEqual(['sleep_efficiency']);
    expect(await liveValue(d, 'sleep_deep')).toMatchObject({ value: 5640 });
    expect((await liveValue(d, 'sleep_deep'))?.externalId).toBeUndefined();
    expect(await liveValue(d, 'sleep_duration')).toMatchObject({ value: 16020 });
    expect(liveRows(await d.markerLogs.toArray()).filter((r) => r.date === '2026-12-10')).toHaveLength(8); // one row per value, none twice
    await undoImport(d, result.batchId);
    expect(await liveValue(d, 'sleep_deep')).toMatchObject({ value: 5700, externalId: 'hc:n1' });
    expect(await liveValue(d, 'sleep_efficiency')).toBeUndefined();
  });

  it('a synced night already stored from an export is not stored again, even when it differs by minutes', async () => {
    const d = db();
    await importAll(d, exportFile([], exportNight({ sleep_duration: 16020, sleep_deep: 5640, sleep_rem: 3000, sleep_light: 7200, sleep_wake: 1260, sleep_start: 12, sleep_end: 297 })));
    const { plan } = await importAll(d, parseHealthConnect(sync(PHONE)));
    expect(plan.held.filter((h) => h.obs?.metric.startsWith('sleep_'))).toEqual([]);
    expect(plan.add.filter((o) => o.metric.startsWith('sleep_'))).toEqual([]);
    expect(plan.replaceValues).toEqual([]);
    expect(await liveValue(d, 'sleep_deep')).toMatchObject({ value: 5640 });
  });

  it('only nights follow that rule: a weight that differs between a Withings export and the sync is still held', async () => {
    const d = db();
    await importAll(d, exportFile([], [{ metric: 'weight', date: '2026-12-11T10:04:31', value: 81.5, unit: 'kg', source: 'withings', tier: 'F' as const }], 'withings'));
    const { plan } = await importAll(d, parseHealthConnect(sync(scan('s1', '2026-12-11T15:04:31Z'))));
    expect(plan.held).toEqual([expect.objectContaining({ kind: 'changed', existingValue: 81.5 })]);
    expect(plan.replaceValues).toEqual([]);
  });

  it('a weigh-in already imported from a Withings export counts as a duplicate', async () => {
    const d = db();
    const csv = (metric: string, value: number) => ({ metric, date: '2026-12-11T10:04:31', value, unit: 'kg', source: 'withings', tier: 'F' as const });
    await importAll(d, exportFile([], [csv('weight', 81.23), csv('bone_mass', 3.41), csv('body_water', 47.91)], 'withings'));
    const { plan } = await importAll(d, parseHealthConnect(sync(scan('s1', '2026-12-11T15:04:31Z'))));
    expect(plan.duplicates).toBe(3);
    expect(plan.add.map((o) => o.metric).sort()).toEqual(['bmr', 'fat_free_mass', 'fat_pct', 'hr_scale']);
  });

  it('a value edited in Withings comes back held as a change', async () => {
    const d = db();
    await importAll(d, parseHealthConnect(sync(scan('s1', '2026-12-11T15:04:31Z'))));
    const { plan } = await importAll(d, parseHealthConnect(sync(scan('s1', '2026-12-11T15:04:31Z', 81.6))));
    expect(plan.held).toEqual([expect.objectContaining({ kind: 'changed', existingValue: 81.23 })]);
    expect(plan.held[0]?.obs?.value).toBe(81.6);
  });

  it('a deletion is held; kept, the workout and the reading are gone, and Undo brings them back', async () => {
    const d = db();
    await importAll(d, parseHealthConnect(sync(PHONE)));
    const parsed = parseHealthConnect(sync([], ['w3', 's1-w', 'never-stored']));
    const plan = await planImport(d, parsed);
    expect(plan.held.map((h) => h.kind)).toEqual(['removed', 'removed']);
    expect(plan.held.map((h) => h.reason)).toEqual([
      'Weight 81.23 kg of 2026-12-11 was deleted in Withings.',
      'The workout of 2026-12-08 16:00 was deleted in Polar Flow.'
    ]);
    const { batchId } = await commitImport(d, plan, new Set(plan.held.map((h) => h.key)));
    expect(liveRows(await d.sessions.toArray()).map((s) => s.kind).sort()).toEqual(['polar:HIIT', 'polar:Hiking']);
    expect(liveRows(await d.markerLogs.where('metric').equals('weight').toArray())).toHaveLength(0);
    await undoImport(d, batchId);
    expect(liveRows(await d.sessions.toArray())).toHaveLength(3);
    expect(liveRows(await d.markerLogs.where('metric').equals('weight').toArray())).toHaveLength(1);
  });

  it('a skipped deletion changes nothing', async () => {
    const d = db();
    await importAll(d, parseHealthConnect(sync(PHONE)));
    await importAll(d, parseHealthConnect(sync([], ['w3'])));
    expect(liveRows(await d.sessions.toArray())).toHaveLength(3);
  });

  it('Undo of a sync removes exactly that sync', async () => {
    const d = db();
    await importAll(d, exportFile([exportWorkout('2026-12-01T18:00:00-05:00')]));
    const { result } = await importAll(d, parseHealthConnect(sync(PHONE)));
    await undoImport(d, result.batchId);
    expect(await d.markerLogs.count()).toBe(0);
    expect(liveRows(await d.sessions.toArray()).map((s) => s.kind)).toEqual(['polar:12']);
  });
});

describe('withoutRemovals', () => {
  it('drops a tombstone, the row it removed and the rows that row replaced; keeps everything else', async () => {
    const { withoutRemovals } = await import('../../src/import/pipeline');
    const rows = [
      { id: 1, v: 'old' },
      { id: 2, v: 'changed', supersedes: 1 },
      { id: 3, v: 'tombstone', supersedes: 2, removed: true },
      { id: 4, v: 'other' },
      { id: 5, v: 'replaced elsewhere' },
      { id: 6, v: 'its replacement', supersedes: 5 }
    ];
    expect(withoutRemovals(rows).map((r) => r.id)).toEqual([4, 5, 6]);
  });
});
