import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runEngine } from '../../src/lifestyle/engine';
import { buildProfileInputs, type AdapterData } from '../../src/lifestyle/inputs';
import { fitsDay, playbook, priorities, type Playbook } from '../../src/lifestyle/playbook';
import type { LifestyleAnswer, LifestylePack } from '../../src/lifestyle/types';
import { appView } from '../../src/lifestyle/view';
import { categoryThree, dailyPicks, ordinal, recoveryEvidence, RECOVERY_ACTIONS, shortTarget, sleepHours, timedRules } from '../../src/lifestyle/daily';
import { clockOf, effectiveAnchors, measuredTimes } from '../../src/today/anchors';
import { actionSlots, todaysActions, type ActionContext } from '../../src/today/actions';
import { briefing } from '../../src/today/status';
import { shift } from '../../src/today/baseline';
import { caffeineCut, caffeineFlag } from '../../src/today/caffeine';

/** Lifestyle phase 4, the daily layer (boards 151–155; 1.10.0-alpha.62). Synthetic people only. */
const lp = JSON.parse(readFileSync('staging-data/lifestyle-v05.json', 'utf8')) as LifestylePack;
const TODAY = '2026-12-23';
const SAFETY = ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin'];
const answers = (yes: string[] = []): LifestyleAnswer[] => SAFETY.map((key) => ({ key, value: yes.includes(key) ? 'Yes' : 'No', date: '2026-12-11' }));
const data = (over: Partial<AdapterData> = {}): AdapterData => ({
  today: TODAY, birthDate: '1961-05-04', goals: ['Healthy long life', 'Muscle and strength'], logs: [], sessions: [], answers: answers(), ...over
});
const book = (over: Partial<AdapterData> = {}): Playbook => {
  const inputs = buildProfileInputs(lp, data(over));
  return playbook(lp, appView(lp, runEngine(lp, inputs.inputs)), inputs, TODAY);
};
const CLOCK = { bed: '23:00', wake: '07:00', session: { time: '17:30', min: 60 } };

describe('your measured bedtime (Nova: measured, else Plan)', () => {
  const nightsOf = (n: number, f: (i: number) => number) => new Map(Array.from({ length: n }, (_, i) => [shift(TODAY, -i), f(i)] as [string, number]));
  it('the median of the last 14 nights, with at least 7, rounded to 5 minutes', () => {
    // bedtime before midnight is negative: −62 is 22:58
    const bed = nightsOf(13, (i) => [-62, -55, -70, -60, -58, -65, -61, -59, -63, -57, -60, -66, -54][i]!);
    const wake = nightsOf(13, (i) => 420 + (i % 3) - 1);
    const m = measuredTimes(bed, wake, TODAY);
    expect(m).toEqual({ bed: '23:00', wake: '07:00', bedNights: 13, wakeNights: 13 });
    expect(clockOf(30)).toBe('00:30');
    expect(clockOf(-2)).toBe('00:00');
  });
  it('fewer than 7 nights, or older than 14: Plan’s times', () => {
    const six = nightsOf(6, () => -60);
    const m = measuredTimes(six, six, TODAY);
    expect(m.bed).toBeNull();
    expect(effectiveAnchors({ wake: '06:30', bed: '22:30' }, m)).toMatchObject({ bed: '22:30', wake: '06:30', plan: { bed: '22:30' } });
    const old = new Map(Array.from({ length: 10 }, (_, i) => [shift(TODAY, -(15 + i)), -60] as [string, number]));
    expect(measuredTimes(old, old, TODAY).bed).toBeNull();
    // the bedtime alone measured: Plan's wake time stays
    expect(effectiveAnchors({ wake: '06:30', bed: '22:30' }, measuredTimes(nightsOf(8, () => 30), new Map(), TODAY))).toMatchObject({ bed: '00:30', wake: '06:30' });
  });
});

describe('caffeine: one rule, 9 h before bed (Nova, 23 December)', () => {
  it('every dose', () => {
    expect(caffeineCut('23:00', 100)).toBe('14:00');
    expect(caffeineCut('23:00', 300)).toBe('14:00');
    expect(caffeineFlag('Caffeine', '300 mg', '14:00', '23:00')).toBeNull();
    expect(caffeineFlag('Caffeine', '300 mg', '14:30', '23:00')!.detail).toBe('Caffeine at 14:30 leaves 8 h 30 before your 23:00 bedtime; the sleep studies point to about 9 h.');
  });
});

