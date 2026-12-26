import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CheckIn, MarkerLog } from '../../src/data/db';
import { daysOnPlan, familyDays, familyOf, recordDay, repairable, weekMarks, weeksInARow, type ActionDayLog, type ActionLog } from '../../src/today/action-log';
import { shift } from '../../src/today/baseline';
import { labPanel, monthStory } from '../../src/today/month';
import { payoffOf } from '../../src/today/payoff';
import { briefing, type StatusInput } from '../../src/today/status';
import { usageOf } from '../../src/today/usage';
import { primedLine, targetProgress, targetsFor, targetText, weekLoad, weeklyLine } from '../../src/today/week-plan';
import { pdfBytes, winAnsi, wrap } from '../../src/share/pdf';
import { dayRuns, defaultOpts, FOOT, spanText, summaryBlocks, type ShareData } from '../../src/share/summary';

/** Phase 6, build D (1.10.0-alpha.39): the action log, the payoff card, Week, Month, the shared summary and its PDF. */

const MON = '2026-12-14';
const TODAY = '2026-12-17'; // Thursday
let id = 0;
const day = (d: string, x: Partial<ActionDayLog> = {}): ActionDayLog => ({
  day: d, status: 'steady', acts: [{ id: 'train-planned', tag: 'Train', title: 'Train as planned' }, { id: 'fuel-protein', tag: 'Fuel', title: 'Protein at four meals' }, { id: 'sleep', tag: 'Sleep', title: 'Lights out by 22:30' }], done: [], not: [], guard: null, ...x
});
const logOf = (...es: ActionDayLog[]): ActionLog => Object.fromEntries(es.map((e) => [e.day, e]));

describe('the action log', () => {
  it('keeps a repair when the morning is written again, and drops days past 180', () => {
    let log = recordDay({}, day('2026-05-01'), TODAY);
    log = recordDay(log, { ...day(MON), repaired: TODAY }, TODAY);
    log = recordDay(log, day(MON, { done: ['sleep'] }), TODAY);
    expect(log[MON]!.repaired).toBe(TODAY);
    expect(log['2026-05-01']).toBeUndefined();
  });
  it('a day counts with one action done; one missed day a week can still count', () => {
    const log = logOf(day(MON, { status: 'primed', done: ['train-planned'] }), day(shift(MON, 1)), day(shift(MON, 2), { status: 'recover', done: ['sleep'] }));
    const w = weekMarks(log, MON, TODAY);
    expect(w.marks.map((m) => m.kind)).toEqual(['primed', 'fix', 'recover', 'today', 'ahead', 'ahead', 'ahead']);
    expect(w.onPlan).toBe(2);
    expect(repairable({ ...log, [shift(MON, 1)]: { ...log[shift(MON, 1)]!, repaired: TODAY } }, MON, TODAY)).toBeNull();
    expect(weekMarks({ ...log, [shift(MON, 1)]: { ...log[shift(MON, 1)]!, repaired: TODAY } }, MON, TODAY).onPlan).toBe(3);
  });
  it('weeks in a row at 5 or more', () => {
    const full = (mon: string) => Array.from({ length: 5 }, (_, i) => day(shift(mon, i), { done: ['sleep'] }));
    const log = logOf(...full(shift(MON, -7)), ...full(shift(MON, -14)), ...full(MON));
    expect(daysOnPlan(log, MON)).toBe(5);
    expect(weeksInARow(log, MON)).toBe(3);
    expect(weeksInARow(logOf(...full(shift(MON, -7))), MON)).toBe(1);
  });
  it('families', () => {
    expect(['train-easy', 'train-restday', 'fuel-hard', 'fuel-protein', 'stack-I07', 'sleep', 'caffeine'].map(familyOf)).toEqual(['train', 'rest', 'carbs', 'protein', 'stack', 'sleep', null]);
    const log = logOf(day(MON, { done: ['sleep', 'fuel-protein'] }), day(shift(MON, 1), { done: ['sleep'] }));
    expect(familyDays(log, MON, TODAY, 'sleep')).toBe(2);
    expect(familyDays(log, MON, TODAY, 'protein')).toBe(1);
  });
});

// Mornings for the briefing: HRV 57, 60, 63 for 60 days, then 7 days set by the test; check-ins of energy 4, soreness 2.
const nights = (n: number, f: (i: number) => number, end: string) => Array.from({ length: n }, (_, i) => ({ date: shift(end, i - n + 1), value: f(i), source: 'polar', id: ++id }));
const feel = (end: string, n: number, today?: Record<string, number>) => [
  ...Array.from({ length: n }, (_, i) => [['energy', 4], ['soreness', 2]].map(([metric, value]) => ({ metric: metric as string, value: value as number, date: shift(end, -(i + 1)), source: 'self', id: ++id }))).flat(),
  ...Object.entries(today ?? { energy: 4, soreness: 2 }).map(([metric, value]) => ({ metric, value, date: end, source: 'self', id: ++id }))
];
const morning = (d: string, last7: number, today?: Record<string, number>): StatusInput => ({ day: d, hrv: nights(70, (i) => (i < 63 ? 60 + 3 * ((i % 3) - 1) : last7), d), pulse: [], sleep: [], checkin: feel(d, 10, today), efforts: [] });

