import { describe, expect, it } from 'vitest';
import type { Alert } from '../../src/today/alerts';
import { fourWeeks, type ActionLog } from '../../src/today/action-log';
import { bellOf, inQuiet, QUIET_DEFAULT, REMINDERS_A_DAY } from '../../src/today/inbox';
import { APP_LOG_EMPTY, appUsageOf } from '../../src/today/usage';

// Navigation build 4 (1.10.0-alpha.44): Inbox quiet hours and two reminders a day, Calm mode's four weeks, and what
// the build measures, counted on the phone.

const at = (hm: string) => new Date(`2026-12-19T${hm}:00`);
const alert = (id: Alert['id'], tone: Alert['tone'] = 'watch'): Alert => ({ id, tone, title: id, sub: '' });

describe('quiet hours', () => {
  it('run past midnight, 22:00 to 07:00 by default', () => {
    expect(QUIET_DEFAULT).toEqual({ on: true, from: '22:00', to: '07:00' });
    expect(inQuiet(QUIET_DEFAULT, at('21:59'))).toBe(false);
    expect(inQuiet(QUIET_DEFAULT, at('22:00'))).toBe(true);
    expect(inQuiet(QUIET_DEFAULT, at('03:10'))).toBe(true);
    expect(inQuiet(QUIET_DEFAULT, at('07:00'))).toBe(false);
  });
  it('can sit inside one day, or be off', () => {
    const nap = { on: true, from: '13:00', to: '15:00' };
    expect(inQuiet(nap, at('14:30'))).toBe(true);
    expect(inQuiet(nap, at('15:00'))).toBe(false);
    expect(inQuiet({ ...QUIET_DEFAULT, on: false }, at('23:00'))).toBe(false);
    expect(inQuiet({ on: true, from: '08:00', to: '08:00' }, at('08:00'))).toBe(false);
  });
});

describe('the bell', () => {
  const warn = alert('health', 'act');
  const reminders = [alert('backup'), alert('inputs'), alert('review', 'info')];

  it('lights for every warning, and for at most two reminders a day', () => {
    const b = bellOf([warn, ...reminders], QUIET_DEFAULT, at('10:00'), []);
    expect(REMINDERS_A_DAY).toBe(2);
    expect(b.lit.map((a) => a.id)).toEqual(['health', 'backup', 'inputs']);
    expect(b.held.map((a) => a.id)).toEqual(['review']);
    expect(b.litToday).toEqual(['backup', 'inputs']);
  });

  it('keeps today’s two, even when one goes and a new one comes', () => {
    const b = bellOf([alert('inputs'), alert('review', 'info'), alert('pack', 'info')], QUIET_DEFAULT, at('12:00'), ['backup', 'inputs']);
    expect(b.lit.map((a) => a.id)).toEqual(['inputs']);
    expect(b.held.map((a) => a.id)).toEqual(['review', 'pack']);
  });

  it('stays dark for reminders in quiet hours; warnings still light it', () => {
    const b = bellOf([warn, ...reminders], QUIET_DEFAULT, at('23:30'), []);
    expect(b.quiet).toBe(true);
    expect(b.lit.map((a) => a.id)).toEqual(['health']);
    expect(b.held).toHaveLength(3);
    expect(b.litToday).toEqual([]);
  });
});

describe('your four weeks: consistency, not streaks', () => {
  it('counts days on plan, check-ins and workouts in each of the last four weeks', () => {
    const log: ActionLog = {
      '2026-12-14': { acts: [{ id: 'train-key', tag: 'Training', title: 'Key session' }], done: ['train-key'], not: [], status: 'steady' },
      '2026-12-15': { acts: [{ id: 'train-key', tag: 'Training', title: 'Key session' }], done: ['train-key'], not: [], status: 'steady' },
      '2026-12-08': { acts: [{ id: 'train-key', tag: 'Training', title: 'Key session' }], done: [], not: [], status: 'steady' }
    } as unknown as ActionLog;
    const w = fourWeeks(log, new Set(['2026-12-14', '2026-12-16', '2026-12-01']), ['2026-12-15T17:30:00', '2026-12-09T18:00:00'], '2026-12-17');
    expect(w.map((x) => x.mon)).toEqual(['2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23']);
    expect(w[0]).toEqual({ mon: '2026-12-14', days: 2, of: 4, mornings: 2, workouts: 1 });
    expect(w[1]).toMatchObject({ days: 0, of: 7, mornings: 0, workouts: 1 });
    expect(w[2]).toMatchObject({ mornings: 1, of: 7 });
  });
});

describe('what build 4 measures, on the phone', () => {
  it('time to a first check-in, day-7 and day-30 opens, Map opens, taps to log a lab', () => {
    const log = { firstOpen: '2026-11-01T08:41', openDays: ['2026-11-01', '2026-11-07', '2026-11-29'], mapWeeks: { '2026-12-14': 3, '2026-12-07': 1 }, labTaps: [31, 18, 24] };
    const u = appUsageOf(log, '2026-11-03', '2026-12-17');
    expect(u.toCheckIn).toBe('2 days');
    expect(u.open7).toBe('yes');
    expect(u.open30).toBe('no');
    expect(u.mapThisWeek).toBe(3);
    expect(u.mapLastWeek).toBe(1);
    expect(u.labTaps).toBe(24);
    expect(u.labTapsMedian).toBe(24);
    expect(appUsageOf(log, '2026-11-01', '2026-11-05')).toMatchObject({ toCheckIn: 'Same day', open7: 'not yet' });
    // a phone that checked in before the counting began
    expect(appUsageOf(log, '2026-10-02', '2026-12-17').toCheckIn).toBe('Before this was counted');
    expect(appUsageOf(APP_LOG_EMPTY, null, '2026-12-17')).toMatchObject({ toCheckIn: 'Not counted yet', labTaps: null, mapThisWeek: 0 });
  });
});
