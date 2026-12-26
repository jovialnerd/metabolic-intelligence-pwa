import { describe, expect, it } from 'vitest';
import { shift } from '../../src/today/baseline';
import {
  bestOf, compareRows, condOf, lastMornings, median, PAIR_N, patternOf, patternShort, patternWords, testDay, testEnd, testResult,
  testText, YOUTH, type Morning
} from '../../src/today/pairs';

// Day pairs (design Phase 2, boards 79–81) and the two-week test, 1.10.0-alpha.47. The fixture is board 80's own
// 14 mornings, so the pattern and board 81's table can be checked against the design's numbers.

const hm = (h: number, m: number) => (h * 60 + m) * 60;
// day, jump (cm), sleep, doses taken of 20, hard session the day before, HRV in band
const BOARD_80: [string, number, number, number, boolean, boolean][] = [
  ['2026-12-17', 36.2, hm(8, 8), 20, false, true],
  ['2026-12-16', 33.9, hm(7, 0), 16, false, true],
  ['2026-12-15', 35.6, hm(7, 55), 20, false, true],
  ['2026-12-14', 33.5, hm(7, 26), 20, true, true],
  ['2026-12-13', 35.1, hm(7, 41), 18, false, true],
  ['2026-12-12', 32.4, hm(6, 20), 19, true, false],
  ['2026-12-11', 34.2, hm(7, 10), 20, false, true],
  ['2026-12-10', 33.0, hm(6, 45), 14, true, false],
  ['2026-12-09', 35.9, hm(8, 2), 20, false, true],
  ['2026-12-08', 33.8, hm(7, 20), 17, false, true],
  ['2026-12-07', 32.6, hm(6, 38), 20, true, false],
  ['2026-12-06', 35.4, hm(7, 50), 20, false, true],
  ['2026-12-05', 34.0, hm(7, 35), 18, false, true],
  ['2026-12-04', 33.1, hm(6, 52), 20, true, false]
];
const board: Morning[] = BOARD_80.map(([day, v, sleep, taken, hard, band]) => ({ day, v, sleep, doses: { taken, planned: 20 }, hard, hrvBand: band ? 'in' : 'below' }));

describe('what came before a morning', () => {
  it('reads each condition, and leaves it unknown when nothing was recorded', () => {
    const m: Morning = { day: '2026-12-17', v: 1, sleep: hm(7, 30), doses: { taken: 3, planned: 3 }, hard: false, lights: true };
    expect(condOf(m, 'sleep')).toBe(true);
    expect(condOf({ ...m, sleep: hm(7, 29) }, 'sleep')).toBe(false);
    expect(condOf(m, 'doses')).toBe(true);
    expect(condOf({ ...m, doses: { taken: 2, planned: 3 } }, 'doses')).toBe(false);
    expect(condOf({ ...m, doses: { taken: 0, planned: 0 } }, 'doses')).toBeUndefined();
    expect(condOf(m, 'rest')).toBe(true);
    expect(condOf(m, 'lights')).toBe(true);
    expect(condOf(m, 'carbs')).toBeUndefined();
    expect(condOf({ day: 'x', v: 1 }, 'sleep')).toBeUndefined();
  });
});

describe('the best mornings', () => {
  it('are the 5 highest, against the other 9', () => {
    const s = bestOf(board)!;
    expect(s.best.map((m) => m.v)).toEqual([36.2, 35.9, 35.6, 35.4, 35.1]);
    expect(s.rest).toHaveLength(9);
  });
  it('take in a tie at the fifth, and give up when the mornings are too alike', () => {
    const energy = (vs: number[]): Morning[] => vs.map((v, i) => ({ day: shift('2026-12-17', -i), v }));
    expect(bestOf(energy([5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2]))!.best).toHaveLength(6);
    expect(bestOf(energy([4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3]))).toBeNull();
    expect(bestOf(energy(Array(14).fill(3)))).toBeNull();
    expect(bestOf(energy([5, 4, 3, 2, 1]))).toBeNull();
  });
});