describe('the day fit (boards 151 and 155)', () => {
  const b = book();
  const row = (id: string) => b.ranked.find((r) => r.id === id)!;
  it('rest day: workouts wait; Recover morning: no workout and nothing around a session; match day: the match comes first', () => {
    expect(fitsDay(row('P3'), { type: 'training', recover: false })).toBe(true);
    expect(fitsDay(row('P3'), { type: 'rest', recover: false })).toBe(false);
    expect(fitsDay(row('P3'), { type: 'match', recover: false })).toBe(false);
    expect(fitsDay(row('P3'), { type: 'training', recover: true })).toBe(false);
    expect(fitsDay(row('P8'), { type: 'rest', recover: true })).toBe(true);
    expect(fitsDay(row('M5'), { type: 'rest', recover: false })).toBe(false);
    expect(fitsDay(row('M5'), { type: 'match', recover: false })).toBe(true);
    expect(fitsDay(row('M5'), { type: 'training', recover: true })).toBe(false);
    expect(row('P9').fit).toBe('workout');
    expect(row('M6').fit).toBe('workout');
  });
  it('Today’s Priorities by the day; never an action that asks for a clinician first', () => {
    expect(priorities(b, { type: 'training', recover: false }).map((r) => r.id)).toEqual(['P3', 'P1', 'P8']);
    expect(priorities(b, { type: 'rest', recover: false }).map((r) => r.id)).toEqual(['P8', 'N1', 'A1']);
    expect(priorities(b, { type: 'training', recover: true }).map((r) => r.id)).toEqual(['P8', 'N1', 'A1']);
    const heart = book({ answers: answers(['heart']) });
    expect(priorities(heart, { type: 'training', recover: false }).some((r) => r.clinician)).toBe(false);
  });
});

