import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GlycationPack } from '../../src/glycation/types';
import { APP_WORDING, lookHere, mapText, shortText, shownMethods, stageGroups, stageWhat, stageWord, STAGES, stepParts, staleWording, supplementLine, tally, worst } from '../../src/glycation/view';

/** The Glycation Map's view of the pack (Phase 14, 1.10.0-alpha.73). Nova, 24–25 December. */
const pack = JSON.parse(readFileSync('staging-data/glycation-v05.json', 'utf8')) as GlycationPack;
const p = pack.pathway;
const allShown = () => [
  mapText(p.intro),
  // the short answer as the map shows it (not 'Category or pathway?', which is the workbook's note to itself)
  ...p.short.filter((x) => x.label !== 'Category or pathway?').map((x) => mapText(x.text)),
  ...p.stages.flatMap((s) => [stageWhat(s.what), mapText(s.howFast), mapText(s.notShown), supplementLine(s.items)]),
  ...[...p.proved, ...p.mixed].map((s) => mapText(s.step)),
  ...shownMethods(pack).flatMap((m) => [mapText(m.method), mapText(m.where)])
].join('\n');

describe('the map in the app’s words', () => {
  it('every wording rule still matches the workbook’s text', () => {
    expect(staleWording(pack)).toEqual([]);
    expect(APP_WORDING.length).toBe(8);
  });

  it('shows no drug, no workbook sheet, no figure for one sex, no gums and no alcohol', () => {
    const t = allShown();
    expect(t).not.toMatch(/\bdrugs?\b|RAGE blocker/i);
    expect(t).not.toMatch(/Lifestyle Priorities|Profile Input|by your rule|\b28[ab]\b|\[AM\d+\]/);
    expect(t).not.toMatch(/breast cancer|\bgums?\b/i);
    expect(t).not.toMatch(/\balcohol|\bwine\b|\bbeer/i);
  });

  it('keeps the workbook’s own sentences around what it changes', () => {
    expect(shortText(pack, 'Supplements and superfoods')).toBe('None reaches 5 independent sources; the most is 3. Many claims rest on test tubes or on trials paid by the seller.');
    expect(shortText(pack, 'What nobody has shown')).toBe('That lowering AGEs, by itself, prevents disease or improves an organ in people.');
    expect(mapText(p.intro)).toMatch(/This is a map, not a score: it never changes your Playbook\.$/);
    expect(shortText(pack, 'What to do')).toContain('Then follow your top actions in your Playbook.');
    expect(stageWhat(p.stages[0]!.what)).toBe('Body fat, eating pattern, sleep and stress. They may act before the first stage, through blood sugar, inflammation and habits.');
    expect(mapText(p.stages[5]!.notShown)).toBe('Cause is not proven. Failing organs, above all the kidneys, also raise AGEs.');
    expect(mapText(p.stages[1]!.notShown)).toMatch(/Read blood sugar and AGE exposure apart\.$/);
    expect(stageWhat(p.stages[2]!.what)).toBe('Kitchen: heat, time, dryness, sugar. Factory and storage. Smoke and air. The gut, which lets only part of it in.');
  });

  it('leaves out the gum step and the steps that are about alcohol', () => {
    const ids = shownMethods(pack).map((m) => m.id);
    expect(ids).not.toContain('AM043');
    const gone = pack.methods.filter((m) => !ids.includes(m.id)).map((m) => m.method);
    expect(gone.sort()).toEqual(['Grapes and alcohol-free muscadine wine', 'Little or no alcohol', 'Milk or beer marinade', 'Treat gum disease; brush and clean between teeth']);
    expect(ids.length).toBe(166);
  });
});

describe('stages and words', () => {
  it('the worst word, as the workbook’s CHOOSE(MAX())', () => {
    expect(worst([0, 1, null])).toBe('Watch');
    expect(worst([2, 0])).toBe('Act');
    expect(worst([3])).toBe('Clinician first');
    expect(worst([null, undefined])).toBe('No data');
  });

  it('each stage reads its own inputs; build-up waits for the skin reading', () => {
    const scores = { whtr: 0, sleep: 1, a1c: 0, fpg: 2, smoke: 0, upf: 0, egfr: 0, crp: 0, sbp: 1, saf: 0 };
    expect(STAGES.map((st) => stageWord(st, scores))).toEqual(['Watch', 'Act', 'Good', 'Good', 'No data', 'Watch']);
  });

  it('Look here first names the stages at the worst word', () => {
    const w = (xs: string[]) => STAGES.map((st, i) => ({ st, word: xs[i] as never }));
    expect(lookHere(w(['Watch', 'Act', 'Good', 'Good', 'No data', 'Act']))).toBe('Act: stage 1 (supply); stage 5 (signal and organs).');
    expect(lookHere(w(['Watch', 'Good', 'Good', 'Good', 'No data', 'Good']))).toBe('Watch: drivers (weight, sleep, stress).');
    expect(lookHere(w(['Good', 'Good', 'Clinician first', 'Good', 'No data', 'Act']))).toBe('See a clinician first about: stage 2 (food and smoke).');
    expect(lookHere(w(['Good', 'Good', 'Good', 'Good', 'No data', 'Good']))).toBe('No weak number among those entered.');
    expect(lookHere(w(['No data', 'No data', 'No data', 'No data', 'No data', 'No data']))).toBe('Add your numbers to see where to look first.');
  });

  it('a Playbook line as name, grade and note', () => {
    expect(stepParts('Moderate aerobic training (zone 2) [A+ L]')).toEqual({ name: 'Moderate aerobic training (zone 2)', grade: 'A', note: '' });
    expect(stepParts('Resistance training [A+ M] (adapted)')).toEqual({ name: 'Resistance training', grade: 'A', note: 'adapted for you' });
    expect(stepParts('Gentle, moist cooking [B, narrowly: AGEs in blood]')).toEqual({ name: 'Gentle, moist cooking', grade: 'B', note: 'only AGEs in blood' });
    expect(stepParts('Look after your kidneys [B, link only; not shown to lower AGEs]')).toEqual({ name: 'Look after your kidneys', grade: 'B', note: 'link only; not shown to lower AGEs' });
  });

  it('what was checked at each stage, and what held up', () => {
    expect(STAGES.map((st) => tally(pack, st))).toEqual([
      { checked: 16, held: '3 mixed' },
      { checked: 30, held: '3 mixed' },
      { checked: 64, held: '3 supported, 1 promising, 2 mixed' },
      { checked: 43, held: '1 supported' },
      { checked: 5, held: 'none supported' },
      { checked: 7, held: '1 mixed' }
    ]);
    const s2 = stageGroups(pack, STAGES[2]);
    expect(s2.groups.map((g) => [g.title, g.held.map((m) => m.id)])).toEqual([
      ['Habits and exposure', ['AM035']],
      ['Cooking', ['AM075', 'AM074', 'AM091', 'AM088']],
      ['Food choice', ['AM055']]
    ]);
    expect(s2.supplements.length).toBe(2);
    expect(supplementLine(p.stages[2]!.items)).toBe('Nothing here is proven, and none of it is a reason to buy a product.');
    expect(supplementLine(p.stages[0]!.items)).toBe('Nothing found for this stage.');
  });
});
