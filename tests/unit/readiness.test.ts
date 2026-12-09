import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { readiness } from '../../src/today/readiness';

const rows = (metric: string, values: [string, number][]): MarkerLog[] => values.map(([date, value], i) => ({ id: i + 1, metric, date, value, unit: 'x', source: 'polar', tier: 'F' }));

function days(n: number, end = '2026-12-08'): string[] {
  const [y, m, d] = end.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y!, m! - 1, d! - (n - 1 - i))).toISOString().slice(0, 10));
}

const history = days(28);
const hrv = (today: number, base = [50, 55, 60, 52, 58, 54, 56]) => rows('hrv_rmssd_night', [...history.slice(-7).map((d, i) => [d, base[i]!] as [string, number]), ['2026-12-09', today]]);
const hr = (today: number) => rows('hr_night', [...history.map((d) => [d, 50] as [string, number]), ['2026-12-09', today]]);

describe('readiness rule', () => {
  it('green when HRV is inside its 7-day band and heart rate is under base + 5', () => {
    const r = readiness(hrv(55), hr(52), '2026-12-09', '2026-12-08');
    expect(r.status).toBe('green');
    expect(r.hrvBand![0]).toBeLessThan(55);
    expect(r.hrBase).toBe(50);
  });
  it('amber with one sign out, red with both', () => {
    expect(readiness(hrv(40), hr(52), '2026-12-09', '2026-12-08').status).toBe('amber');
    expect(readiness(hrv(55), hr(56), '2026-12-09', '2026-12-08').status).toBe('amber');
    expect(readiness(hrv(40), hr(56), '2026-12-09', '2026-12-08').status).toBe('red');
  });
  it('two red mornings in a row suggest a deload', () => {
    const h = rows('hrv_rmssd_night', [...days(8, '2026-12-07').map((d) => [d, 55] as [string, number]), ['2026-12-08', 35], ['2026-12-09', 35]]);
    const r = rows('hr_night', [...days(28, '2026-12-07').map((d) => [d, 50] as [string, number]), ['2026-12-08', 60], ['2026-12-09', 60]]);
    expect(readiness(h, r, '2026-12-09', '2026-12-08').deload).toBe(true);
  });
  it('says what is missing instead of guessing', () => {
    const r = readiness(rows('hrv_rmssd_night', [['2026-12-09', 50]]), [], '2026-12-09', '2026-12-08');
    expect(r.status).toBeUndefined();
    expect(r.missing.join(' ')).toMatch(/5 of the last 7 nights/);
    expect(r.missing.join(' ')).toMatch(/this morning’s heart rate/);
  });
});
