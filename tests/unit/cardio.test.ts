import { describe, expect, it } from 'vitest';
import type { Session, WorkoutHrRow } from '../../src/data/db';
import { average90, cardioDays, CURVES, dailyLoad, fixedTop, rangeOf, RANGE_FOR, resolveHr, shiftDay, stepFor, stepOf, strainTolerance, trimp, withCardio } from '../../src/train/cardio';

/** A flat curve: n slots of `step` seconds at one heart rate. */
const flat = (bpm: number, minutes: number, step = 5) => Array.from({ length: (minutes * 60) / step }, () => bpm);
const S = { max: 190, rest: 50, curve: 'a' as const };
/** Heart rate at a share of heart-rate reserve. */
const at = (x: number) => S.rest + x * (S.max - S.rest);

describe('Banister TRIMP (Cardio Load)', () => {
  it('sums minutes × x × a·e^(b·x), worked by hand for both curves', () => {
    // x = 0.5 for 60 minutes: 60 × 0.5 × 0.64 × e^0.96 = 50.145 (curve A); 60 × 0.5 × 0.86 × e^0.835 = 59.465 (curve B).
    expect(trimp(flat(at(0.5), 60), 5, S)).toBeCloseTo(60 * 0.5 * 0.64 * Math.exp(0.96), 6);
    expect(trimp(flat(at(0.5), 60), 5, S)).toBeCloseTo(50.145, 2);
    expect(trimp(flat(at(0.5), 60), 5, { ...S, curve: 'b' })).toBeCloseTo(59.465, 2);
    expect(CURVES).toEqual({ a: [0.64, 1.92], b: [0.86, 1.67] });
  });
  it('gives the same load at any slot length, and a typical hour lands in Polar’s 70–130', () => {
    expect(trimp(flat(at(0.6), 45, 1), 1, S)).toBeCloseTo(trimp(flat(at(0.6), 45, 5), 5, S), 6);
    const hour = trimp(flat(at(0.7), 60), 5, S);
    expect(hour).toBeGreaterThan(70);
    expect(hour).toBeLessThan(130);
  });
  it('clamps to the heart-rate reserve and skips gaps', () => {
    expect(trimp(flat(S.max + 20, 10), 5, S)).toBeCloseTo(trimp(flat(S.max, 10), 5, S), 9);
    expect(trimp(flat(S.rest - 10, 10), 5, S)).toBe(0);
    expect(trimp([0, 0, ...flat(at(0.5), 10), 0], 5, S)).toBeCloseTo(trimp(flat(at(0.5), 10), 5, S), 9);
  });
});

const sess = (start: string, extra: Partial<Session> = {}): Session => ({ start, kind: 'polar:1', source: 'polar', ...extra });

describe('heart-rate settings', () => {
  const sessions = [
    sess('2026-11-01T10:00:00-05:00', { phys: { max: 180, rest: 52, curve: 'b' }, hrMax: 175 }),
    sess('2026-12-01T10:00:00-05:00', { phys: { max: 182, rest: 50, curve: 'a' }, hrMax: 178 }),
    sess('2026-12-10T10:00:00-05:00', { hrMax: 186 })
  ];
  it('takes typed values first, then the newest Polar settings, then the highest on record (maximum only)', () => {
    const polar = resolveHr({ max: null, rest: null, curve: null }, sessions, '2026-12-18');
    expect(polar).toMatchObject({ max: 182, rest: 50, curve: 'a', from: { max: 'polar', rest: 'polar', curve: 'polar' }, polarDay: '2026-12-01' });
    const typed = resolveHr({ max: 190, rest: 48, curve: 'b' }, sessions, '2026-12-18');
    expect(typed).toMatchObject({ max: 190, rest: 48, curve: 'b', from: { max: 'typed', rest: 'typed', curve: 'typed' } });
    expect(typed.polarDay).toBeUndefined();
    const none = resolveHr({ max: null, rest: null, curve: null }, sessions.slice(2), '2026-12-18');
    expect(none).toEqual({ max: 186, from: { max: 'highest' } });
  });
});