describe('the payoff card', () => {
  const T = shift(TODAY, -2); // Tuesday
  const then = briefing(morning(T, 50, { energy: 2, soreness: 4 }));
  const now = briefing(morning(TODAY, 59));
  const sleep = new Map([[shift(T, 1), 8 * 3600 + 12 * 60], [shift(T, 2), 7 * 3600 + 58 * 60]]);
  it('what you did, what moved, and how often before', () => {
    expect(then.status).toBe('recover');
    expect(now.status).toBe('steady');
    const log = logOf(
      day(shift(T, -30), { status: 'recover', done: ['train-easy'] }), day(shift(T, -29), { status: 'steady' }),
      day(T, { status: 'recover', acts: [{ id: 'train-easy', tag: 'Train', title: 'Swap today’s session for 40 min easy' }, { id: 'fuel-protein', tag: 'Fuel', title: 'Protein at four meals' }], done: ['train-easy', 'fuel-protein'] }),
      day(shift(T, 1), { status: 'steady', acts: [{ id: 'fuel-protein', tag: 'Fuel', title: 'Protein at four meals' }], done: ['fuel-protein'] })
    );
    const p = payoffOf(log, now, () => then, sleep)!;
    expect(p.headline).toBe('Back to Steady. Your 7-day HRV is inside your range again: 59 ms.');
    expect(p.did).toEqual([{ title: 'Swap today’s session for 40 min easy', days: ['Tue'] }, { title: 'Protein at four meals', days: ['Tue', 'Wed'] }]);
    expect(p.sleep).toBe('You slept 8 h 12 on Tuesday night and 7 h 58 on Wednesday.');
    expect([p.back, p.blocks]).toEqual([2, 2]);
    expect(p.moved).toBe(true);
  });
  it('says so when nothing moved; none without a Recover morning with an action done', () => {
    const log = logOf(day(T, { status: 'recover', done: ['sleep'] }));
    const flat = briefing(morning(TODAY, 50, { energy: 2, soreness: 4 }));
    const p = payoffOf(log, { ...flat, status: 'steady' }, () => then, new Map())!;
    expect(p.headline).toBe('Back to Steady. No clear change in your numbers yet; one night is noisy.');
    expect(p.moved).toBe(false);
    expect(p.blocks).toBe(1);
    expect(payoffOf(logOf(day(T, { status: 'recover' })), now, () => then, sleep)).toBeNull();
    expect(payoffOf(logOf(day(shift(TODAY, -4), { status: 'recover', done: ['sleep'] })), now, () => then, sleep)).toBeNull();
    expect(payoffOf(log, { ...now, status: 'recover' }, () => then, sleep)).toBeNull();
  });
});

describe('Today › Week', () => {
  it('Primed days and the nights before them', () => {
    const s = new Map([[MON, 7.6 * 3600], ['2026-12-19', 8 * 3600]]);
    expect(primedLine([MON, '2026-12-19'], s)).toEqual({ names: 'Monday and Saturday', line: 'Both followed nights of 7 h 30 or more.' });
    expect(primedLine([MON], s)).toEqual({ names: 'Monday' });
  });
  it('this week’s load against the weeks before it', () => {
    const e = [{ day: MON, rpe: 6, load: 600 }, { day: shift(MON, -7), rpe: 6, load: 400 }, { day: shift(MON, -14), rpe: 6, load: 800 }];
    expect(weekLoad(e, MON, TODAY)).toEqual({ thisWeek: 600, lastWeek: 400, avg: 600 });
    expect(weekLoad([], MON, TODAY)).toEqual({ thisWeek: 0, lastWeek: 0, avg: null });
  });
  it('the weekly health check in one line', () => {
    const c = (weekly: CheckIn['weekly']): CheckIn => ({ id: ++id, date: MON, source: 'weekly', weekly });
    expect(weeklyLine([c({ q: [1, 1, 0, 1], kind: 'injury', where: 'knee', score: 24 })], MON)).toBe('Weekly health check: a minor knee problem, logged.');
    expect(weeklyLine([c({ q: [0, null, null, null], score: 0 })], MON)).toBe('Weekly health check: no problems.');
    expect(weeklyLine([], MON)).toBe('Weekly health check: not done yet this week.');
  });
  // One pattern moved to the day-pairs engine in 1.10.0-alpha.47 (src/today/pairs.ts; tests/unit/pairs.test.ts).
  it('a target one step up from this week, counted from Monday', () => {
    const log = logOf(day(MON, { done: ['sleep'] }), day(shift(MON, 1), { done: ['sleep', 'fuel-protein'] }), day(shift(MON, 2)));
    const t = targetsFor(log, MON, TODAY);
    expect(t[0]).toEqual({ fam: 'protein', now: 1, n: 2 }); // done on some days, not every day it came up
    const sleepT = t.find((x) => x.fam === 'sleep')!;
    expect(targetText(sleepT)).toBe('Lights out on time on 3 nights');
    expect(targetProgress(log, { fam: 'sleep' }, MON, TODAY)).toBe(2);
    expect(t[t.length - 1]).toMatchObject({ fam: 'plan', now: 2, n: 3 });
  });
});

