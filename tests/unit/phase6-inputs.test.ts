import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, type PersonalDB } from '../../src/data/db';
import { commitImport, planImport } from '../../src/import/pipeline';
import { buildMorning } from '../../src/import/morning';
import { loadMorning } from '../../src/import/morning-store';
import type { CheckInRecord, ParsedImport } from '../../src/import/types';
import { adviceFor, emergencyNumber, levelOf, noted, SYMPTOMS, TALK_LEVELS } from '../../src/today/symptoms';
import { asked, scoreOf, sameWhere3, substantial, levelText, weekStart, questions, type WeeklyRecord } from '../../src/today/weekly';
import { daysToUsual, usualOf } from '../../src/today/usual';
import { editable, perceivedLoad, polarRating, ratingOf, weekLoads, RPE_METRIC, MINUTES_METRIC } from '../../src/train/effort';
import { metric, toCanonical } from '../../src/metrics/registry';
import { TESTS } from '../../src/setup/polar';

/** Phase 6, build A (1.10.0-alpha.36): the morning's new inputs, the weekly check and the effort tap. */

const opened: PersonalDB[] = [];
let n = 0;
function db(): PersonalDB {
  const d = openPersonalDb(`phase6-${n++}`);
  opened.push(d);
  return d;
}
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
});
const form = (checkIns: CheckInRecord[]): ParsedImport => ({ source: 'morning', sourceLabel: 'Morning check-in', fileName: 'typed', rowsRead: 1, observations: [], sessions: [], checkIns, skipped: [], warnings: [] });

describe('feeling unwell', () => {
  it('takes the highest level among what was ticked, in the order now, head, check, staff, easy', () => {
    expect(levelOf(undefined)).toBeNull();
    expect(levelOf(false)).toBeNull();
    expect(levelOf(true)).toBe('easy');
    expect(levelOf(true, ['cold'])).toBe('easy');
    expect(levelOf(true, ['cold', 'fever'])).toBe('staff');
    expect(levelOf(true, ['fever', 'pain'])).toBe('check');
    expect(levelOf(true, ['pain', 'head'])).toBe('head');
    expect(levelOf(true, ['head', 'chest', 'fever'])).toBe('now');
    expect(levelOf(true, ['nonsense'])).toBe('easy');
  });
  it('sends the heart and breathing symptoms, a head knock and pain at rest to a person', () => {
    const talk = SYMPTOMS.filter((s) => TALK_LEVELS.includes(s.level)).map((s) => s.id);
    expect(talk).toEqual(['chest', 'breath', 'faint', 'heart', 'head', 'pain']);
  });
  it('repeats what was noted in plain words and names no cause', () => {
    expect(noted(['chest'])).toBe('chest pain or pressure');
    expect(noted(['head', 'chest'], 'now')).toBe('chest pain or pressure');
    expect(noted(['chest', 'faint'])).toBe('chest pain or pressure and dizzy or fainted');
    expect(noted(['head'])).toBe('a head knock');
    for (const l of ['now', 'head', 'check', 'staff', 'easy'] as const) {
      const t = adviceFor(l, { under18: true });
      expect(t).not.toMatch(/diagnos|disease|infection|concussion|heart attack|myocarditis|fracture|you have/i);
    }
    expect(adviceFor('head', { under18: true })).toContain('parent or guardian and your coach');
    expect(adviceFor('head')).not.toContain('parent');
    expect(adviceFor('staff')).toBe('Please skip training today and talk to your doctor or medical staff.');
  });
  it('dials the local emergency number from the phone’s region, 112 where it is not known', () => {
    expect(emergencyNumber('en-US')).toBe('911');
    expect(emergencyNumber('fr-CA')).toBe('911');
    expect(emergencyNumber('en-GB')).toBe('999');
    expect(emergencyNumber('en-AU')).toBe('000');
    expect(emergencyNumber('en-NZ')).toBe('111');
    expect(emergencyNumber('ro-RO')).toBe('112');
    expect(emergencyNumber('en')).toBe('112');
  });
  it('is saved on the morning check-in, compared on save, and read back with the morning', async () => {
    const d = db();
    const built = buildMorning('2026-12-14', [{ metric: 'stress', raw: '3', unit: 'score 1–5' }], undefined, { unwell: true, symptoms: ['fever', 'cold'] });
    expect(built.checkIn).toEqual({ date: '2026-12-14', source: 'self', unwell: true, symptoms: ['fever', 'cold'] });
    expect(buildMorning('2026-12-14', [], undefined, { unwell: false, symptoms: ['fever'] }).checkIn).toEqual({ date: '2026-12-14', source: 'self', unwell: false });
    const first = await planImport(d, { ...form([built.checkIn]), observations: built.observations });
    await commitImport(d, first, new Set(), 'form');
    const m = await loadMorning(d, '2026-12-14');
    expect(m).toMatchObject({ unwell: true, symptoms: ['fever', 'cold'], values: { stress: 3 } });
    // the same answer again: nothing new; a changed answer is held for the form to keep
    expect((await planImport(d, form([{ date: '2026-12-14', source: 'self', unwell: true, symptoms: ['cold', 'fever'] }]))).duplicates).toBe(1);
    const changed = await planImport(d, form([{ date: '2026-12-14', source: 'self', unwell: false }]));
    expect(changed.held).toHaveLength(1);
    expect(changed.held[0]!.reason).toBe('Stored: unwell: cold, fever. New: well.');
    await commitImport(d, changed, new Set(changed.held.map((h) => h.key)), 'form');
    expect(await loadMorning(d, '2026-12-14')).toMatchObject({ unwell: false });
  });
});

