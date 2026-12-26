import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runEngine } from '../../src/lifestyle/engine';
import { playbookDue } from '../../src/lifestyle/has';
import { buildProfileInputs, type AdapterData } from '../../src/lifestyle/inputs';
import { pairingsFor, playbook, priorities, weekOf } from '../../src/lifestyle/playbook';
import { safetyDone } from '../../src/lifestyle/use';
import type { LifestyleAnswer, LifestylePack } from '../../src/lifestyle/types';
import { appView } from '../../src/lifestyle/view';
import { pack as dataPack } from './pack';

/** Boards 139–145 (1.10.0-alpha.61): the Playbook as the screens show it, from the engine ported in alpha.59. */
const lp = JSON.parse(readFileSync('staging-data/lifestyle-v05.json', 'utf8')) as LifestylePack;
const TODAY = '2026-12-23';
const SAFETY = ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin'];
const answers = (yes: string[] = []): LifestyleAnswer[] => SAFETY.map((key) => ({ key, value: yes.includes(key) ? 'Yes' : 'No', date: '2026-12-11' }));
const data = (over: Partial<AdapterData> = {}): AdapterData => ({
  today: TODAY, birthDate: '1961-05-04', goals: ['Healthy long life', 'Muscle and strength'], logs: [], sessions: [], answers: answers(), ...over
});
const book = (over: Partial<AdapterData> = {}) => {
  const inputs = buildProfileInputs(lp, data(over));
  return playbook(lp, appView(lp, runEngine(lp, inputs.inputs)), inputs, TODAY);
};

describe('the Playbook', () => {
  it('ranks for a 65-year-old: resistance training first, adapted; rank and grade only, no leverage number', () => {
    const b = book();
    expect(b.week).toBe('2026-12-21');
    expect(b.top).toHaveLength(6);
    expect(b.top[0]).toMatchObject({ id: 'P3', rank: 1, grade: 'A', adapted: true });
    expect(b.top.map((r) => r.rank)).toEqual([...b.top.map((r) => r.rank)].sort((x, y) => x - y));
    expect(JSON.stringify(b)).not.toMatch(/"(raw|q|six|gap|leverage)":/);
    expect(b.top[0]!.adaptText).toMatch(/balance/i);
    expect(b.all.length).toBeLessThanOrEqual(15);
  });

  it('never shows alcohol, or the oral and microbiome actions', () => {
    const text = JSON.stringify(book());
    expect(text).not.toMatch(/alcohol|\bwine\b|\bbeers?\b/i);
    expect(book().all.some((r) => /^B\d$/.test(r.id) || r.id === 'A2')).toBe(false);
  });

  it('a yes in the safety check changes the Playbook but never shows in its text', () => {
    const b = book({ answers: answers(['eatingDisorder', 'heart']) });
    // every text that differs from the all-no Playbook must not name what was answered (the general safety texts are the same for everyone)
    const plain = new Set(JSON.stringify(book()).split('"'));
    const added = JSON.stringify(b).split('"').filter((t) => !plain.has(t));
    expect(added.join(' | ')).not.toMatch(/eating disorder|cardiac|heart disease|treatment team|pregnan|kidney/i);
    expect(b.all.find((r) => r.id === 'N1')?.target).toBe('Agree a target with your clinician: your safety check calls for it.');
    expect(b.notNow.find((x) => /fasting/i.test(x.name))?.why).toBe('Left out after your safety check.');
    expect(b.all.find((r) => r.id === 'P3')?.clinician).toBe(true);
  });

  it('says what is missing as "No data yet", and a number with its window when it is there', () => {
    const b = book({ answers: [...answers(), { key: 'daylight', value: 45, date: '2026-12-20' }] });
    expect(b.all.find((r) => r.id === 'P3')!.you).toMatch(/^No data yet/);
    const c1 = b.all.find((r) => r.id === 'C1');
    if (c1) expect(c1.you).toMatch(/45 min\/day \(latest within 45 days\)/);
  });

  it('Today’s Priorities: three in the Playbook’s order; a rest day leaves the workout-type actions for another day', () => {
    const b = book();
    expect(priorities(b, { type: 'training', recover: false }).map((r) => r.id)).toEqual(b.all.filter((r) => !r.clinician).slice(0, 3).map((r) => r.id));
    const rest = priorities(b, { type: 'rest', recover: false });
    expect(rest).toHaveLength(3);
    expect(rest.some((r) => r.session)).toBe(false);
  });

  it('waits for the safety check, then asks the habits check and the check-in once a month', () => {
    expect(safetyDone([])).toBe(false);
    expect(safetyDone(answers())).toBe(true);
    expect(playbookDue([], TODAY)).toEqual({ habits: false, checkin: false });
    expect(playbookDue(answers(), TODAY)).toEqual({ habits: true, checkin: true });
    const habits = ['smoke', 'vape', 'daylight', 'screens', 'upf', 'veg', 'waist'].map((key) => ({ key, value: 0, date: '2026-12-01' }));
    expect(playbookDue([...answers(), ...habits], TODAY)).toEqual({ habits: false, checkin: true });
    expect(playbookDue([...answers(), ...habits], '2026-12-31')).toEqual({ habits: true, checkin: true });
    expect(weekOf('2026-12-27')).toBe('2026-12-21');
  });
});

