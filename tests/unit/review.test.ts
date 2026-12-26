import { describe, expect, it } from 'vitest';
import type { MarkerLog, Session } from '../../src/data/db';
import { changeItems, dataRows, defaultReviewMonday, recoverySummary, reviewWeek, weekLabel } from '../../src/today/review';
import { addDays } from '../../src/train/plan';

const row = (metric: string, date: string, value: number, extra: Partial<MarkerLog> = {}): MarkerLog => ({
  metric, date, value, unit: metric === 'hr_night' ? 'bpm' : 'ms', source: 'polar', tier: 'F', ...extra
});
const session = (start: string, extra: Partial<Session> = {}): Session => ({ start, kind: 'polar:1', durationMin: 60, source: 'polar', ...extra });

/** Steady nights before the week: HRV 60 ms, night HR 50 bpm, from `from` up to the day before `to`. */
function history(from: string, to: string): MarkerLog[] {
  const out: MarkerLog[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) {
    const wobble = (Number(d.slice(8, 10)) % 3) - 1; // −1, 0, +1 so the band has a spread
    out.push(row('hrv_rmssd_night', d, 60 + 2 * wobble), row('hr_night', d, 50 + wobble));
  }
  return out;
}

/** Morning check-ins (1.10.0-alpha.37: the status is set at the end of the check-in): energy and soreness each day. */
function checkins(from: string, to: string, energy = 4, soreness = 2): MarkerLog[] {
  const out: MarkerLog[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) out.push(row('energy', d, energy, { source: 'self', unit: 'score 1–5' }), row('soreness', d, soreness, { source: 'self', unit: 'score 1–5' }));
  return out;
}

describe('review week', () => {
  it('counts the days so far in a running week, and all seven in a past one', () => {
    expect(reviewWeek('2026-12-07', '2026-12-09')).toEqual({ mon: '2026-12-07', sun: '2026-12-13', end: '2026-12-09', current: true, days: 3 });
    expect(reviewWeek('2026-11-30', '2026-12-09')).toMatchObject({ end: '2026-12-06', current: false, days: 7 });
  });

  it('opens on this week, except on Monday, when last week has just ended', () => {
    expect(defaultReviewMonday('2026-12-09')).toBe('2026-12-07'); // Wednesday
    expect(defaultReviewMonday('2026-12-13')).toBe('2026-12-07'); // Sunday
    expect(defaultReviewMonday('2026-12-14')).toBe('2026-12-07'); // Monday
  });

  it('labels the week compactly, across months and years too', () => {
    expect(weekLabel(reviewWeek('2026-12-07', '2026-12-20'))).toBe('7–13 Dec 2026');
    expect(weekLabel(reviewWeek('2026-11-30', '2026-12-20'))).toBe('30 Nov – 6 Dec 2026');
    expect(weekLabel(reviewWeek('2025-12-29', '2026-12-20'))).toBe('29 Dec 2025 – 4 Jan 2026');
  });
});

describe('step 1: is the data in?', () => {
  const w = reviewWeek('2026-12-07', '2026-12-09');
  const sauna = [{ id: 'sauna', name: 'Sauna', perWeek: 2 }];

  it('allows one missing morning while the week runs, and says where to log the rest', () => {
    const two = [row('hrv_rmssd_night', '2026-12-07', 60), row('hrv_rmssd_night', '2026-12-08', 61)];
    expect(dataRows(w, two, [], [], [], '2026-12-09').find((r) => r.id === 'mornings')).toMatchObject({ state: 'ok', detail: '2 of 3 mornings with HRV' });
    const none = dataRows(w, [], [], [], [], '2026-12-09').find((r) => r.id === 'mornings')!;
    expect(none).toMatchObject({ state: 'todo', action: ['Log a morning', '#/today/checkin'] });
  });

  it('recovery sessions count against the target; without one it asks for a target', () => {
    const one = [session('2026-12-08T18:00', { source: 'self', kind: 'sauna' })];
    expect(dataRows(w, [], one, [], sauna, '2026-12-09').find((r) => r.id === 'recovery')).toMatchObject({ state: 'todo', detail: '1 of 2 this week' });
    expect(dataRows(w, [], [], [], [], '2026-12-09').find((r) => r.id === 'recovery')).toMatchObject({ state: 'info', action: ['Set a target', '#/train/recovery'] });
  });

  it('lists a blood draw only when one is due, and a Withings reading this week counts as in', () => {
    const rows = [row('albumin', '2026-11-20', 45, { source: 'lab', tier: 'R', unit: 'g/L' }), row('weight', '2026-12-08', 80, { source: 'withings', unit: 'kg' })];
    const r = dataRows(w, rows, [], [], [], '2026-12-09');
    expect(r.find((x) => x.id === 'labs')).toBeUndefined();
    expect(r.find((x) => x.id === 'withings')).toMatchObject({ state: 'ok' });
    expect(dataRows(w, [], [], [], [], '2026-12-09').find((x) => x.id === 'labs')).toBeUndefined(); // never entered: the Inputs hub's job, not the weekly list
    const old = [row('albumin', '2026-01-01', 45, { source: 'lab', tier: 'R', unit: 'g/L' })];
    expect(dataRows(w, old, [], [], [], '2026-12-09').find((x) => x.id === 'labs')).toMatchObject({ state: 'todo', detail: 'Last 1 Jan 2026 · overdue', action: ['New lab panel', '#/markers/lab'] });
  });
});

