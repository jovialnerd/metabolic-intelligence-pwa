import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB, type Session, type WorkoutHrRow } from '../../src/data/db';
import { commitImport, planImport, undoImport } from '../../src/import/pipeline';
import { hrCurve, HR_STEP, parseHealthConnect, type HcRecord } from '../../src/import/sources/healthconnect';
import { clockText, curveStats, durationText, hrMaxFromWorkouts, joinWorkouts, sportName, zoneSeconds } from '../../src/train/workouts';

// Made-up workouts and heart rates only.

const POLAR = 'fi.polar.polarflow';
const WATCH = { type: 1, maker: 'Polar', model: 'Vantage V2' };
const START = '2026-12-12T18:02:00Z';
const at = (sec: number) => new Date(Date.parse(START) + sec * 1000).toISOString();

/** A 10-minute beach volley workout, and Polar's heart rate each second: 100 bpm, then 150 from minute 5. */
function records(opts: { hrEvery?: number; minutes?: number } = {}): HcRecord[] {
  const minutes = opts.minutes ?? 10, every = opts.hrEvery ?? 1;
  const samples = Array.from({ length: Math.floor((minutes * 60) / every) }, (_, i) => ({ time: at(i * every), bpm: i * every < 300 ? 100 : 150 }));
  return [
    { id: 'w1', origin: POLAR, method: 1, device: WATCH, type: 'ExerciseSession', start: START, end: at(minutes * 60), offset: '-05:00', exerciseType: 78, title: 'Beach volley', hrAvg: 125, hrMax: 150, activeKcal: 300, totalKcal: 380 },
    { id: 'h1', origin: POLAR, method: 1, device: WATCH, type: 'HeartRate', start: START, end: at(minutes * 60), offset: '-05:00', samples }
  ] as HcRecord[];
}

describe('workout heart-rate curves from Health Connect', () => {
  it('cuts Polar’s samples into 5-second slots inside the workout', () => {
    const p = parseHealthConnect({ records: records(), deletedIds: [] });
    expect(p.sessions).toHaveLength(1);
    expect(p.sessions[0]).toMatchObject({ kind: 'polar:Beach volley', kcal: 300, kcalKind: 'active', hrAvg: 125, hrMax: 150, externalId: 'hc:w1' });
    expect(p.workoutHr).toHaveLength(1);
    const c = p.workoutHr![0]!;
    expect(c).toMatchObject({ key: 'hc:w1', start: p.sessions[0]!.start, step: HR_STEP });
    expect(c.bpm).toHaveLength(120);
    expect(c.bpm.slice(0, 60).every((b) => b === 100)).toBe(true);
    expect(c.bpm.slice(60).every((b) => b === 150)).toBe(true);
    expect(p.skipped.map((s) => s.what)).not.toContain('heart-rate records from Polar Flow');
  });

  it('takes the curve the Android app sends with the workout, and refuses a malformed one', () => {
    const [w] = records();
    const sent = { ...w!, hrCurve: { step: 5, bpm: [0, 98.6, 101, 140] } } as HcRecord;
    expect(parseHealthConnect({ records: [sent], deletedIds: [] }).workoutHr).toEqual([{ key: 'hc:w1', start: expect.any(String), step: 5, bpm: [0, 99, 101, 140] }]);
    const bad = { ...w!, hrCurve: { step: 5, bpm: [90, 999] } } as HcRecord;
    expect(parseHealthConnect({ records: [bad], deletedIds: [] }).workoutHr).toBeUndefined();
  });

  it('leaves 0 for slots with no sample, and makes no curve from a few stray readings', () => {
    const w = { key: 'k', start: 's', from: Date.parse(START), to: Date.parse(START) + 60_000 };
    const c = hrCurve(w, [{ t: w.from, bpm: 90 }, { t: w.from + 2000, bpm: 110 }, { t: w.from + 30_000, bpm: 130 }, { t: w.to + 1000, bpm: 200 }])!;
    expect(c.bpm).toEqual([100, 0, 0, 0, 0, 0, 130, 0, 0, 0, 0, 0]);
    expect(hrCurve({ ...w, to: w.from + 600_000 }, [{ t: w.from, bpm: 90 }])).toBeNull();
  });

  it('a curve never makes a stored workout look changed; a longer curve replaces a shorter one; Undo removes it', async () => {
    const d = openPersonalDb('workouts-hr');
    opened.push(d);
    const sparse = parseHealthConnect({ records: records({ hrEvery: 20 }), deletedIds: [] });
    const first = await commitImport(d, await planImport(d, sparse));
    expect(first.sessionsAdded).toBe(1);
    expect((await d.workoutHr.get('hc:w1'))!.bpm.filter((b) => b > 0)).toHaveLength(30);

    const plan = await planImport(d, parseHealthConnect({ records: records(), deletedIds: [] }));
    expect(plan.addSessions).toHaveLength(0);
    expect(plan.held).toHaveLength(0);
    expect(plan.sessionDuplicates).toBe(1);
    expect(plan.addWorkoutHr).toHaveLength(1);
    const second = await commitImport(d, plan);
    expect((await d.workoutHr.get('hc:w1'))!.bpm.filter((b) => b > 0)).toHaveLength(120);

    expect((await planImport(d, parseHealthConnect({ records: records(), deletedIds: [] }))).addWorkoutHr).toEqual([]);
    await undoImport(d, second.batchId);
    expect(await d.workoutHr.get('hc:w1')).toBeUndefined();
    expect(await d.sessions.count()).toBe(1);
  });
});