describe('weekly health check (after OSTRC-H2)', () => {
  it('scores 0, 8, 17 and 25 an answer, ends at "no problems" and counts "not at all" as 100', () => {
    expect(scoreOf([null, null, null, null])).toBeNull();
    expect(scoreOf([0, null, null, null])).toBe(0);
    expect(scoreOf([3, null, null, null])).toBe(100);
    expect(scoreOf([1, 0, 0, 1])).toBe(16);
    expect(scoreOf([1, 1, 2, 1])).toBe(8 + 8 + 17 + 8);
    expect(scoreOf([2, 3, 3, 3])).toBe(17 + 25 + 25 + 25);
    expect(scoreOf([1, 1, null, 1])).toBeNull();
    expect(asked(0)).toEqual([0]);
    expect(asked(3)).toEqual([0]);
    expect(asked(1)).toEqual([0, 1, 2, 3]);
  });
  it('calls a problem substantial when it cut training or performance moderately or more, or stopped it', () => {
    expect(substantial([1, 1, 1, 3])).toBe(false);
    expect(substantial([1, 2, 0, 0])).toBe(true);
    expect(substantial([2, 0, 2, 0])).toBe(true);
    expect(substantial([3, null, null, null])).toBe(true);
    expect(levelText({ q: [0, null, null, null], score: 0 })).toBe('No problem');
    expect(levelText({ q: [1, 1, 1, 1], score: 32 })).toBe('Minor');
    expect(levelText({ q: [2, 2, 1, 1], score: 50 })).toBe('Substantial');
  });
  it('asks four questions of four answers each, in words for sport or for everyday exercise', () => {
    for (const sport of [true, false]) {
      const q = questions(sport);
      expect(q).toHaveLength(4);
      expect(q.every((x) => x.options.length === 4)).toBe(true);
    }
    expect(questions(true)[0]!.text).toContain('training and matches');
    expect(questions(false)[0]!.text).toContain('usual exercise');
  });
  it('counts weeks from Monday', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-17')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
  });
  it('finds the same place on three weekly checks in a row, and only then', () => {
    const w = (where: string, score = 25): WeeklyRecord => ({ q: [1, 1, 0, 1], score, kind: 'injury', where });
    const three = [{ date: '2026-11-30', weekly: w('Left knee') }, { date: '2026-12-07', weekly: w('left  knee') }, { date: '2026-12-14', weekly: w('LEFT KNEE') }];
    expect(sameWhere3(three)).toBe('LEFT KNEE');
    expect(sameWhere3(three.slice(1))).toBeNull();
    expect(sameWhere3([{ ...three[0]!, date: '2026-11-23' }, ...three.slice(1)])).toBeNull(); // a week missed
    expect(sameWhere3([three[0]!, { date: '2026-12-07', weekly: w('right ankle') }, three[2]!])).toBeNull();
    expect(sameWhere3([three[0]!, { date: '2026-12-07', weekly: { q: [0, null, null, null], score: 0 } }, three[2]!])).toBeNull();
    // the latest answer of a week counts
    expect(sameWhere3([...three, { date: '2026-12-16', weekly: { q: [0, null, null, null], score: 0 } }])).toBeNull();
  });
  it('is stored as a check-in of its own, apart from the morning’s', async () => {
    const d = db();
    const rec: WeeklyRecord = { q: [1, 1, 0, 1], score: 16, kind: 'injury', where: 'Left knee' };
    await commitImport(d, await planImport(d, form([{ date: '2026-12-14', source: 'weekly', weekly: rec }])), new Set(), 'form');
    await commitImport(d, await planImport(d, form([{ date: '2026-12-14', source: 'self', note: 'travel' }])), new Set(), 'form');
    expect((await d.checkIns.toArray()).map((c) => c.source).sort()).toEqual(['self', 'weekly']);
    expect(await loadMorning(d, '2026-12-14')).toMatchObject({ note: 'travel' });
    expect((await planImport(d, form([{ date: '2026-12-14', source: 'weekly', weekly: { ...rec } }]))).duplicates).toBe(1);
    const changed = await planImport(d, form([{ date: '2026-12-14', source: 'weekly', weekly: { q: [0, null, null, null], score: 0 } }]));
    expect(changed.held).toHaveLength(1);
    expect(changed.held[0]!.reason).toBe('Stored: weekly check 16 of 100. New: weekly check 0 of 100.');
  });
});

