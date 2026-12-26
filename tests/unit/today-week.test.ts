import { describe, expect, it } from 'vitest';
import type { MarkerLog, Session } from '../../src/data/db';
import { weekSummary } from '../../src/today/week';

const hrv = (date: string): MarkerLog => ({ metric: 'hrv_rmssd_night', date, value: 55, unit: 'ms', source: 'self', tier: 'F' });
const jump = (date: string, m: number): MarkerLog => ({ metric: 'cmj_height', date, value: m, unit: 'm', source: 'self', tier: 'F' });
const sauna = (start: string): Session => ({ source: 'self', start, kind: 'sauna' });
const RECOVERY = [{ id: 'sauna', name: 'Sauna', perWeek: 2 }, { id: 'cold', name: 'Cold water', perWeek: 2 }];
const TODAY = '2026-12-09'; // a Wednesday

describe('this week on Today', () => {
  it('counts recovery sessions since Monday against the targets, and mornings with HRV in the last 7 days', () => {
    const s = weekSummary(TODAY, [hrv('2026-12-02'), hrv('2026-12-03'), hrv('2026-12-08T06:10:00'), hrv('2026-12-09')], [sauna('2026-12-06T18:00:00'), sauna('2026-12-07T18:00:00'), sauna('2026-12-09T07:00:00'), { source: 'polar', start: '2026-12-08T17:00:00', kind: 'sauna' }], RECOVERY);
    expect(s.recovery).toEqual({ done: 2, target: 4 });
    expect(s.mornings).toEqual({ done: 3, of: 7 });
    expect(s.win).toBeNull();
  });

  it('a new best jump this week is the win, measured against the baseline of the first three', () => {
    const rows = [jump('2026-11-01T10:00:00', 0.40), jump('2026-11-01T10:01:00', 0.41), jump('2026-11-01T10:02:00', 0.42), jump('2026-12-08T10:00:00', 0.43)];
    expect(weekSummary(TODAY, rows, [], RECOVERY).win).toEqual({ title: 'Personal best: 43 cm jump', detail: '5% above your baseline of 41 cm.', cheer: 'That’s your training showing.' });
    // not a best, or too old: no jump win
    expect(weekSummary(TODAY, [...rows.slice(0, 3), jump('2026-12-08T10:00:00', 0.415)], [], RECOVERY).win).toBeNull();
    expect(weekSummary('2026-12-20', rows, [], RECOVERY).win).toBeNull();
  });

  it('otherwise a met recovery target, then seven mornings logged; nothing is invented', () => {
    const four = ['2026-12-07', '2026-12-08', '2026-12-08T20:00:00', '2026-12-09'].map((d) => sauna(d.length > 10 ? d : `${d}T18:00:00`));
    expect(weekSummary(TODAY, [], four, RECOVERY).win?.title).toBe('Recovery target met');
    const week = Array.from({ length: 7 }, (_, i) => hrv(`2026-12-0${3 + i}`));
    expect(weekSummary(TODAY, week, [], RECOVERY).win?.title).toBe('Every morning logged this week');
    expect(weekSummary(TODAY, [], [], []).win).toBeNull();
  });
});

import { dailyLine, displayName, greeting, scaleWord, welcomeLine } from '../../src/today/greeting';

describe('greeting and daily words', () => {
  it('follows the time of day, says welcome back after the first visit, and uses the Profile name only when there is one', () => {
    expect(greeting(7, 'Vali')).toBe('Good morning, Vali!');
    expect(greeting(13, '  Vali  ')).toBe('Good afternoon, Vali!');
    expect(greeting(20, '')).toBe('Good evening!');
    expect(greeting(9, 'Vali', true)).toBe('Welcome back, Vali!');
    expect(displayName('a'.repeat(40))).toHaveLength(30);
  });
  it('the welcome line follows the verdict and the day type, kindly on a hard day', () => {
    expect(welcomeLine(undefined, 'match')).toMatch(/^Match day! Check in/);
    expect(welcomeLine(undefined)).toMatch(/^Check in to set today’s status/);
    expect(welcomeLine('primed', 'match')).toMatch(/Go play your game/);
    expect(welcomeLine('steady')).toBe('A steady day. Train as planned.');
    expect(welcomeLine('recover', 'match')).toMatch(/recovery is part of training/i);
  });
  it('the daily line rotates by day, follows the day type, and turns to recovery on an Easy day', () => {
    expect(dailyLine(0, 'match', 'primed', 'Vali')).toBe('Trust your preparation. Play your game, Vali.');
    expect(dailyLine(1, 'match', 'steady')).toBe('Warm up well, serve with purpose, enjoy every rally.');
    expect(dailyLine(3, 'match', undefined, 'Vali')).toBe(dailyLine(0, 'match', undefined, 'Vali'));
    expect(dailyLine(0, 'match', 'recover', 'Vali')).toMatch(/^Listen to today’s signals, Vali/);
    expect(dailyLine(2, null, undefined)).toMatch(/\.$/);
  });
  it('check-in scales in words, as the check-in defines them (soreness 4 is sore, not good)', () => {
    expect(scaleWord('soreness', 4)).toBe('Sore');
    expect(scaleWord('joints', 1)).toBe('None');
    expect(scaleWord('energy', 4)).toBe('Good');
    expect(scaleWord('energy', undefined)).toBe('Not logged');
  });
});

