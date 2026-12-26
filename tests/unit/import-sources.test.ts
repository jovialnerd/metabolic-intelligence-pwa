import { describe, expect, it } from 'vitest';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { polar } from '../../src/import/sources/polar';
import { withings } from '../../src/import/sources/withings';
import type { Observation } from '../../src/import/types';
import { counting, POLAR_FILES, source, WITHINGS_FILES, WITHINGS_WEIGHT_HEADER } from './import-fixtures';

const find = (obs: Observation[], metric: string, date: string) => obs.find((o) => o.metric === metric && o.date === date);

describe('recognise', () => {
  it('tells the two archives apart', async () => {
    const w = await source(WITHINGS_FILES);
    const p = await source(POLAR_FILES);
    expect(withings.recognise(w)).toBeGreaterThanOrEqual(0.9);
    expect(polar.recognise(w)).toBe(0);
    expect(polar.recognise(p)).toBeGreaterThanOrEqual(0.9);
    expect(withings.recognise(p)).toBe(0);
    expect(recognise(w)?.adapter.id).toBe('withings');
    expect(recognise(p)?.adapter.id).toBe('polar');
  });
  it('recognises single Withings CSVs by their header, and nothing else', async () => {
    const weight = await openSource(new Blob([WITHINGS_FILES['weight.csv']!]), 'weight.csv');
    const bp = await openSource(new Blob([WITHINGS_FILES['bp.csv']!]), 'bp.csv');
    const other = await openSource(new Blob(['name,score\nx,1\n']), 'other.csv');
    expect(recognise(weight)?.adapter.id).toBe('withings');
    expect(recognise(bp)?.adapter.id).toBe('withings');
    expect(polar.recognise(weight)).toBe(0);
    expect(recognise(other)).toBeNull();
    expect(recognise(await source({ 'notes.txt': 'hello' }))).toBeNull();
  });
});

describe('Withings adapter', () => {
  it('maps columns, derives body fat %, and keeps blanks blank', async () => {
    const p = await withings.parse(await source(WITHINGS_FILES));
    const d = '2026-03-02T08:10:00';
    expect(find(p.observations, 'weight', d)?.value).toBe(80);
    expect(find(p.observations, 'fat_mass', d)?.value).toBe(16);
    expect(find(p.observations, 'fat_pct', d)?.value).toBeCloseTo(20, 10);
    expect(find(p.observations, 'body_water', d)?.value).toBe(44);
    expect(find(p.observations, 'pwv', d)?.value).toBe(7.9);
    expect(find(p.observations, 'bmr', d)?.value).toBe(1850);
    expect(find(p.observations, 'visceral_fat', d)?.value).toBe(4.2);
    expect(find(p.observations, 'muscle_mass_torso', d)?.value).toBe(30.1);
    expect(find(p.observations, 'muscle_mass_left_leg', d)?.value).toBe(9.9);
    expect(find(p.observations, 'fat_mass_right_arm', d)?.value).toBe(0.9);
    expect(find(p.observations, 'height', '2026-01-01T00:00:00')?.value).toBe(1.8);
    // Weight-only weigh-in: no composition rows invented.
    expect(find(p.observations, 'weight', '2026-02-01T08:05:00')?.value).toBe(81);
    expect(find(p.observations, 'fat_mass', '2026-02-01T08:05:00')).toBeUndefined();
    expect(find(p.observations, 'fat_pct', '2026-02-01T08:05:00')).toBeUndefined();
    expect(p.observations.every((o) => o.source === 'withings' && o.tier === 'F')).toBe(true);
    expect(find(p.observations, 'vascular_age', d)?.estimate).toBe(true);
  });
  it('splits blood-pressure readings from the scale’s standing heart rate', async () => {
    const p = await withings.parse(await source(WITHINGS_FILES));
    expect(find(p.observations, 'bp_systolic', '2026-03-05T18:00:00')?.value).toBe(121);
    expect(find(p.observations, 'bp_heart_rate', '2026-03-05T18:00:00')?.value).toBe(61);
    expect(find(p.observations, 'hr_scale', '2026-03-02T08:10:00')?.value).toBe(88);
    expect(find(p.observations, 'bp_systolic', '2026-03-02T08:10:00')).toBeUndefined();
  });
  it('flags body-composition values from a scan with a BIA error, and only those', async () => {
    const p = await withings.parse(await source(WITHINGS_FILES));
    const d = '2026-01-10T07:55:00';
    expect(find(p.observations, 'fat_mass', d)?.quality).toMatch(/BIA code 128/);
    expect(find(p.observations, 'visceral_fat', d)?.quality).toMatch(/BIA code 128/);
    expect(find(p.observations, 'weight', d)?.quality).toBeUndefined();
    expect(find(p.observations, 'pwv', d)?.quality).toBeUndefined();
    expect(find(p.observations, 'fat_mass', '2026-03-02T08:10:00')?.quality).toBeUndefined();
  });
  it('converts a weight file exported in pounds', async () => {
    const csv = [WITHINGS_WEIGHT_HEADER.replace(/\(kg\)/g, '(lb)'), '"2026-03-02 08:10:00",176.37,35.27,7.05,132.28,97.00,'].join('\n');
    const p = await withings.parse(await openSource(new Blob([csv]), 'weight.csv'));
    const w = find(p.observations, 'weight', '2026-03-02T08:10:00')!;
    expect(w.value).toBeCloseTo(80.0, 2);
    expect(w.originalValue).toBe('176.37');
    expect(w.originalUnit).toBe('lb');
    expect(find(p.observations, 'fat_pct', '2026-03-02T08:10:00')?.value).toBeCloseTo((35.27 / 176.37) * 100, 10);
  });
  it('lists what it leaves out', async () => {
    const p = await withings.parse(await source(WITHINGS_FILES));
    const why = p.skipped.map((s) => s.why).join(' | ');
    expect(why).toMatch(/raw sensor samples/);
    expect(why).toMatch(/Polar is the sleep source/);
    expect(why).toMatch(/impedance/);
  });
});