describe('your usual', () => {
  const rows = (vals: [string, number][]) => vals.map(([date, value], i) => ({ date, value, id: i + 1 }));
  it('is the median of one value a day over the 28 days before, from 5 days on', () => {
    const r = rows([['2026-12-01', 4], ['2026-12-02', 4], ['2026-12-03', 3], ['2026-12-04', 5]]);
    expect(usualOf(r, '2026-12-10')).toBeNull();
    expect(daysToUsual(r, '2026-12-10')).toBe(1);
    const five = [...r, { date: '2026-12-05', value: 2, id: 9 }];
    expect(usualOf(five, '2026-12-10')).toBe(4);
    expect(daysToUsual(five, '2026-12-10')).toBe(0);
    expect(usualOf([...five, { date: '2026-12-06', value: 1, id: 10 }], '2026-12-10')).toBe(3.5);
  });
  it('leaves out the day itself and days over 28 back, and takes the latest value of a day', () => {
    const r = rows([['2026-11-01', 1], ['2026-12-01', 4], ['2026-12-02', 4], ['2026-12-03', 4], ['2026-12-04', 4], ['2026-12-10', 1]]);
    expect(usualOf(r, '2026-12-10')).toBeNull();
    const fix = [...r, { date: '2026-12-05', value: 1, id: 20 }, { date: '2026-12-05', value: 5, id: 21 }];
    expect(usualOf(fix, '2026-12-10')).toBe(4);
  });
});

describe('workout effort (session RPE)', () => {
  it('reads Polar Flow’s rating back from its perceived load and the minutes', () => {
    expect(polarRating({ start: '2026-12-01T18:00:00', durationMin: 60, perceivedLoad: 180 })).toEqual({ rpe: 3, minutes: 60, from: 'polar' });
    expect(polarRating({ start: '2026-12-01T18:00:00', durationMin: 47.5, perceivedLoad: 95 })).toEqual({ rpe: 2, minutes: 48, from: 'polar' });
    expect(polarRating({ start: '2026-12-01T18:00:00', durationMin: 60, perceivedLoad: 200 })).toBeNull();
    expect(polarRating({ start: '2026-12-01T18:00:00', durationMin: 60 })).toBeNull();
  });
  it('prefers a rating typed here, and keeps its minutes', () => {
    const s = { start: '2026-12-01T18:00:00-05:00', durationMin: 60, perceivedLoad: 180 };
    expect(ratingOf(s, [])).toMatchObject({ rpe: 3, from: 'polar' });
    const logs = [{ metric: RPE_METRIC, date: s.start, value: 7, id: 1 }, { metric: MINUTES_METRIC, date: s.start, value: 75, id: 2 }, { metric: RPE_METRIC, date: s.start, value: 8, id: 3 }];
    const r = ratingOf(s, logs)!;
    expect(r).toEqual({ rpe: 8, minutes: 75, from: 'self' });
    expect(perceivedLoad(r)).toBe(600);
  });
  it('can be changed for 24 hours after the workout ends', () => {
    const s = { start: '2026-12-01T18:00:00Z', end: '2026-12-01T19:15:00Z' };
    expect(editable(s, Date.parse('2026-12-02T19:00:00Z'))).toBe(true);
    expect(editable(s, Date.parse('2026-12-02T19:16:00Z'))).toBe(false);
    expect(editable({ start: '2026-12-01T18:00:00Z', durationMin: 60 }, Date.parse('2026-12-02T18:59:00Z'))).toBe(true);
  });
  it('adds up the week from Monday, last week, the 4 weeks before, and monotony', () => {
    const rated = [
      { start: '2026-12-14T18:00:00', load: 525 }, // Mon
      { start: '2026-12-16T18:00:00', load: 300 }, // Wed
      { start: '2026-12-08T18:00:00', load: 400 }, // last week
      { start: '2026-11-20T18:00:00', load: 800 }, // 4 weeks back
      { start: '2026-11-01T18:00:00', load: 999 } // older: not counted
    ];
    const w = weekLoads(rated, '2026-12-17');
    expect(w).toMatchObject({ thisWeek: 825, lastWeek: 400, avg4: 300, rated: 2 });
    // days 12-11 … 12-17: 0, 0, 0, 525, 0, 300, 0: mean 117.9, sample SD 211.5
    expect(w.monotony).toBe(0.6);
    expect(weekLoads([], '2026-12-17')).toMatchObject({ thisWeek: 0, avg4: null, monotony: null });
  });
});

describe('the quick test’s average', () => {
  it('saves the jump and balance averages in the same units as the best', () => {
    expect(TESTS.jump.avg).toBe('cmj_height_avg');
    expect(TESTS.sls.avg).toBe('single_leg_stance_ec_avg');
    expect(TESTS.rhr.avg).toBeUndefined();
    expect(metric('cmj_height_avg').unit).toBe(metric('cmj_height').unit);
    expect(toCanonical('cmj_height_avg', 35.8, 'cm')).toBeCloseTo(0.358, 6);
    expect(metric('single_leg_stance_ec_avg').unit).toBe('s');
  });
});
