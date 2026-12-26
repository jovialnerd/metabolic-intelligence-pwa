import { describe, expect, it } from 'vitest';
import { shift } from '../../src/today/baseline';
import { briefing, guardsOf, type Guard, type StatusInput } from '../../src/today/status';
import { actionSlots, caffeineCut, caffeineGuard, todaysActions, type ActionContext } from '../../src/today/actions';
import { noteShown, notePassed, passedToday, pickGuard, steppedBack } from '../../src/today/guard-budget';
import { bandOf } from '../../src/today/fuel';
import { staffItems } from '../../src/today/staff';
import type { MarkerLog } from '../../src/data/db';

/** Phase 6, build C (1.10.0-alpha.38): guardrails, their budget, the action bank and fuel bands. */

const DAY = '2026-12-17'; // a Thursday
let id = 0;
const nights = (n: number, f: (i: number) => number, end = DAY) => Array.from({ length: n }, (_, i) => ({ date: shift(end, i - n + 1), value: f(i), source: 'polar', id: ++id }));
const feel = (n: number, usual: Record<string, number>, today?: Record<string, number>) => [
  ...Array.from({ length: n }, (_, i) => Object.entries(usual).map(([metric, value]) => ({ metric, value, date: shift(DAY, -(i + 1)), source: 'self', id: ++id }))).flat(),
  ...Object.entries(today ?? {}).map(([metric, value]) => ({ metric, value, date: DAY, source: 'self', id: ++id }))
];
const usual = { energy: 4, soreness: 2 };
const input = (x: Partial<StatusInput>): StatusInput => ({ day: DAY, hrv: [], pulse: [], sleep: [], checkin: feel(10, usual, usual), efforts: [], ...x });
const ids = (g: Guard[]) => g.map((x) => x.id);

describe('guardrails', () => {
  it('no rest day in 7, two hard days, a long session', () => {
    const sessions = Array.from({ length: 9 }, (_, i) => ({ start: `${shift(DAY, -(i + 1))}T18:00:00`, durationMin: i === 0 ? 100 : 60 }));
    const efforts = [{ day: shift(DAY, -1), rpe: 8 }, { day: shift(DAY, -2), rpe: 7 }];
    const b = briefing(input({ sessions, efforts }));
    expect(ids(b.guards)).toEqual(['norest', 'hard2', 'long']);
    expect(b.guards[0]!.text).toBe('Seven days without a break. Today’s top action is rest or an easy day.');
    expect(b.guards[1]!.detail).toBe('Efforts 7 and 8 on the last two days.');
    expect(b.guards[2]!.detail).toMatch(/^100 min on .+; your longest in the 30 days before: 60 min\.$/);
    // any guardrail rules Primed out
    expect(b.status).toBe('steady');
  });
  it('this week’s load over last week’s by more than 10%', () => {
    const mon = '2026-12-14';
    const efforts = [{ day: mon, rpe: 6, load: 600 }, { day: shift(mon, 2), rpe: 6, load: 600 }, { day: shift(mon, -5), rpe: 6, load: 1000 }];
    const g = briefing(input({ efforts })).guards.find((x) => x.id === 'load')!;
    expect(g.detail).toBe('Your load: 1,200 this week, 1,000 last week (effort × minutes).');
    expect(briefing(input({ efforts: efforts.map((e) => (e.load === 600 ? { ...e, load: 540 } : e)) })).guards.some((x) => x.id === 'load')).toBe(false);
  });
  it('7-day sleep under 7 h, or under 8 h under 18', () => {
    const sleep = nights(7, () => 7.5 * 3600);
    expect(ids(briefing(input({ sleep })).guards)).toEqual([]);
    expect(ids(briefing(input({ sleep, under18: true })).guards)).toEqual(['sleep']);
    expect(briefing(input({ sleep: nights(7, () => 6.5 * 3600) })).guards[0]!.detail).toBe('7-day sleep 6 h 30, under 7 h.');
  });
  it('night heart rate 3 over its middle two nights running', () => {
    const pulse = nights(70, (i) => (i >= 68 ? 54 : 50 + (i % 3) - 1));
    const g = briefing(input({ pulse })).guards;
    expect(ids(g)).toEqual(['hr2']);
    expect(g[0]!.text).toBe('Night heart rate up two nights running; travel or stress can do this. How do you feel?');
  });
  it('feeling unwell comes first', () => {
    expect(ids(briefing(input({ unwell: true, symptoms: ['cold'], sleep: nights(7, () => 6 * 3600) })).guards)).toEqual(['unwell', 'sleep']);
  });
  it('reads the same with guardsOf directly', () => {
    const b = briefing(input({ sleep: nights(7, () => 6 * 3600) }));
    expect(guardsOf(input({ sleep: nights(7, () => 6 * 3600) }), { pulse: b.pulse, sleep: b.sleep, unwell: null, pause: null }).map((g) => g.id)).toEqual(['sleep']);
  });
});

