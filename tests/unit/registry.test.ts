import { describe, expect, it } from 'vitest';
import { fromCanonical, inRange, KG_PER_LB, METRICS, toCanonical } from '../../src/metrics/registry';
import { jumpHeight, isoSeconds, offsetString } from '../../src/import/sources/polar';

describe('metric registry', () => {
  it('every metric has a canonical unit, a range and sane decimals', () => {
    for (const m of Object.values(METRICS)) {
      expect(m.unit).not.toBe('');
      expect(m.range[0]).toBeLessThan(m.range[1]);
      expect(m.decimals).toBeGreaterThanOrEqual(0);
    }
  });
  it('converts pounds and kilograms both ways', () => {
    expect(toCanonical('weight', 200, 'lb')).toBeCloseTo(90.718474, 6);
    expect(fromCanonical('weight', 90.718474, 'lb')).toBeCloseTo(200, 6);
    expect(KG_PER_LB).toBe(0.45359237);
  });
  it('converts kPa and mmHg both ways', () => {
    expect(toCanonical('bp_systolic', 16, 'kPa')).toBeCloseTo(120.01, 2);
    expect(fromCanonical('bp_systolic', 120, 'kPa')).toBeCloseTo(15.999, 3);
  });
  it('converts centimetres, minutes and hours', () => {
    expect(toCanonical('height', 185, 'cm')).toBeCloseTo(1.85, 10);
    expect(fromCanonical('height', 1.85, 'cm')).toBeCloseTo(185, 10);
    expect(toCanonical('sleep_duration', 7.5, 'h')).toBe(27000);
    expect(fromCanonical('sleep_duration', 27000, 'min')).toBe(450);
  });
  it('refuses a unit the metric does not accept', () => {
    expect(() => toCanonical('pwv', 8, 'km/h')).toThrow(/not accepted/);
    expect(() => toCanonical('nope', 1, 'kg')).toThrow(/Unknown metric/);
  });
  it('checks plausibility ranges', () => {
    expect(inRange('weight', 85)).toBe(true);
    expect(inRange('weight', 850)).toBe(false);
    expect(inRange('ans_charge', -10)).toBe(true);
    expect(inRange('hrv_rmssd_night', Number.NaN)).toBe(false);
  });
});

describe('Polar derivations', () => {
  it('jump height from flight time, h = g·t²/8', () => {
    expect(jumpHeight(416)).toBeCloseTo((9.81 * 0.416 ** 2) / 8, 10);
    expect(jumpHeight(450)).toBeCloseTo(0.2483, 4);
  });
  it('ISO 8601 durations and UTC offsets', () => {
    expect(isoSeconds('PT7H36M')).toBe(27360);
    expect(isoSeconds('PT9M30S')).toBe(570);
    expect(isoSeconds('PT0S')).toBe(0);
    expect(isoSeconds('P1D')).toBeUndefined();
    expect(offsetString(-300)).toBe('-05:00');
    expect(offsetString(330)).toBe('+05:30');
    expect(offsetString(undefined)).toBe('');
  });
});
