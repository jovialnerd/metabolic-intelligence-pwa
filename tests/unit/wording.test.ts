import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wordingHits } from '../../src/content/wording';
import { runEngine } from '../../src/lifestyle/engine';
import { buildProfileInputs, type AdapterData } from '../../src/lifestyle/inputs';
import { playbook, GRADES_NOTICE } from '../../src/lifestyle/playbook';
import type { LifestyleAnswer, LifestylePack } from '../../src/lifestyle/types';
import { appView, targetText } from '../../src/lifestyle/view';
import { categoryThree, dailyPicks, recoveryEvidence, timedRules } from '../../src/lifestyle/daily';

/** The wording rules (strategy document, "Wording"; 1.10.0-alpha.63): one list for the converter and the screens. */
const lp = JSON.parse(readFileSync('staging-data/lifestyle-v05.json', 'utf8')) as LifestylePack;
const SAFETY = ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin'];
const answers = (yes: string[] = []): LifestyleAnswer[] => SAFETY.map((key) => ({ key, value: yes.includes(key) ? 'Yes' : 'No', date: '2026-12-11' }));
const book = (birthDate: string, yes: string[] = []) => {
  const d: AdapterData = { today: '2026-12-23', birthDate, goals: ['Healthy long life', 'Muscle and strength'], logs: [], sessions: [], answers: answers(yes) };
  const inputs = buildProfileInputs(lp, d);
  return playbook(lp, appView(lp, runEngine(lp, inputs.inputs)), inputs, '2026-12-23');
};

describe('the rules', () => {
  it('catch what they are for, and leave the rest', () => {
    expect(wordingHits('This will improve your sleep.').map((h) => h.rule)).toEqual(['promise']);
    expect(wordingHits('Your score: 72/100.').map((h) => h.rule)).toEqual(['score']);
    expect(wordingHits('You are diabetic.').map((h) => h.rule)).toEqual(['diagnosis']);
    expect(wordingHits('If you are diabetic, ask first.')).toEqual([]);
    expect(wordingHits('US: 38 g male, 25 g female.', true).map((h) => h.rule)).toEqual(['sex']);
    // a study population is not advice by sex
    expect(wordingHits('A trial in older women found a small gain.')).toEqual([]);
    expect(wordingHits('Cold shock causes gasping.')[0]).toMatchObject({ rule: 'caused', warn: true });
  });
});

describe('workbook v03 against the rules', () => {
  it('11 targets set an amount by sex: the converter stops on them (for workbook v04 to drop); nothing else stops it', () => {
    const errors: string[] = [];
    for (const a of lp.actions) {
      a.targets.forEach((t, i) => { if (wordingHits(t, true).some((h) => !h.warn)) errors.push(`${a.id}.${i + 1}`); });
      for (const f of ['name', 'benefits', 'mixed', 'safety', 'track', 'limits'] as const) if (wordingHits(a[f]).some((h) => !h.warn)) errors.push(`${a.id}.${f}`);
    }
    for (const g of lp.gates) if (wordingHits(g.why).some((h) => !h.warn)) errors.push(`gate ${g.action}`);
    expect(errors).toEqual(['N2.2', 'N3.1', 'N3.2', 'N3.3', 'N5.2', 'N7.1', 'N7.2', 'N7.3', 'N8.1', 'N8.2', 'N8.3']);
  });
  it('the screens show those targets without the parts set by sex', () => {
    const n3 = lp.actions.find((a) => a.id === 'N3')!;
    expect(targetText(n3.targets[0])).toMatch(/^EFSA: 25 g\/day\. In the trials: At least 25 g a day/);
    expect(targetText(n3.targets[2])).toBe('At least 25 g/day (EFSA/WHO).');
    expect(targetText(lp.actions.find((a) => a.id === 'N7')!.targets[0])).toMatch(/^About 45 kcal\/kg FFM\/day adequate\. Guide, not diagnosis\./);
  });
});

describe('what the screens show follows every rule', () => {
  for (const [who, b] of [['65, all No', book('1961-05-04')], ['40, all No', book('1986-05-04')], ['65, heart Yes', book('1961-05-04', ['heart'])]] as const) {
    it(who, () => {
      const clock = { bed: '23:00', wake: '07:00', session: { time: '17:30', min: 60 } };
      const texts: [string, boolean][] = [];
      for (const r of b.ranked) texts.push([r.target, true], [r.you, false], [r.care, false], [r.track, false], [r.adaptText ?? '', false], [r.clinicianText ?? '', false]);
      for (const p of dailyPicks(b, { type: 'training', recover: false }, clock)) texts.push([p.title, true], [p.sub, true], [p.why, false], [p.from, false]);
      for (const t of timedRules(lp, b, { ...clock, wakeNights: 0, type: 'training', lunch: '12:30', sport: null })) texts.push([`${t.title}. ${t.sub}`, true], [t.clinician ?? '', false]);
      for (const c of lp.categories) for (const x of categoryThree(lp, b, c.id) ?? []) texts.push([`${x.effect} ${x.note ?? ''}`, false]);
      for (const id of ['T1', 'T2', 'T3']) { const e = recoveryEvidence(lp, b, id)!; texts.push([e.dose ?? '', true], [e.care ?? '', false], [e.gate?.text ?? '', false]); }
      texts.push([GRADES_NOTICE, false]);
      const bad = texts.flatMap(([t, advice]) => wordingHits(t, advice).filter((h) => !h.warn).map((h) => `${h.rule}: ${h.near}`));
      expect(bad).toEqual([]);
    });
  }
});
