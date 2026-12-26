/**
 * Parity of the Health Score port with the BioAge dashboard's own code, on the real file. The dashboard's
 * calculateScores and renderAgingPerformance are cut out of the page and run here, in the test only (the app
 * never runs the page's scripts), then compared with src/engine/capacity.ts on the file's saved inputs and
 * on 400 varied copies of them. Skipped unless given:
 *   MI_REAL_BIOAGE=/path/Personalized_BioAge_CellHomeostasis.html npx vitest run tests/real/real-health.test.ts
 * Prints counts only, no values.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openSource } from '../../src/import/source';
import { dashboard } from '../../src/import/sources/dashboard';
import { capacityEstimate, formValue, systemScores, type DashPerf, type DashSupp, type DashSystem } from '../../src/engine/capacity';
import { healthModel } from '../../src/health/model';
import type { LegacySnapshot } from '../../src/legacy/snapshot';

const B = process.env.MI_REAL_BIOAGE;

/** The text of `function name(...) {...}` in the page, by brace counting. */
function cut(html: string, start: string): string {
  const i = html.indexOf(start);
  if (i < 0) throw new Error(`not found: ${start}`);
  let depth = 0;
  for (let k = html.indexOf('{', i); k < html.length; k++) {
    if (html[k] === '{') depth++;
    else if (html[k] === '}' && --depth === 0) return html.slice(i, k + 1);
  }
  throw new Error(`unbalanced: ${start}`);
}

type Ref = { scores: (vals: Record<string, string>) => Record<string, number>; perf: (scores: Record<string, number>) => number[] };

function reference(html: string, s: LegacySnapshot): Ref {
  const src = [
    cut(html, 'function getVal('),
    cut(html, 'function calculateScores('),
    html.slice(html.indexOf('var AC_ID_MAP'), html.indexOf(';', html.indexOf('var AC_ID_MAP')) + 1),
    cut(html, 'function acMapId('),
    cut(html, 'function acFindSys('),
    cut(html, 'function renderAgingPerformance('),
    'return { calculateScores, renderAgingPerformance };'
  ].join('\n');
  let vals: Record<string, string> = {};
  const grid = { innerHTML: '' };
  const document = {
    getElementById: (id: string) => (id === 'acPerfGrid' ? grid : id.startsWith('in_') ? (id in vals ? { value: vals[id] } : null) : { textContent: '' })
  };
  const f = new Function('document', 'SYSTEMS', 'SUPP_MAP', 'PERFORMANCE_DATA', 'AGING_DATA', src) as (...a: unknown[]) => {
    calculateScores: () => { scores: Record<string, number> };
    renderAgingPerformance: (scores: Record<string, number>, inputs: object) => void;
  };
  const r = f(document, s.consts.SYSTEMS, s.consts.SUPP_MAP, s.consts.PERFORMANCE_DATA, s.consts.AGING_DATA);
  return {
    scores: (v) => {
      vals = v;
      return r.calculateScores().scores;
    },
    perf: (scores) => {
      r.renderAgingPerformance(scores, { vo2: 0 });
      // three bars per card (peak, you, typical): the middle one is "you"
      const widths = [...grid.innerHTML.matchAll(/perf-bar-fill" style="width:(\d+)%/g)].map((m) => Number(m[1]));
      return widths.filter((_, i) => i % 3 === 1);
    }
  };
}

describe.skipIf(!B)('Health Score parity with the real BioAge dashboard', () => {
  it('gives the same 20 system scores and 8 capacities, as entered, with no supplements and on 400 varied inputs', async () => {
    const html = readFileSync(B!, 'utf8');
    const p = await dashboard.parse(await openSource(new Blob([html]), basename(B!)));
    const s = p.snapshots![0]!;
    const ref = reference(html, s);
    const systems = s.consts.SYSTEMS as unknown as DashSystem[];
    const supps = s.consts.SUPP_MAP as unknown as DashSupp[];
    const perf = s.consts.PERFORMANCE_DATA as unknown as DashPerf[];
    const saved = Object.fromEntries(Object.entries(s.inputs).map(([k, v]) => [k, v.value]));
    const doseIds = new Set(supps.map((x) => x.input));

    const check = (vals: Record<string, string>, supplements: boolean) => {
      const used = supplements ? vals : Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, doseIds.has(k) ? '0' : v]));
      const want = ref.scores(used);
      const got = systemScores((id) => formValue(vals[id]), systems, supps, supplements);
      expect(got).toEqual(want);
      expect(perf.map((x) => capacityEstimate(x, got).you)).toEqual(ref.perf(want));
      return got;
    };

    check(saved, true);
    check(saved, false);
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const ids = Object.keys(saved);
    for (let n = 0; n < 400; n++) {
      const v: Record<string, string> = {};
      for (const id of ids) {
        const x = formValue(saved[id]);
        const r = rnd();
        v[id] = r < 0.08 ? '' : r < 0.16 ? '0' : String(+(x * (0.3 + rnd() * 1.6)).toFixed(2));
      }
      check(v, n % 2 === 0);
    }

    const m = healthModel(s)!;
    expect(m.capacities).toHaveLength(perf.length);
    console.log(`health parity: ${systems.length} systems, ${supps.length} supplement rules, ${perf.length} capacities, 402 input sets`);
  });
});