describe('every screen’s Cardio Load (withCardio)', () => {
  const curve = (key: string, start: string, bpm: number[]): WorkoutHrRow => ({ key, start, step: 5, bpm });
  const hc = sess('2026-12-15T17:00:00-05:00', { externalId: 'hc:1' });
  const byTime = sess('2026-12-16T17:00:00-05:00', { externalId: 'hc:2' });
  const exported = sess('2026-12-17T17:00:00-05:00', { load: 95.04, externalId: 'polar-x' });
  const curves = [curve('hc:1', hc.start, flat(at(0.5), 60)), curve('hc:x', '2026-12-16T17:01:30-05:00', flat(at(0.5), 30))];
  const hr = { ...S, from: {} };
  it('keeps Polar’s own number, works out the rest from their curves, matched by id or by start within 2 minutes', () => {
    const out = withCardio([hc, byTime, exported, sess('2026-12-14T08:00:00-05:00')], curves, hr);
    expect(out[0]).toMatchObject({ load: 50.1, loadFrom: 'hr' });
    expect(out[1]).toMatchObject({ load: 25.1, loadFrom: 'hr' });
    expect(out[2]).toMatchObject({ load: 95.04, loadFrom: 'polar' });
    expect(out[3]!.load).toBeUndefined();
  });
  it('works nothing out until the three settings are known', () => {
    const out = withCardio([hc], curves, { max: 190, from: { max: 'highest' } });
    expect(out[0]!.load).toBeUndefined();
  });
});

describe('Strain, Tolerance and Polar’s words', () => {
  const day = '2026-12-18';
  /** One session a day at `load`, for `days` days ending on `end`. */
  const daily = (load: number, days: number, end = day) => Array.from({ length: days }, (_, i) => sess(`${shiftDay(end, -i)}T17:00:00-05:00`, { load }));
  it('averages the last 7 and 28 days, zero days included', () => {
    const st = strainTolerance([...daily(100, 7), ...daily(50, 21, shiftDay(day, -7))], day)!;
    expect(st.strain).toBeCloseTo(100, 9);
    expect(st.tolerance).toBeCloseTo((700 + 1050) / 28, 9);
    expect(st.ratio).toBeCloseTo(100 / 62.5, 9);
    expect(st.word).toBe('Overreaching');
    expect(dailyLoad(daily(60, 2), shiftDay(day, -2), day)).toEqual(new Map([[shiftDay(day, -2), 0], [shiftDay(day, -1), 60], [day, 60]]));
  });
  it('uses Polar’s cut-offs: under 0.8, 0.8–1.0, 1.0–1.3, over 1.3', () => {
    // 7 days at a after 49 days at b (so no earlier day ran over 1.3): ratio = a / ((7a + 21b) / 28).
    const ratioWord = (a: number, b: number) => strainTolerance([...daily(a, 7), ...daily(b, 49, shiftDay(day, -7))], day)!.word;
    expect(ratioWord(100, 100)).toBe('Productive'); // 1.00
    expect(ratioWord(90, 100)).toBe('Maintaining'); // 0.92
    expect(ratioWord(110, 100)).toBe('Productive'); // 1.07
    expect(ratioWord(60, 100)).toBe('Detraining'); // 0.67
  });
  it('says Recovering when a day in the 14 before was over 1.3, and needs 3 sessions in 28 days', () => {
    const block = [...daily(40, 7), ...daily(200, 7, shiftDay(day, -7)), ...daily(40, 14, shiftDay(day, -14))];
    expect(strainTolerance(block, day)!.word).toBe('Recovering');
    expect(strainTolerance(daily(80, 2), day)).toBeNull();
  });
});

describe('Polar’s five steps and today’s range', () => {
  const day = '2026-12-18';
  const hist = [80, 100, 120].map((load, i) => sess(`${shiftDay(day, -(i + 2))}T17:00:00-05:00`, { load }));
  it('compares a session with the average session of the 90 days before it', () => {
    expect(average90(hist, `${day}T00:00:00`)).toBeCloseTo(100, 9);
    expect(average90(hist.slice(0, 2), `${day}T00:00:00`)).toBeNull();
    expect([40, 60, 100, 150, 220].map((l) => stepOf(l, 100))).toEqual(['Very low', 'Low', 'Medium', 'High', 'Very high']);
    expect(stepOf(75, 100)).toBe('Medium');
    expect(stepOf(125, 100)).toBe('High');
  });
  it('maps the morning status to a step (Primed → high, 1.10.0-alpha.37) and rounds the range to 5', () => {
    expect(RANGE_FOR).toEqual({ primed: 'High', steady: 'Medium', recover: 'Very low' });
    expect(rangeOf('Medium', 103)).toEqual({ step: 'Medium', lo: 75, hi: 130 });
    expect(rangeOf('Very low', 103)).toEqual({ step: 'Very low', lo: 0, hi: 50 });
    expect(rangeOf('Very high', 103)).toEqual({ step: 'Very high', lo: 205, hi: null });
  });
});