describe('food and supplement pairings (phase 3)', () => {
  it('shows a rule only for items the data pack recommends or stacks, or that are in your stack (Nova, 23 December)', () => {
    const all = (dataPack.pairings ?? []).filter((x) => x.actionIds.includes('P3'));
    const shown = pairingsFor(dataPack, 'P3', new Set());
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(all.length);
    const byId = new Map(dataPack.ingredients.map((i) => [i.id, i]));
    for (const x of shown) {
      const i = byId.get(x.ingredientId)!;
      expect(['Keep', 'Keep, fix dose', 'Recommended food'].includes(i.verdict) || i.stackRole !== 'None').toBe(true);
      expect(x.todo).not.toMatch(/alcohol/i);
    }
    // whey (I05) is a core-stack item; a rule for an item that is only Optional shows once it is in your stack
    expect(shown.some((x) => x.ingredientId === 'I05')).toBe(true);
    const optional = all.find((x) => x.ingredientId && byId.get(x.ingredientId)?.verdict === 'Optional' && byId.get(x.ingredientId)?.stackRole === 'None');
    if (optional) {
      expect(shown.some((x) => x.id === optional.id)).toBe(false);
      expect(pairingsFor(dataPack, 'P3', new Set([optional.ingredientId!])).some((x) => x.id === optional.id)).toBe(true);
    }
  });
});

describe('no alcohol in what the screens show of data pack v10', () => {
  it('takes it out of safety notes, findings and marker texts; paper titles stay as published', async () => {
    const { appPack } = await import('../../src/content/app-text');
    const shown = appPack(dataPack);
    const re = /\balcohol\w*|\bwine\b|\bbeers?\b|\bspirits\b|\bstandard drinks?\b/i;
    const texts = [
      ...shown.ingredients.flatMap((i) => [i.safety, i.evidenceSummary, i.interactions, i.monitor, i.timing, i.doseBasis, i.sourcing, i.over65]),
      ...shown.rows.flatMap((r) => [r.rationale, r.finding, r.mechanism]),
      ...shown.categories.flatMap((c) => [c.definition, c.recommended, c.supplementation, c.lifestyleShort, ...c.markers.flatMap((m) => [m.tells, m.howToRead])]),
      ...shown.ledger.map((l) => l.finding)
    ];
    expect(texts.filter((t) => t && re.test(t))).toEqual([]);
    expect(shown.categories.find((c) => c.id === 15)!.markers.find((m) => m.name === 'ALT')!.tells).toBe('Leakage from injured liver cells, usually from fat, viruses or medicines.');
    expect(shown.ingredients.length).toBe(dataPack.ingredients.length);
  });
});