describe('Today › Month', () => {
  it('the action that grew and the signal that moved', () => {
    const log: ActionLog = {};
    for (let w = 0; w < 4; w++) for (let i = 0; i < 2 + w; i++) log[shift(shift(MON, -21 + 7 * w), i)] = day(shift(shift(MON, -21 + 7 * w), i), { done: ['sleep'] });
    const first = briefing(morning(shift(MON, -15), 52));
    const now = briefing(morning(TODAY, 66));
    const s = monthStory(log, MON, TODAY, { first, now }, new Map(), new Map());
    expect(s.label).toBe('Four weeks · 23 Nov to 20 Dec');
    expect(s.headline).toBe('Lights out on time went from 2 to 4 nights a week, and your 7-day HRV went from 52 to 66 ms.');
    expect(s.weeks.map((w) => w.plan)).toEqual([2, 3, 4, 4]); // this week counts to today
    expect(s.pills[0]).toBe('After, not proof');
  });
  it('labs against the lab’s own printed range', () => {
    const r = (metric: string, value: number, x: Partial<MarkerLog> = {}): MarkerLog => ({ id: ++id, metric, value, unit: '', date: '2026-12-02', source: 'lab', tier: 'R', ...x } as MarkerLog);
    const p = labPanel([r('ferritin', 42, { refLow: 30, refHigh: 400 }), r('vitamin_d_25oh', 58, { refLow: 75, refHigh: 250 }), r('ferritin', 20, { date: '2026-10-01' })], logOf(day(shift(TODAY, -3), { acts: [{ id: 'fuel-iron', tag: 'Fuel', title: 'Iron' }], done: ['fuel-iron'] })), TODAY)!;
    expect(p.date).toBe('2026-12-02');
    expect(p.lines.map((l) => [l.label, l.state])).toEqual([['25(OH)D', 'below'], ['Ferritin', 'inside']]);
    expect(p.lines[0]!.text).toBe('Below the lab’s printed range, 75–250. A professional may help: share it with your staff.');
    expect(p.lines[1]!.text).toBe('Inside the lab’s printed range, 30–400. Iron-rich meals on 1 of 28 days: the food actions continue.');
    expect(JSON.stringify(p)).not.toMatch(/supplement|deficien|diagnos/i);
  });
});

