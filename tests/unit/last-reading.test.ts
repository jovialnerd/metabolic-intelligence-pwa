import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { evaluate, type InsightInput } from '../../src/insights/engine';
import { formatMorning } from '../../src/import/morning-store';
import { latestByMetric } from '../../src/markers/latest';
import { bpPair, bpText, readingParts, readingText } from '../../src/markers/reading';
import { shown } from '../../src/screens/AgeRef';
import { FOCUS_INSIGHTS } from '../../src/today/focus';

/** Made-up readings; no real values. */
const TODAY = '2026-12-11';
let id = 1;
const row = (metric: string, date: string, value: number, extra: Partial<MarkerLog> = {}): MarkerLog => ({ id: id++, metric, date, value, unit: '', source: 'test', tier: 'F', ...extra });
const input = (rows: MarkerLog[]): InsightInput => ({ today: TODAY, rows, sessions: [], profile: { sex: 'male', birthDate: '1970-03-01' }, days: { week: {}, matches: [] } });
const card = (id: string, rows: MarkerLog[]) => evaluate(input(rows)).find((c) => c.id === id)!;

describe('one format for a reading (1.10.0-alpha.27)', () => {
  it('rounds to the metric’s step or decimals, drops trailing zeros and keeps the unit', () => {
    expect(readingText('hrv_rmssd_night', 48.6)).toBe('49 ms');
    expect(readingText('hr_night', 52.4)).toBe('52 bpm');
    expect(readingText('pwv', 7.25)).toBe('7.3 m/s');
    expect(readingText('dexa_vat', 0.8549)).toBe('0.85 kg');
    expect(readingText('sleep_duration', 7 * 3600 + 5 * 60 + 20)).toBe('7 h 05 min');
    expect(readingText('visceral_fat', 9.04)).toBe('9');
    expect(readingParts('cmj_height', 0.352)).toEqual({ value: '35.2', unit: 'cm' });
    expect(readingText('sleep_start', -35)).toBe('23:25');
  });

  it('the Today tiles, Markers, Health Score and Systems lines all format the same reading the same way', () => {
    for (const [m, v] of [['hrv_rmssd_night', 48.6], ['sleep_duration', 26100], ['pwv', 7.25], ['grip_strength', 41.46], ['bp_systolic', 127.6]] as const) {
      const r = row(m, '2026-12-10', v);
      expect(shown(m, r, new Map())).toBe(readingText(m, v));
      const p = readingParts(m, v);
      expect(formatMorning(m, v)).toBe(p.unit ? `${p.value} ${p.unit}` : p.value);
    }
  });

  it('pairs the latest systolic with the diastolic taken with it', () => {
    const rows = [row('bp_systolic', '2026-12-09T07:00', 121), row('bp_diastolic', '2026-12-09T07:00', 79), row('bp_systolic', '2026-12-10T07:01', 126.4), row('bp_diastolic', '2026-12-10T07:01', 81.2)];
    expect(bpText(bpPair(latestByMetric(rows).get('bp_systolic'), rows)!)).toBe('126/81 mmHg');
    expect(bpPair(row('bp_systolic', '2026-12-08T07:00', 120), rows)).toBeNull();
  });
});