describe('Three for Today from the Playbook (board 151)', () => {
  const b = book();
  it('each slot’s Playbook actions in rank order, in the day’s words, with grade and rank', () => {
    const picks = dailyPicks(b, { type: 'training', recover: false }, CLOCK);
    const first = (slot: string) => picks.find((p) => p.slot === slot)!;
    expect(first('move')).toMatchObject({ id: 'pb-P3', workout: true, from: 'Grade A · 1st in your Playbook', named: 'Resistance training · grade A · 1st in your Playbook', why: 'No data yet: strength days per week.' });
    // the title is the action's name, so the line under it does not repeat it
    expect(first('food')).toMatchObject({ id: 'pb-N1', title: 'Mediterranean-style, plant-rich eating pattern', from: 'Grade A · 5th in your Playbook' });
    expect(first('sleep')).toMatchObject({ id: 'pb-S1', title: 'Lights out by 23:00', sub: '7 to 8 hours for your age.', from: 'Enough sleep · grade B · 8th in your Playbook' });
    expect(picks.find((p) => p.id === 'pb-C2')!.title).toBe('Lights dim from 20:00, out by 23:00');
    expect(picks.find((p) => p.id === 'pb-A6')!.title).toBe('Last caffeine by 14:00');
    expect(picks.find((p) => p.id === 'pb-M3')!.title).toBe('Finish eating by 21:00');
    expect(JSON.stringify(picks)).not.toMatch(/alcohol|leverage|"q":/i);
  });
  it('a rest day keeps workouts out', () => {
    expect(dailyPicks(b, { type: 'rest', recover: false }, CLOCK).some((p) => p.workout)).toBe(false);
  });

  const DAY = '2026-12-17';
  let n = 0;
  const feel = (k: number, today: Record<string, number>) => [
    ...Array.from({ length: k }, (_, i) => Object.entries({ energy: 4, soreness: 2 }).map(([metric, value]) => ({ metric, value, date: shift(DAY, -(i + 1)), source: 'self', id: ++n }))).flat(),
    ...Object.entries(today).map(([metric, value]) => ({ metric, value, date: DAY, source: 'self', id: ++n }))
  ];
  const hrv = (v: number) => Array.from({ length: 70 }, (_, i) => ({ date: shift(DAY, i - 69), value: i >= 63 ? v : 60 + (i % 5) - 2, source: 'polar', id: ++n }));
  const steady = briefing({ day: DAY, hrv: hrv(60), pulse: [], sleep: [], checkin: feel(10, { energy: 3, soreness: 2 }), efforts: [] });
  const recover = briefing({ day: DAY, hrv: hrv(50), pulse: [], sleep: [], checkin: feel(10, { energy: 2, soreness: 4 }), efforts: [] });
  const ctx = (bf: ReturnType<typeof briefing>, x: Partial<ActionContext> = {}): ActionContext => ({
    b: bf, sport: false, youth: false, dayIndex: 0, dayType: 'training', session: CLOCK.session, firstServe: '10:00', sportName: null, bed: '23:00', weightKg: 80,
    stack: [{ id: 'I07', name: 'Creatine', dose: '5 g', time: '07:30', window: 'Breakfast', note: 'Any time of day', taken28: 26 }], ...x
  });
  const play = (type: 'training' | 'rest' | 'match', rec = false) => dailyPicks(b, { type, recover: rec }, CLOCK);

  it('the three slots stay; the session names the workout it serves; food and sleep lead with the Playbook', () => {
    expect(steady.status).toBe('steady');
    const slots = actionSlots(ctx(steady, { play: play('training') }));
    const a = todaysActions(slots, []);
    expect(a.map((x) => [x.tag, x.id])).toEqual([['Move', 'train-planned'], ['Food', 'pb-N1'], ['Sleep', 'pb-S1']]);
    expect(a[0]).toMatchObject({ title: 'Your planned 60-min session at 17:30', from: 'Resistance training · grade A · 1st in your Playbook', fromId: 'P3' });
    // Swap: the bank's easy option, then the other movement actions that fit today (not resistance training again)
    expect(slots[0]!.map((x) => x.id).slice(0, 4)).toEqual(['train-planned', 'train-easy', 'pb-P1', 'pb-P8']);
    // the bank's bedtime line goes when the Playbook covers it; your stack stays as a swap
    expect(slots[2]!.map((x) => x.id)).toContain('stack-I07');
    expect(slots[2]!.map((x) => x.id)).not.toContain('sleep');
  });
  it('guardrails still win: a Recover morning keeps the easy session first and no workout as a swap', () => {
    expect(recover.status).toBe('recover');
    const slots = actionSlots(ctx(recover, { play: play('training', true) }));
    expect(slots[0]![0]!.id).toBe('train-easy');
    expect(slots[0]![0]!.from).toBeUndefined();
    expect(slots[0]!.some((x) => ['pb-P1', 'pb-P2', 'pb-P3'].includes(x.id))).toBe(false);
  });
  it('the sleep guardrail puts its own action first', () => {
    const guard = { id: 'sleep' as const, label: 'sleep', text: 'Sleep first.', detail: '7-day sleep 6 h 30, under 7 h.', value: 0 };
    const slots = actionSlots(ctx(steady, { play: play('training'), guard }));
    expect(slots[0]![0]!.id).toBe('sleep');
    expect(slots[0]![1]!.id).toBe('pb-S1');
  });
  it('match day: the match first, then the pre-match meal, then the Playbook', () => {
    const slots = actionSlots(ctx(steady, { dayType: 'match', play: play('match') }));
    expect(slots[0]![0]!.id).toBe('train-match');
    expect(slots[1]![0]!.id).toBe('fuel-match');
    expect(slots[1]![1]!.id).toBe('pb-N1');
  });
  it('under 18, and without a Playbook: the bank alone', () => {
    const bank = todaysActions(actionSlots(ctx(steady)), []).map((x) => x.id);
    expect(todaysActions(actionSlots(ctx(steady, { youth: true, play: play('training') })), []).map((x) => x.id)).toEqual(todaysActions(actionSlots(ctx(steady, { youth: true })), []).map((x) => x.id));
    expect(bank).toEqual(['train-planned', 'fuel-protein', 'stack-I07']);
  });
});