describe('the shared summary', () => {
  const T = shift(TODAY, -2);
  const data = (x: Partial<ShareData> = {}): ShareData => ({
    today: TODAY,
    brief: (d) => (d === T ? briefing({ ...morning(d, 50, { energy: 2, soreness: 4 }), unwell: true, symptoms: ['cold'] }) : briefing(morning(d, 59))),
    log: logOf(day(T, { status: 'recover', acts: [{ id: 'train-easy', tag: 'Train', title: 'Swap today’s session for 40 min easy' }], done: ['train-easy'], guard: 'load' })),
    checkIns: [{ id: 1, date: T, source: 'self', unwell: true, symptoms: ['cold'], note: 'Knee a bit sore on landings.' }, { id: 2, date: shift(TODAY, -3), source: 'weekly', weekly: { q: [1, 1, 0, 1], kind: 'injury', where: 'left knee', score: 24 } }],
    rows: [], efforts: [{ day: T, rpe: 3, load: 120 }], sessions: [{ start: `${T}T17:30:00`, durationMin: 40 }], doses: [], nutrition: [], ...x
  });
  const text = (b: ReturnType<typeof summaryBlocks>) => b.map((x) => ('label' in x ? `${x.label}: ${x.text}` : x.text)).join('\n');
  it('coach: status, availability, load, flags and actions; nothing personal unless ticked', () => {
    const t = text(summaryBlocks(data({ name: 'Nova' }), defaultOpts('coach')));
    expect(t).toContain('Wellness summary · 4–17 Dec');
    expect(t).toContain('For the coach · made on this phone by the member (Nova) · 17 Dec 2026');
    expect(t).toMatch(/Mornings: 13 Steady · 1 Recover · 0 Primed/);
    expect(t).toContain('Availability: Easy days only: 1 (from the member’s check-ins).');
    expect(t).toContain('Flags: This week’s load over last week’s by more than 10% (15 Dec)');
    expect(t).toContain('Suggested: 15 Dec: Swap today’s session for 40 min easy (done)');
    expect(t).not.toMatch(/cold|knee|Symptoms|Weekly health check/i);
  });
  it('medical staff: adds symptoms, trends and, by default, the weekly health check', () => {
    const t = text(summaryBlocks(data(), defaultOpts('medical')));
    expect(t).toContain('Symptoms noted: 15 Dec: sore throat or cold');
    expect(t).toContain('Weekly health check: 14 Dec: minor, injury, left knee');
    expect(t).toMatch(/Trends: 7-day HRV \d+ -> \d+ ms \(own range \d+–\d+ ms\)/);
    expect(t).not.toContain('Knee a bit sore');
    expect(text(summaryBlocks(data(), { ...defaultOpts('medical'), notes: true }))).toContain('Notes: 15 Dec: Knee a bit sore on landings.');
  });
  it('day spans', () => {
    expect(dayRuns(['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-01'])).toEqual(['1 Dec', '15–17 Dec']);
    expect(spanText('2026-11-28', '2026-12-11')).toBe('28 Nov – 11 Dec');
  });
});

describe('the PDF', () => {
  it('WinAnsi text, wrapped by Helvetica widths', () => {
    expect(winAnsi('Steady · 4–17 Dec µg ’ → ≥')).toEqual([...'Steady '].map((c) => c.charCodeAt(0)).concat([0xb7, 32, 52, 0x96, 49, 55, 32, 68, 101, 99, 32, 0xb5, 103, 32, 0x92, 32, 45, 62, 32, 62, 61]));
    const ls = wrap('Member-generated wellness summary, not a medical record. Shared for the member’s support, not for selection.', 200, 10);
    expect(ls.length).toBeGreaterThan(1);
    expect(ls.join(' ')).toBe('Member-generated wellness summary, not a medical record. Shared for the member’s support, not for selection.');
  });
  it('a valid file whose text reads back', () => {
    const blocks = summaryBlocks({ today: TODAY, brief: (d) => briefing(morning(d, 60)), log: {}, checkIns: [], rows: [], efforts: [], sessions: [], doses: [], nutrition: [] }, { ...defaultOpts('coach'), days: 28 });
    const many = [...blocks, ...Array.from({ length: 60 }, (_, i) => ({ kind: 'row' as const, label: `Row ${i}`, text: 'A long line of text that wraps onto the next line once it is past the column width of the page.' }))];
    const bytes = pdfBytes(many, FOOT, 'Wellness summary');
    expect(new TextDecoder('latin1').decode(bytes.slice(0, 8))).toBe('%PDF-1.4');
    const dir = mkdtempSync(join(tmpdir(), 'pdf-'));
    const f = join(dir, 's.pdf');
    writeFileSync(f, bytes);
    if (existsSync('/usr/bin/qpdf')) expect(() => execFileSync('qpdf', ['--check', f], { stdio: 'pipe' })).not.toThrow();
    if (existsSync('/usr/bin/pdftotext')) {
      const t = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
      expect(t).toContain('Wellness summary · 20 Nov–17 Dec'.replace('20 Nov–17 Dec', '20 Nov – 17 Dec'));
      expect(t).toContain('Member-generated wellness summary, not a medical record.');
      expect(t).toContain('Row 59');
      expect(t).toMatch(/\b3 ?\/ ?3\b/);
    }
  });
});

describe('usage, counted on this phone', () => {
  it('day 7 and day 30, actions done, not today, guardrails passed over', () => {
    const first = shift(TODAY, -29);
    const rows = [first, shift(first, 6), TODAY].map((d) => ({ id: ++id, metric: 'energy', value: 4, date: d, source: 'self', unit: '', tier: 'F' } as MarkerLog));
    const log = logOf(day(MON, { done: ['sleep'], not: ['fuel-protein'], guard: 'sleep', guardPassed: true }), day(shift(MON, 1), { guard: 'load' }));
    expect(usageOf(rows, log, TODAY)).toMatchObject({ first, day7: 'yes', day30: 'yes', checkInDays: 3, shown: 6, done: 1, not: 1, guards: 2, passed: 1 });
    expect(usageOf(rows.slice(2), {}, TODAY)).toMatchObject({ day7: 'not yet', day30: 'not yet' });
  });
});
