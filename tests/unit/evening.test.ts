import { describe, expect, it } from 'vitest';
import type { Session, WorkoutHrRow } from '../../src/data/db';
import { AUTO_TICK, eveningOf, mainSession, tickSession } from '../../src/today/evening';
import { rangeText, todayRange, vsRange, waiting28, waitingForHr, type HrSettings } from '../../src/train/cardio';

/** Today So Far and the Cardio Load settings check (1.10.0-alpha.41). Made-up workouts only. */

const DAY = '2026-12-19';
const at = (hm: string, day = DAY) => new Date(`${day}T${hm}:00`);
const s = (id: number, start: string, min: number, extra: Partial<Session> = {}): Session => ({ id, kind: 'polar:beach-volley', start: `${DAY}T${start}:00`, durationMin: min, source: 'hc', ...extra } as Session);

describe('when the top card turns to Today So Far', () => {
  const match = s(1, '13:08', 115);
  it('stays on the morning briefing before the main workout has ended and before 18:00', () => {
    expect(eveningOf([match], DAY, at('09:00'))).toBeNull();
    expect(eveningOf([match], DAY, at('14:30'))).toBeNull(); // still playing
  });
  it('turns once the main workout has ended', () => {
    const ev = eveningOf([match], DAY, at('15:04'))!;
    expect(ev.reason).toBe('session');
    expect(ev.main?.id).toBe(1);
    expect(ev.done.map((x) => x.id)).toEqual([1]);
  });
  it('turns at 18:00 on a day without a main workout; a short walk is not one', () => {
    const walk = s(2, '10:00', 20);
    expect(mainSession([walk], DAY)).toBeNull();
    expect(eveningOf([walk], DAY, at('17:59'))).toBeNull();
    const ev = eveningOf([walk], DAY, at('18:00'))!;
    expect(ev.reason).toBe('clock');
    expect(ev.main).toBeNull();
    expect(ev.done.map((x) => x.id)).toEqual([2]);
    expect(eveningOf([], DAY, at('18:30'))?.reason).toBe('clock');
  });
  it('the longest workout of the day is the main one; yesterday and removed workouts do not count', () => {
    const gym = s(3, '07:00', 45), eve = s(4, '17:00', 90);
    expect(mainSession([gym, eve], DAY)?.id).toBe(4);
    expect(eveningOf([gym, eve], DAY, at('09:00'))).toBeNull(); // the main one is still to come
    expect(eveningOf([s(5, '13:00', 90, { start: '2026-12-18T13:00:00' }), s(6, '08:00', 60, { removed: true } as Partial<Session>)], DAY, at('12:00'))).toBeNull();
  });
  it('ticks the training action from a workout of 20 minutes or more that has ended, and only planned, key or match', () => {
    expect(tickSession([s(7, '08:00', 15)], DAY, at('12:00'))).toBeNull();
    expect(tickSession([s(8, '08:00', 25)], DAY, at('08:20'))).toBeNull();
    expect(tickSession([s(8, '08:00', 25)], DAY, at('08:30'))?.id).toBe(8);
    expect([...AUTO_TICK].sort()).toEqual(['train-key', 'train-match', 'train-planned']);
  });
});

describe('Cardio Load waits for the heart-rate settings instead of reading zero', () => {
  const curve = (key: string, start: string): WorkoutHrRow => ({ key, start, step: 5, bpm: [110, 130, 150] });
  const none: HrSettings = { from: {} };
  const set: HrSettings = { max: 190, rest: 50, curve: 'a', from: { max: 'typed', rest: 'typed', curve: 'typed' } };
  const hc = s(10, '13:08', 115, { externalId: 'hc:abc' } as Partial<Session>);
  const polar = s(11, '09:00', 60, { load: 80, start: '2026-12-10T09:00:00' });
  const noCurve = s(12, '07:00', 30, { start: '2026-12-18T07:00:00' });
  const old = s(13, '10:00', 60, { start: '2026-11-01T10:00:00', externalId: 'hc:old' } as Partial<Session>);
  const curves = [curve('hc:abc', `${DAY}T13:08:00`), curve('hc:old', '2026-11-01T10:00:00')];
  it('lists workouts with a curve and no load while a setting is missing', () => {
    expect(waitingForHr([hc, polar, noCurve, old], curves, none).map((x) => x.id)).toEqual([10, 13]);
    expect(waitingForHr([hc, polar, noCurve], curves, set)).toEqual([]);
  });
  it('counts only the 28 days that Tolerance reads', () => {
    expect(waiting28(waitingForHr([hc, old], curves, none), DAY).map((x) => x.id)).toEqual([10]);
  });
});

describe('today’s range, shared by My Focus and Today So Far', () => {
  const past = [60, 80, 100].map((load, i) => s(20 + i, '10:00', 60, { load, start: `2026-12-1${i}T10:00:00` }));
  it('follows this morning’s status, very low on an easy day, none on a rest level', () => {
    expect(todayRange(past, DAY, { status: 'steady' })).toEqual({ step: 'Medium', lo: 60, hi: 100 });
    expect(todayRange(past, DAY, { status: 'recover' })?.step).toBe('Very low');
    expect(todayRange(past, DAY, { status: 'primed', easy: true })?.step).toBe('Very low');
    expect(todayRange(past, DAY, { status: 'steady', rest: true })).toBeNull();
    expect(todayRange(past.slice(0, 2), DAY, { status: 'steady' })).toBeNull(); // fewer than 3 sessions
  });
  it('places a load against it and words the range', () => {
    const r = { lo: 60, hi: 100 };
    expect([vsRange(40, r), vsRange(80, r), vsRange(143, r), vsRange(500, { lo: 160, hi: null })]).toEqual(['below', 'in', 'above', 'in']);
    expect([rangeText(r), rangeText({ lo: 0, hi: 40 }), rangeText({ lo: 160, hi: null })]).toEqual(['60–100', 'under 40', '160+']);
  });
});