describe('the guardrail budget', () => {
  const g = (id: Guard['id'], value: number): Guard => ({ id, label: id, text: '', detail: '', value });
  it('shows one a morning and keeps it for the day', () => {
    const active = [g('norest', 8), g('sleep', 1800)];
    expect(pickGuard(active, {}, DAY)!.id).toBe('norest');
    expect(pickGuard(active, {}, DAY, { day: DAY, id: 'sleep' })!.id).toBe('sleep');
  });
  it('a repeat waits 72 hours unless it gets worse', () => {
    const log = noteShown({}, g('sleep', 1800), shift(DAY, -1));
    expect(pickGuard([g('sleep', 1800)], log, DAY)).toBeNull();
    expect(pickGuard([g('sleep', 2400)], log, DAY)!.id).toBe('sleep');
    expect(pickGuard([g('sleep', 1800)], log, shift(DAY, 2))!.id).toBe('sleep');
  });
  it('passed over twice, it steps back until it gets worse', () => {
    let log = noteShown({}, g('load', 1.2), shift(DAY, -5));
    log = notePassed(notePassed(log, g('load', 1.2), shift(DAY, -5)), g('load', 1.2), shift(DAY, -4));
    expect(steppedBack(log, 'load')).toBe(true);
    expect(pickGuard([g('load', 1.2)], log, DAY)).toBeNull();
    expect(pickGuard([g('load', 1.3)], log, DAY)!.id).toBe('load');
    expect(noteShown(log, g('load', 1.3), DAY).load!.passed).toBe(0);
  });
  it('one "Not today" a morning counts', () => {
    const log = notePassed(notePassed(noteShown({}, g('sleep', 1800), DAY), g('sleep', 1800), DAY), g('sleep', 1800), DAY);
    expect(log.sleep!.passed).toBe(1);
    expect(passedToday(log, 'sleep', DAY)).toBe(true);
    expect(passedToday(log, 'sleep', shift(DAY, 1))).toBe(false);
  });
  it('feeling unwell always shows', () => {
    const log = noteShown({}, g('unwell', 1), shift(DAY, -1));
    expect(pickGuard([g('unwell', 1), g('sleep', 1)], log, DAY)!.id).toBe('unwell');
  });
});