describe('step 2: how did recovery go?', () => {
  const w = reviewWeek('2026-12-07', '2026-12-20');
  const base = history('2026-11-01', '2026-12-07');

  it('reads each morning with the same rule as Today, and compares training with the week before', () => {
    const week = history('2026-12-07', '2026-12-14').map((x) => ({ ...x, value: x.metric === 'hrv_rmssd_night' ? 62 : 50 }));
    const sessions = [session('2026-12-01T10:00', { durationMin: 120 }), session('2026-12-08T10:00', { durationMin: 90 }), session('2026-12-10T10:00', { durationMin: 60 }), session('2026-12-09T19:00', { source: 'self', kind: 'sauna', durationMin: 20 })];
    const r = recoverySummary(w, [...base, ...week, ...checkins('2026-11-20', '2026-12-14')], sessions);
    expect(r.counts.recover).toBe(0);
    expect(r.counts.primed + r.counts.steady).toBe(7);
    expect(r.hrv).toEqual({ under: 0, judged: 7 });
    expect(r.training).toEqual({ hours: 2.5, sessions: 2, lastWeekHours: 2 });
  });

  it('flags two Recover mornings in a row: HRV under its range and a low check-in, two days running', () => {
    const week = history('2026-12-07', '2026-12-14').map((x) =>
      (x.date === '2026-12-09' || x.date === '2026-12-10') ? { ...x, value: x.metric === 'hrv_rmssd_night' ? 35 : 62 } : x);
    const low = (d: string) => d === '2026-12-09' || d === '2026-12-10';
    const feel = checkins('2026-11-20', '2026-12-14').map((x) => (low(x.date) ? { ...x, value: x.metric === 'energy' ? 2 : 4 } : x));
    const r = recoverySummary(w, [...base, ...week, ...feel], []);
    expect(r.counts.recover).toBe(2);
    expect(r.mornings.filter((m) => m.status === 'recover').map((m) => m.date)).toEqual(['2026-12-09', '2026-12-10']);
    expect(r.deload).toEqual(['2026-12-10']);
    const c = changeItems(r, [], { week: {}, matches: [] }, [], '2026-12-14');
    expect(c[0]).toMatchObject({ id: 'deload', state: 'todo' });
  });

  it('leaves mornings after today, and mornings without a check-in, without a status', () => {
    const running = reviewWeek('2026-12-07', '2026-12-09');
    expect(recoverySummary(running, [...base, ...history('2026-12-07', '2026-12-10')], []).mornings.filter((m) => m.status)).toHaveLength(0);
    const r = recoverySummary(running, [...base, ...history('2026-12-07', '2026-12-10'), ...checkins('2026-11-20', '2026-12-10')], []);
    expect(r.mornings.filter((m) => m.status)).toHaveLength(3);
    expect(r.mornings[6]).toEqual({ date: '2026-12-13' });
  });
});

describe('step 3: anything to change?', () => {
  const quiet = { mornings: [], counts: { primed: 0, steady: 0, recover: 0 }, hrv: { under: 0, judged: 0 }, hr: { over: 0, judged: 0 }, deload: [], training: { hours: 0, sessions: 0, lastWeekHours: 0 } };

  it('asks for a week pattern when next week has none, and summarises it when set', () => {
    expect(changeItems(quiet, [], { week: {}, matches: [] }, [], '2026-12-14').find((c) => c.id === 'week')).toMatchObject({ state: 'todo', action: ['Set your week', '#/train/week'] });
    const c = changeItems(quiet, [], { week: { mon: 'training', tue: 'rest', wed: 'training', thu: 'training', fri: 'rest', sun: 'rest' }, matches: [{ date: '2026-12-19', firstServe: '10:00' }] }, [{ id: 'sauna', name: 'Sauna', perWeek: 2 }], '2026-12-14');
    expect(c.find((x) => x.id === 'week')!.text).toBe('Next week: 3 training days, 3 rest days, match 19 Dec.');
    expect(c.find((x) => x.id === 'flags')).toMatchObject({ state: 'ok' });
    expect(c.find((x) => x.id === 'target')!.text).toBe('Recovery target: 2 sessions a week.');
  });

  it('suggests a lighter start when HRV sat under the band on three or more nights', () => {
    const c = changeItems({ ...quiet, hrv: { under: 3, judged: 6 } }, [], { week: {}, matches: [] }, [], '2026-12-14');
    expect(c[0]).toMatchObject({ id: 'hrv-low', state: 'todo' });
  });
});