describe('the Buildup chart’s days (1.10.0-alpha.54, board 129)', () => {
  const to = '2026-12-18';
  /** 300 days of made-up workouts: busy weeks, light weeks, a break, a few big days, removed and load-less rows. */
  const history = (() => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const out: Session[] = [];
    for (let i = 0; i < 300; i++) {
      const d = shiftDay(to, -i);
      if (i > 40 && i < 60) continue; // a break of 19 days
      const n = rnd() < 0.55 ? 1 : rnd() < 0.15 ? 2 : 0;
      for (let k = 0; k < n; k++) out.push(sess(`${d}T${String(7 + 5 * k).padStart(2, '0')}:00:00-05:00`, { load: Math.round((rnd() < 0.08 ? 150 : 20) + rnd() * 60) }));
    }
    out.push(sess(`${shiftDay(to, -3)}T09:00:00-05:00`, { load: 500, removed: true } as Partial<Session>));
    out.push(sess(`${shiftDay(to, -3)}T10:00:00-05:00`, {}));
    return out;
  })();
  it('gives every day exactly what strainTolerance gives that day: Strain, Tolerance, word and session count', () => {
    const from = shiftDay(to, -299);
    const days = cardioDays(history, from, to);
    expect(days).toHaveLength(300);
    expect(days[0]!.day).toBe(from);
    expect(days.at(-1)!.day).toBe(to);
    let words = 0;
    for (const d of days) {
      const st = strainTolerance(history, d.day);
      expect(d.load).toBe(dailyLoad(history, d.day, d.day).get(d.day));
      if (st) {
        words++;
        expect(d.word).toBe(st.word);
        expect(d.strain).toBe(st.strain);
        expect(d.tolerance).toBe(st.tolerance);
        expect(d.sessions28).toBe(st.sessions28);
      } else expect(d.word).toBeNull();
    }
    expect(words).toBeGreaterThan(200);
    expect(new Set(days.map((d) => d.word))).toEqual(new Set(['Detraining', 'Recovering', 'Maintaining', 'Productive', 'Overreaching', null]));
  });
  it('leaves removed rows and workouts without a load out, and is empty when from is after to', () => {
    expect(cardioDays(history, shiftDay(to, -3), shiftDay(to, -3))[0]!.load).toBe(dailyLoad(history, shiftDay(to, -3), shiftDay(to, -3)).get(shiftDay(to, -3)));
    expect(cardioDays(history, to, shiftDay(to, -1))).toEqual([]);
    expect(cardioDays([], shiftDay(to, -2), to).map((d) => d.word)).toEqual([null, null, null]);
  });
  it('keeps Polar’s fixed 0 to 300, raised to the next hundred only by a day above 300', () => {
    expect(fixedTop([])).toBe(300);
    expect(fixedTop([{ load: 64 }, { load: 299.5 }])).toBe(300);
    expect(fixedTop([{ load: 300 }])).toBe(300);
    expect(fixedTop([{ load: 301 }])).toBe(400);
    expect(fixedTop([{ load: 64 }, { load: 612 }])).toBe(700);
  });
  it('gives each workout its step against the 90 days before it, as Workouts does', () => {
    const s = history.find((x) => x.start.startsWith(shiftDay(to, -1)) && x.load !== undefined) ?? history.find((x) => x.load !== undefined && !x.removed)!;
    const avg = average90(history, s.start)!;
    expect(stepFor(history, s)).toBe(stepOf(s.load!, avg));
    expect(stepFor(history, { ...s, load: undefined } as Session)).toBeNull();
    expect(stepFor([s], s)).toBeNull();
  });
});