describe('Three for Today', () => {
  const watchHrv = (last7: number) => nights(70, (i) => (i < 63 ? 60 + 3 * ((i % 3) - 1) : last7));
  const ctx = (b: ReturnType<typeof briefing>, x: Partial<ActionContext> = {}): ActionContext => ({
    b, sport: true, youth: false, dayIndex: 0, dayType: 'training', session: { time: '17:30', min: 75 }, firstServe: '10:00', sportName: 'Tennis', bed: '22:30', weightKg: 80,
    stack: [{ id: 'I07', name: 'Creatine', dose: '5 g', time: '07:30', window: 'Breakfast', note: 'Any time of day', taken28: 26 }], ...x
  });
  it('Recover: an easy session, protein, and sleep, each with its why in your numbers', () => {
    const b = briefing(input({ hrv: watchHrv(50), checkin: feel(10, usual, { energy: 2, soreness: 4 }) }));
    expect(b.status).toBe('recover');
    const a = todaysActions(actionSlots(ctx(b)), []);
    expect(a.map((x) => [x.tag, x.title])).toEqual([
      ['Train', 'Swap today’s Tennis session for 40 min easy'],
      ['Fuel', 'Protein at four meals, about 24 to 32 g each'],
      ['Sleep', 'Lights out by 22:30']
    ]);
    expect(a[0]!.why).toMatch(/^7-day HRV 50 ms, under your usual \d+–\d+, and energy 2 against your usual 4\.$/);
    expect(a[1]!.why).toBe('About 0.3 to 0.4 g per kg a meal at your 80 kg.');
  });
  it('Steady: as planned, a portion before a session over an hour, and your own stack', () => {
    const b = briefing(input({ hrv: watchHrv(60), checkin: feel(10, usual, { energy: 3, soreness: 2 }) }));
    expect(b.status).toBe('steady');
    const slots = actionSlots(ctx(b));
    const a = todaysActions(slots, []);
    expect(a.map((x) => x.title)).toEqual(['Train as planned: Tennis session, 75 min at 17:30', 'A carbohydrate portion 1 to 4 h before the session', 'Creatine 5 g, breakfast (07:30)']);
    expect(a[1]!.why).toBe('Plan: 75 min at 17:30, longer than an hour.');
    expect(a[2]!.why).toBe('Ticked on 26 of your last 28 days.');
    // Swap moves a slot to its next action
    expect(todaysActions(slots, [1])[0]!.title).toBe('Swap today’s Tennis session for 40 min easy');
  });
  it('Primed: the key session, carbohydrate at every meal, and the quick test on a test day', () => {
    const b = briefing(input({ hrv: watchHrv(64), checkin: feel(10, usual, { energy: 5, soreness: 1 }) }));
    expect(b.status).toBe('primed');
    const a = todaysActions(actionSlots(ctx(b, { test: { title: 'Quick Jump Test', multi: true, days: 8, last: 'Mon 14 Dec' } })), []);
    expect(a.map((x) => x.title)).toEqual(['The key session: Tennis session, 75 min at 17:30', 'Carbohydrate at every meal, plus a portion before training', 'Quick Jump Test: 3 tries, the average counts']);
    expect(a[2]!.why).toBe('8 test days so far; the last on Mon 14 Dec.');
  });
  it('a guardrail leads: no rest in 7 puts rest first; short sleep puts sleep first', () => {
    const b = briefing(input({ hrv: watchHrv(60) }));
    const rest: Guard = { id: 'norest', label: 'rest', text: '', detail: 'Last rest day Wed 9 Dec.', value: 8 };
    expect(todaysActions(actionSlots(ctx(b, { guard: rest })), [])[0]).toMatchObject({ tag: 'Rest', title: 'Rest today, or 20 min easy', why: 'Last rest day Wed 9 Dec.' });
    const sleep: Guard = { id: 'sleep', label: 'sleep', text: '', detail: '7-day sleep 6 h 30, under 7 h.', value: 1800 };
    expect(todaysActions(actionSlots(ctx(b, { guard: sleep })), [])[0]).toMatchObject({ tag: 'Sleep', why: '7-day sleep 6 h 30, under 7 h.' });
  });
  it('youth mode: food only, no grams, sleep 8 to 10 hours', () => {
    const b = briefing(input({ hrv: watchHrv(50), checkin: feel(10, usual, { energy: 2, soreness: 4 }) }));
    const a = todaysActions(actionSlots(ctx(b, { youth: true })), []);
    expect(a.map((x) => x.tag)).toEqual(['Train', 'Fuel', 'Sleep']);
    expect(a[1]!.title).toBe('Protein at each meal: a palm-sized portion');
    expect(a[2]).toMatchObject({ title: 'In bed by 22:30', sub: 'Your range is 8 to 10 hours.' });
    expect(actionSlots(ctx(briefing(input({ hrv: watchHrv(60) })), { youth: true })).flat().some((x) => x.tag === 'Stack')).toBe(false);
  });
  it('a paused briefing has no actions; the bank never says because, never forecasts', () => {
    expect(actionSlots(ctx(briefing(input({ unwell: true, symptoms: ['chest'] }))))).toEqual([]);
    const all = [watchHrv(50), watchHrv(60), watchHrv(64)].flatMap((hrv) => actionSlots(ctx(briefing(input({ hrv, checkin: feel(10, usual, { energy: 5, soreness: 1 }) })), { ferritin: { v: 42, date: 'Mon 14 Dec' } })).flat());
    const text = JSON.stringify(all);
    expect(text).not.toMatch(/\bbecause\b|will improve|injury risk|supplement to start|start taking/i);
    expect(all.some((x) => x.id === 'fuel-iron' && /food action only/.test(x.why))).toBe(true);
  });
  it('caffeine: about 9 h before bed for every dose; never "take more"', () => {
    expect(caffeineCut('22:30', 100)).toBe('13:30');
    expect(caffeineCut('22:30', 200)).toBe('13:30');
    const g = caffeineGuard([{ name: 'Caffeine', dose: '200 mg', time: '17:00' }], '22:30')!;
    expect(g.text).toBe('Take it earlier, skip it, or ask your staff.');
    expect(g.detail).toBe('Caffeine at 17:00 leaves 5 h 30 before your 22:30 bedtime; the sleep studies point to about 9 h.');
    expect(caffeineGuard([{ name: 'Caffeine', dose: '100 mg', time: '12:00' }], '22:30')).toBeNull();
  });
});

