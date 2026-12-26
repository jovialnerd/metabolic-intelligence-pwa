import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runEngine } from '../../src/lifestyle/engine';
import type { LifestylePack, ProfileInputs } from '../../src/lifestyle/types';
import { appText, appView, hiddenActions } from '../../src/lifestyle/view';

/** Decision 9 (Nova, 23 December 2026): oral and microbiome actions are dropped after ranking. */
const pack = JSON.parse(readFileSync('staging-data/lifestyle-v05.json', 'utf8')) as LifestylePack;
const golden = (x: string) => JSON.parse(readFileSync(`tests/fixtures/lifestyle/golden-${x}.json`, 'utf8')) as { inputs: ProfileInputs };

describe('lifestyle app view', () => {
  it('hides exactly A2 (alcohol) and B1–B4', () => {
    expect([...hiddenActions(pack)].sort()).toEqual(['A2', 'B1', 'B2', 'B3', 'B4']);
  });

  // Nova, 23 December 2026: alcohol appears nowhere in the app.
  const ALCOHOL = /alcohol|\bwine\b|\bbeers?\b|standard drink/i;
  it('takes alcohol out of every workbook text a screen can show, and leaves other texts as they are', () => {
    const texts: string[] = [];
    for (const a of pack.actions) {
      if (hiddenActions(pack).has(a.id)) continue;
      for (const t of [a.name, a.safety, a.benefits, a.mixed, a.limits, a.track, a.targetSource, ...a.targets, ...a.targetRules.map((r) => r.text)]) if (t) texts.push(t);
    }
    texts.push(...pack.gates.map((g) => g.why));
    let changed = 0;
    for (const t of texts.filter(Boolean)) {
      const out = appText(t);
      expect(out).not.toMatch(ALCOHOL);
      if (out !== t) changed++;
      else expect(ALCOHOL.test(t)).toBe(false);
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('removes a clause when the sentence still stands, else the sentence', () => {
    expect(appText('Hot tub water ≤40 °C (104 °F), no alcohol; not for children under 5; ask a clinician if pregnant.')).toBe('Hot tub water ≤40 °C (104 °F), not for children under 5; ask a clinician if pregnant.');
    expect(appText('Avoid heat stress. No alcohol with sauna.')).toBe('Avoid heat stress.');
    expect(appText('Dehydration and alcohol can trigger an attack; drink more fluid, less alcohol.')).toBe('');
    expect(appText('Drink to thirst.')).toBe('Drink to thirst.');
  });

  for (const x of ['A', 'B', 'C', 'D', 'E']) {
    it(`example ${x}: drops B actions and keeps the others in the workbook's order`, () => {
      const r = runEngine(pack, golden(x).inputs);
      const v = appView(pack, r);
      expect(v.top).toEqual(r.top.filter((id) => !id.startsWith('B') && id !== 'A2'));
      expect(v.actions.some((a) => a.id.startsWith('B') || a.id === 'A2')).toBe(false);
      for (const a of v.actions) expect(`${a.target} ${a.care} ${a.helps}`).not.toMatch(ALCOHOL);
      const bNames = pack.actions.filter((a) => a.id.startsWith('B') || a.id === 'A2').map((a) => a.name);
      const lines = [...Object.values(v.aims).flat(), ...Object.values(v.categoryTop).flat(), ...v.clinician, ...v.blocked];
      for (const n of bNames) expect(lines.some((l) => l.startsWith(n))).toBe(false);
      // Nothing else was removed.
      const all = (q: typeof r) => [...Object.values(q.aims).flat(), ...Object.values(q.categoryTop).flat(), ...q.clinician, ...q.blocked].length;
      const bLines = [...Object.values(r.aims).flat(), ...Object.values(r.categoryTop).flat(), ...r.clinician, ...r.blocked].filter((l) => bNames.some((n) => l === n || l.startsWith(`${n} `))).length;
      expect(all(v)).toBe(all(r) - bLines);
    });
  }

  it('leaves the engine result itself untouched', () => {
    const r = runEngine(pack, golden('C').inputs);
    const before = JSON.stringify(r);
    appView(pack, r);
    expect(JSON.stringify(r)).toBe(before);
  });
});