describe('Plan › Day: timed rules from your bedtime (board 152)', () => {
  it('the board’s day: wake 07:00, bed 23:00, a 60-min session at 17:30, lunch at 12:30', () => {
    const rows = timedRules(lp, book(), { bed: '23:00', wake: '07:00', wakeNights: 13, type: 'training', session: CLOCK.session, lunch: '12:30', sport: null });
    expect(rows.map((r) => `${r.time} ${r.title} ${r.grade ?? '–'}`)).toEqual([
      '07:00 Wake –',
      '07:00 Daylight early, before 10:00 B',
      '12:30 Lunch, the day’s largest meal, then a short walk B',
      '14:00 Last caffeine B',
      '15:30 Carbohydrate 1 to 4 h before B',
      '17:30 Session, 60 min –',
      '18:30 A meal with carbohydrate and 20 to 40 g protein B',
      '20:00 Lights dim B',
      '21:00 Finish eating C',
      '23:00 Lights out B'
    ]);
    expect(rows[0]!.sub).toBe('Your median wake time, 13 nights');
    expect(rows.at(-1)!.sub).toBe('7 to 8 hours for your age');
  });
  it('a rest day has no session rows; a bedtime after midnight sorts last; a match day shows the first serve', () => {
    const rest = timedRules(lp, book(), { bed: '00:30', wake: '08:00', wakeNights: 0, type: 'rest', lunch: '12:30', sport: null });
    expect(rest.map((r) => r.key)).toEqual(['wake', 'light', 'lunch', 'caffeine', 'dim', 'eat', 'bed']);
    expect(rest.map((r) => r.time)).toEqual(['08:00', '08:00', '12:30', '15:30', '21:30', '22:30', '00:30']);
    expect(rest[0]!.sub).toBe('Plan’s wake time');
    const match = timedRules(lp, book(), { bed: '23:00', wake: '07:00', wakeNights: 0, type: 'match', firstServe: '10:00', lunch: null, sport: null });
    expect(match.map((r) => r.key)).toEqual(['wake', 'light', 'match', 'caffeine', 'dim', 'eat', 'bed']);
  });
  it('an adult’s sleep target, and text helpers', () => {
    const adult = book({ birthDate: '1986-05-04' });
    expect(timedRules(lp, adult, { bed: '23:00', wake: '07:00', wakeNights: 0, type: 'rest', lunch: null, sport: null }).at(-1)!.sub).toBe('7 to 9 hours for your age');
    expect(sleepHours('7–8 h/night.')).toBe('7 to 8 hours for your age');
    expect(shortTarget('At least 25 g/day (EFSA/WHO); US adequate intake 38 g. More text.')).toBe('At least 25 g/day (EFSA/WHO)');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd']);
  });
});

describe('Map › a category: its three lifestyle actions (board 154)', () => {
  it('Neuromuscular Function: balance first, adapted at 65, with the category’s own grade and effect size', () => {
    expect(categoryThree(lp, book(), 22)).toEqual([
      { actionId: 'P8', name: 'Balance, mobility, yoga or tai chi', grade: 'A', effect: 'large effect', rank: 3, note: 'adapted: Add balance and functional strength on 3 or more days a week to prevent falls.' },
      { actionId: 'P4', name: 'Aerobic plus resistance training', grade: 'B', effect: 'medium effect', rank: null, note: null },
      { actionId: 'P5', name: 'Jump and power training', grade: 'B', effect: 'medium effect', rank: 23, note: null }
    ]);
  });
  it('the hidden actions stay out; a category the workbook finds no lifestyle benefit for says so', () => {
    for (const c of lp.categories) {
      const three = categoryThree(lp, book(), c.id);
      expect((three ?? []).some((a) => /^B\d$/.test(a.actionId) || a.actionId === 'A2')).toBe(false);
    }
  });
});

describe('Train › Recovery: grades and gates (board 153)', () => {
  it('sauna, cold water and altitude with grade, sources, the trials’ dose and your gate', () => {
    const b = book();
    expect(RECOVERY_ACTIONS).toMatchObject({ sauna: ['T1'], cold: ['T2'], contrast: ['T1', 'T2'], altitude: ['T3'] });
    expect(recoveryEvidence(lp, b, 'T1')).toMatchObject({ grade: 'C', sources: 18, verdict: 'Supportive', gate: null, care: 'Blood pressure drops after heat: stand up slowly.' });
    expect(recoveryEvidence(lp, b, 'T1')!.dose).toMatch(/^Hot bath at about 40 °C/);
    expect(recoveryEvidence(lp, b, 'T2')!.gate).toEqual({ kind: 'clinician', text: 'No study in people over 65 was found, and cold shock strains the heart.' });
    expect(recoveryEvidence(lp, b, 'T3')).toMatchObject({ grade: 'B', sources: 17, gate: null });
    expect(JSON.stringify(['T1', 'T2', 'T3'].map((id) => recoveryEvidence(lp, b, id)))).not.toMatch(/alcohol/i);
  });
  it('a gate set off by a safety answer never names it', () => {
    const h = book({ answers: answers(['heart']) });
    expect(['T1', 'T2', 'T3'].map((id) => recoveryEvidence(lp, h, id)!.gate)).toEqual([
      { kind: 'clinician', text: 'Your safety check calls for it.' },
      { kind: 'block', text: 'Left out after your safety check.' },
      { kind: 'clinician', text: 'Your safety check calls for it.' }
    ]);
    const timed = JSON.stringify(timedRules(lp, h, { bed: '23:00', wake: '07:00', wakeNights: 0, type: 'training', session: CLOCK.session, lunch: '12:30', sport: null }));
    expect(timed).not.toMatch(/heart|cardiac|chest pain/i);
  });
});