const opened: PersonalDB[] = [];
afterEach(async () => {
  for (const d of opened.splice(0)) { d.close(); await Dexie.delete(d.name); }
});

const session = (id: number, start: string, extra: Partial<Session> = {}): Session => ({ id, start, kind: 'polar:Beach volley', source: 'polar', durationMin: 124, ...extra });
const curve = (key: string, start: string, bpm: number[]): WorkoutHrRow => ({ key, start, step: 5, bpm });

describe('workouts one by one', () => {
  it('time in Polar’s zones: under 50% counts in none, gaps in none', () => {
    // max 160: 79 (49%) none, 80 zone 1, 100 zone 2, 112 zone 3, 130 zone 4, 150 zone 5, 0 a gap
    expect(zoneSeconds([79, 80, 100, 112, 130, 150, 150, 0], 5, 160)).toEqual([5, 5, 5, 5, 10]);
  });

  it('lowest, mean and highest leave gaps out', () => {
    expect(curveStats([0, 90, 0, 120, 150])).toEqual({ min: 90, avg: 120, max: 150 });
    expect(curveStats([0, 0])).toBeNull();
  });

  it('joins each workout with its curve by Health Connect id, or by a start within 2 minutes; newest first', () => {
    const ws = joinWorkouts(
      [session(1, '2026-12-05T13:11:00-05:00', { externalId: 'polar-export-1' }), session(2, '2026-12-12T13:02:00-05:00', { externalId: 'hc:w1' }), session(3, '2026-11-28T13:00:00-05:00')],
      [curve('hc:w1', '2026-12-12T13:02:00-05:00', [120]), curve('hc:w0', '2026-12-05T13:12:30-05:00', [110])]
    );
    expect(ws.map((w) => w.s.id)).toEqual([2, 1, 3]);
    expect(ws.map((w) => w.hr?.key ?? null)).toEqual(['hc:w1', 'hc:w0', null]);
  });

  it('until a maximum is set, the highest heart rate in the last 12 months of workouts', () => {
    const ss = [session(1, '2026-12-01T10:00:00Z', { hrMax: 159 }), session(2, '2026-06-01T10:00:00Z', { hrMax: 166 }), session(3, '2025-06-01T10:00:00Z', { hrMax: 180 })];
    expect(hrMaxFromWorkouts(ss, '2026-12-12')).toBe(166);
    expect(hrMaxFromWorkouts([], '2026-12-12')).toBeNull();
  });

  it('names and times read like Polar’s', () => {
    expect(sportName('polar:Beach volley')).toBe('Beach volley');
    expect(sportName('polar:83')).toBe('Polar sport 83');
    expect(sportName('polar:type 78')).toBe('Workout (type 78)');
    expect(durationText(124.3)).toBe('2 h 04 min');
    expect(durationText(45)).toBe('45 min');
    expect(clockText(5504)).toBe('1:31:44');
    expect(clockText(1127)).toBe('18:47');
  });
});