describe('Polar adapter', () => {
  it('maps Nightly Recharge, deriving heart and breathing rate from the mean intervals', async () => {
    const p = await polar.parse(await source(POLAR_FILES));
    expect(find(p.observations, 'hrv_rmssd_night', '2026-03-01')?.value).toBe(40);
    expect(find(p.observations, 'hr_night', '2026-03-01')?.value).toBe(60);
    expect(find(p.observations, 'hr_night', '2026-03-01')?.originalValue).toBe(1000);
    expect(find(p.observations, 'breathing_rate_night', '2026-03-01')?.value).toBe(15);
    expect(find(p.observations, 'ans_charge', '2026-03-01')?.value).toBe(2.5);
    expect(find(p.observations, 'nightly_recharge_status', '2026-03-01')?.value).toBe(4);
    // A night with missing fields gives only the values it has.
    expect(find(p.observations, 'hr_night', '2026-03-02')?.value).toBe(50);
    expect(find(p.observations, 'hrv_rmssd_night', '2026-03-02')).toBeUndefined();
  });
  it('maps sleep, with stages only where the night has them', async () => {
    const p = await polar.parse(await source(POLAR_FILES));
    expect(find(p.observations, 'sleep_duration', '2026-03-01')?.value).toBe(27000);
    expect(find(p.observations, 'sleep_deep', '2026-03-01')?.value).toBe(7200);
    expect(find(p.observations, 'sleep_efficiency', '2026-03-01')?.value).toBe(92.5);
    // Bedtime and wake time from the hypnogram's local times, as minutes from midnight of the night (the morning you woke).
    expect(find(p.observations, 'sleep_start', '2026-03-01')?.value).toBe(-47);
    expect(find(p.observations, 'sleep_end', '2026-03-01')?.value).toBe(422);
    expect(find(p.observations, 'sleep_start', '2018-05-01')).toBeUndefined();
    expect(find(p.observations, 'sleep_score', '2026-03-01')?.value).toBe(77.5);
    expect(find(p.observations, 'sleep_duration', '2018-05-01')?.value).toBe(24330);
    expect(find(p.observations, 'sleep_deep', '2018-05-01')).toBeUndefined();
  });
  it('maps fitness, orthostatic and jump tests', async () => {
    const p = await polar.parse(await source(POLAR_FILES));
    expect(find(p.observations, 'vo2max_fitness_test', '2026-02-01T09:00:00')?.value).toBe(48);
    expect(find(p.observations, 'hr_supine', '2026-02-02T07:30:00')?.value).toBe(50);
    expect(find(p.observations, 'hr_standing', '2026-02-02T07:30:00')?.value).toBe(75);
    expect(find(p.observations, 'rmssd_standing', '2026-02-02T07:30:00')?.value).toBe(12);
    expect(find(p.observations, 'cmj_height', '2026-02-03T18:00:00')?.value).toBeCloseTo((9.81 * 0.45 ** 2) / 8, 10);
  });
  it('reads workout summaries with their UTC offset, and only from the chosen date', async () => {
    const { src, read } = counting(await source(POLAR_FILES));
    const p = await polar.parse(src, { sessionsSince: '2025-01-01' });
    expect(p.sessions).toHaveLength(1);
    expect(p.sessions[0]).toMatchObject({
      source: 'polar',
      start: '2026-03-01T18:00:00-05:00',
      end: '2026-03-01T19:30:00-05:00',
      kind: 'polar:49',
      durationMin: 90,
      kcal: 800,
      hrAvg: 120,
      hrMax: 160,
      load: 95,
      perceivedLoad: 450,
      rpe: 'hard',
      device: 'Polar Vantage V2',
      externalId: 'session-new',
      muscleLoad: 812,
      phys: { max: 182, rest: 55, curve: 'b' }
    });
    // Nothing else from the physical settings is kept.
    expect(Object.keys(p.sessions[0]!.phys!).sort()).toEqual(['curve', 'max', 'rest']);
    // The older workout, minute-level activity and raw samples are never unpacked.
    expect(read.some((n) => n.includes('2020-06-01'))).toBe(false);
    expect(read.some((n) => /^(activity-|247ohr_|ppi_samples_|nightly_recovery_blob_|sleep_wake_)/.test(n))).toBe(false);
    expect(p.skipped.find((s) => s.why === 'before 2025-01-01')?.count).toBe(1);
  });
  it('summarises workouts from file names before anything is unpacked', async () => {
    const s = polar.summarise(await source(POLAR_FILES));
    expect(s.sessions).toEqual({ count: 2, first: '2020-06-01', last: '2026-03-01' });
  });
});