describe('every My Focus card that reads a metric shows its last reading', () => {
  it('blood pressure: the last single reading beside the 7-day average, also while it waits for a week', () => {
    const few = [row('bp_systolic', '2026-12-10T07:00', 124), row('bp_diastolic', '2026-12-10T07:00', 78)];
    const waiting = card('bp', few);
    expect(waiting.state).toBe('waiting');
    expect(waiting.last).toEqual({ text: '124/78 mmHg', date: '2026-12-10T07:00' });
    const week = Array.from({ length: 6 }, (_, i) => [row('bp_systolic', `2026-12-0${i + 5}T07:00`, 118 + i), row('bp_diastolic', `2026-12-0${i + 5}T07:00`, 76)]).flat();
    const c = card('bp', [...week, row('bp_systolic', '2026-12-11T21:00', 131), row('bp_diastolic', '2026-12-11T21:00', 84)]);
    expect(c.value).toMatch(/^\d+\/\d+$/);
    expect(c.last).toEqual({ text: '131/84 mmHg', date: '2026-12-11T21:00' });
  });

  it('HRV, sleep time and PWV: the latest row, by the rule Markers uses, also from the old dashboard (undated)', () => {
    const hrv = Array.from({ length: 20 }, (_, i) => row('hrv_rmssd_night', `2026-11-${String(i + 10).padStart(2, '0')}`, 55 + (i % 3)));
    expect(card('recovery', hrv).last).toEqual({ text: '56 ms', date: '2026-11-29' });
    expect(card('recovery', [row('hrv_rmssd_night', '0000-00-00', 61, { estimate: true })]).last).toEqual({ text: '61 ms', date: '0000-00-00' });
    expect(card('sleeptime', [row('sleep_duration', '2026-12-10', 25500)]).last).toEqual({ text: '7 h 05 min', date: '2026-12-10' });
    const pwv = card('pwv', [row('pwv', '2026-12-01', 7.4), row('pwv', '2026-12-09', 7.62)]);
    expect(pwv.last).toEqual({ text: '7.6 m/s', date: '2026-12-09' });
    expect(card('pwv', [row('pwv', '0000-00-00', 8.1)]).headline).toBe('No dated reading yet');
  });

  it('muscle reserve and visceral fat: the big number is the reading, in the units Profile and Markers use', () => {
    const height = row('height', '2025-01-01', 1.8);
    const m = card('muscle', [height, row('dexa_alm', '2026-03-10', 26.6), row('dexa_alm', '2026-09-10', 27.2)]);
    expect(m.value).toBe('8.40');
    expect(m.last).toEqual({ text: 'lean mass index 8.40 kg/m²', date: '2026-09-10', same: true });
    const v = card('visceral', [row('dexa_vat', '2026-03-10', 0.92), row('dexa_vat', '2026-09-10', 0.854)]);
    expect([v.value, v.unit]).toEqual(['0.85', 'kg visceral fat']);
    expect(v.last).toEqual({ text: '0.85 kg', date: '2026-09-10', same: true });
    expect(v.detail).toBe('0.85 kg at the last scan, 0.92 kg the one before.');
    const scale = card('visceral', [row('visceral_fat', '2026-12-01', 9), row('visceral_fat', '2026-12-08', 10)]);
    expect(scale.last).toEqual({ text: 'index 10', date: '2026-12-08' });
  });

  it('a card with a reading always says so; the cards that only count or compare have none', () => {
    const none = ['feeldata', 'trainweek', 'matches', 'matchday'];
    const reading = FOCUS_INSIGHTS.filter((k) => !none.includes(k));
    expect(reading).toEqual(['recovery', 'sleeptime', 'sleepreg', 'ortho', 'fitness', 'jump', 'muscle', 'visceral', 'glucose', 'lipids', 'crp', 'bp', 'pwv']);
    const rows = [
      row('hrv_rmssd_night', '2026-12-10', 52), row('sleep_duration', '2026-12-10', 27000), row('sleep_start', '2026-12-10', -20), row('sleep_end', '2026-12-10', 400),
      row('hr_standing', '2026-12-07', 88), row('vo2max_fitness_test', '2026-12-01', 44), row('cmj_height', '2026-12-02', 0.33), row('grip_strength', '2026-11-20', 41.5),
      row('visceral_fat', '2026-12-08', 10), row('hba1c', '2026-10-01', 5.3, { tier: 'R' }), row('apob', '2026-10-01', 0.82, { tier: 'R' }), row('crp', '2026-10-01', 0.6, { tier: 'R' }),
      row('bp_systolic', '2026-12-10T07:00', 122), row('bp_diastolic', '2026-12-10T07:00', 77), row('pwv', '2026-12-08', 7.5)
    ];
    const cards = evaluate(input(rows));
    for (const k of reading) expect(cards.find((c) => c.id === k)!.last, k).toBeTruthy();
    for (const k of none) expect(cards.find((c) => c.id === k)!.last, k).toBeUndefined();
    expect(cards.find((c) => c.id === 'sleepreg')!.last!.text).toBe('bedtime 23:40, wake 06:40');
  });
});