describe('the pattern (Phase 2: 14 mornings, best 5 against the other 9)', () => {
  it('reproduces board 80: sleep came before all 5 best jump days and 1 of the other 9', () => {
    const p = patternOf(board, 'jump')!;
    expect(p).toMatchObject({ cond: 'sleep', best: 5, bestWith: 5, other: 9, otherWith: 1, also: { cond: 'doses', with: 4 } });
    expect(patternWords(p)).toEqual({
      main: 'Your 5 best jump days all followed nights of 7 h 30 or more.',
      so: 'So did 1 of the other 9.',
      also: '4 of the 5 also followed a day with every dose taken.'
    });
    expect(patternShort(p)).toBe('Lined up with your best days: nights of 7 h 30 or more came before all 5 of them.');
  });
  it('waits for 14 mornings and uses only the last 14', () => {
    expect(patternOf(board.slice(0, 13), 'jump')).toBeNull();
    const older: Morning[] = Array.from({ length: 10 }, (_, i) => ({ day: shift('2026-12-03', -i), v: 40, sleep: hm(5, 0) }));
    expect(lastMornings([...older, ...board])).toHaveLength(PAIR_N);
    expect(patternOf([...older, ...board], 'jump')?.cond).toBe('sleep');
  });
  it('needs the condition before every best morning, and before under half of the others', () => {
    const noSleep = board.map((m) => (m.day === '2026-12-15' ? { ...m, sleep: hm(6, 0) } : m));
    // sleep now misses one best day; a rest or light day the day before (5 of 5, 4 of 9 others) is left
    expect(patternOf(noSleep, 'jump')?.cond).toBe('rest');
    const allRest = noSleep.map((m) => ({ ...m, hard: false }));
    expect(patternOf(allRest, 'jump')).toBeNull();
    // a condition recorded on fewer than 5 of the others does not count
    const best = new Set(bestOf(board)!.best.map((m) => m.day));
    let dropped = 0;
    const fewSleep = board.map((m) => {
      const out: Morning = { ...m, hard: undefined };
      if (!best.has(m.day) && dropped < 5) { dropped++; delete out.sleep; }
      return out;
    });
    expect(patternOf(fewSleep, 'jump')).toBeNull();
  });
  it('words follow the measure', () => {
    const e = patternOf(board, 'energy')!;
    expect(patternWords(e).main).toBe('Your 5 best mornings all followed nights of 7 h 30 or more.');
    expect(patternWords(patternOf(board, 'hrv')!).main).toBe('Your 5 best HRV mornings all followed nights of 7 h 30 or more.');
  });
});

describe('under 18 (board 115)', () => {
  it('counts sleep from 8 h and leaves food and supplements out of patterns and tests', () => {
    expect(condOf({ day: 'x', v: 1, sleep: hm(7, 55) }, 'sleep', YOUTH)).toBe(false);
    expect(condOf({ day: 'x', v: 1, sleep: hm(8, 0) }, 'sleep', YOUTH)).toBe(true);
    // board 80's best nights include 7 h 41 to 7 h 55: under 8 h, so sleep is no line; doses are not read at all
    const p = patternOf(board, 'jump', YOUTH)!;
    expect(p.cond).toBe('rest');
    expect(p.also).toBeUndefined();
    const s = bestOf(board)!;
    expect(compareRows(s.best, s.rest, YOUTH).map((r) => r.id)).toEqual(['sleep', 'hrv', 'rest']);
    expect(testText('sleep', YOUTH)).toBe('Sleep 8 h or more');
    const sleepy = board.map((m) => ({ ...m, sleep: m.sleep! + hm(0, 20) }));
    expect(patternWords(patternOf(sleepy, 'jump', YOUTH)!).main).toBe('Your 5 best jump days all followed nights of 8 h or more.');
  });
});

describe('board 81: the best 5 against the other 9', () => {
  it('gives the design’s numbers', () => {
    const s = bestOf(board)!;
    const rows = Object.fromEntries(compareRows(s.best, s.rest).map((r) => [r.id, [r.best, r.other]]));
    expect(rows).toEqual({
      sleep: ['7 h 55', '7 h 01'],
      doses: ['4 of 5', '4 of 9'],
      hrv: ['5 of 5', '5 of 9'],
      rest: ['0 of 5', '5 of 9']
    });
  });
});

describe('the two-week test', () => {
  it('counts its days and never concludes before day 14', () => {
    const t = { cond: 'sleep' as const, measure: 'jump' as const, start: '2026-12-18' };
    expect(testDay(t, '2026-12-18')).toBe(1);
    expect(testDay(t, '2026-12-21')).toBe(4);
    expect(testEnd(t)).toBe('2026-12-31');
    expect(testDay(t, '2026-12-31')).toBe(14);
    expect(testDay(t, '2027-01-01')).toBe(15);
  });
  it('reads the 14 mornings after its nights against the 14 before, and says only what was kept and the middle values', () => {
    const t = { cond: 'sleep' as const, measure: 'jump' as const, start: '2026-12-18' };
    const during: Morning[] = Array.from({ length: 14 }, (_, i) => ({ day: shift('2026-12-19', i), v: 35 + (i % 3), sleep: i < 11 ? hm(7, 45) : hm(6, 30) }));
    const r = testResult(t, [...board, ...during]);
    expect(r).toEqual({ kept: 11, recorded: 14, during: 36, nDuring: 14, before: median(board.map((m) => m.v)), nBefore: 14 });
    expect(r.before).toBeCloseTo(33.95, 10);
  });
});