describe('fuel by the day’s work', () => {
  it('steps down with the briefing, never below the light band', () => {
    const steady = briefing(input({}));
    expect(bandOf(steady, 'training', 75)).toEqual({ band: 'moderate', stepped: false });
    expect(bandOf(steady, 'training', 120)).toEqual({ band: 'high', stepped: false });
    expect(bandOf(steady, 'match', null)).toEqual({ band: 'high', stepped: false });
    expect(bandOf(steady, 'rest', null)).toEqual({ band: 'light', stepped: false });
    const unwell = briefing(input({ unwell: true }));
    expect(bandOf(unwell, 'training', 75)).toEqual({ band: 'light', stepped: true });
  });
});

describe('staff cards', () => {
  const lab = (metric: string, value: number, x: Partial<MarkerLog> = {}): MarkerLog => ({ id: ++id, metric, value, unit: '', date: '2026-12-01', source: 'lab', tier: 'R', ...x } as MarkerLog);
  it('ferritin under 35, a lab value outside its range, a very low pulse; nothing names a cause', () => {
    const rows = [lab('ferritin', 28), lab('ferritin', 60, { date: '2026-10-01' }), lab('vitamin_d_25oh', 40, { refLow: 75, refHigh: 250 }), lab('unknown_marker', 9, { refHigh: 5, unit: 'u' }), lab('hba1c', 5.2, { refLow: 4, refHigh: 5.6 })];
    const items = staffItems(rows, false, 38);
    expect(items[0]).toBe('Ferritin 28 µg/L, 1 Dec 2026');
    expect(items).toHaveLength(4);
    expect(items[2]).toBe('unknown_marker 9 u, outside the lab’s range (1 Dec 2026)');
    expect(items[1]).toMatch(/outside the lab’s range \(1 Dec 2026\)$/);
    expect(items[3]).toBe('Resting pulse 38 over 7 days');
    expect(staffItems([lab('ferritin', 42)], false, 45)).toEqual([]);
    expect(staffItems([], true, 45)).toEqual(['Resting pulse 45 over 7 days']);
    expect(JSON.stringify(items)).not.toMatch(/deficien|anaemi|anemi|diagnos/i);
  });
});
