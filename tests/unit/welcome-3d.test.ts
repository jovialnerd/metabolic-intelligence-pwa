import { describe, expect, it } from 'vitest';
import art from '../../src/screens/welcome/art.json';
import { CAPS3D, CAT_LABEL, SYS_LABEL, capGraph } from '../../src/screens/welcome/map3d';

/**
 * Welcome screen 1 in 3D (1.10.0-alpha.60): the 3D map takes its links from the app's data, and must name exactly
 * what the drawn map (boards 68–71) names for each capacity.
 */
const labelsOf = (svg: string) => {
  const out: string[] = [];
  for (const m of svg.matchAll(/<text([^>]*)>(.*?)<\/text>/g)) {
    const y = /\by="([\d.]+)"/.exec(m[1]!)?.[1];
    if (y !== '187' && y !== '268') continue;
    const t = [...m[2]!.matchAll(/<tspan[^>]*>([^<]+)<\/tspan>/g)].map((x) => x[1]).join(' ').replace(/- /g, '').replace(/&amp;/g, '&');
    if (t) out.push(t);
  }
  return out.sort();
};

describe('welcome screen 1 in 3D', () => {
  it('shows the same six capacities as the drawn map', () => {
    expect([...CAPS3D].sort()).toEqual(Object.keys(art.w1).sort());
  });
  for (const id of CAPS3D) {
    it(`${id}: the same cell systems and categories as the drawn map`, () => {
      const g = capGraph(id);
      const mine = [...g.systems.map((s) => SYS_LABEL[s]!), ...g.cats.map((k) => CAT_LABEL[k]!)].sort();
      expect(mine).toEqual(labelsOf(art.w1[id]));
    });
  }
  it('links every system and category of a capacity to it, and nothing else', () => {
    for (const id of CAPS3D) {
      const g = capGraph(id);
      const ends = new Set(g.edges.flatMap((e) => e));
      for (const s of g.systems) expect(ends.has(`s:${s}`)).toBe(true);
      for (const k of g.cats) expect(ends.has(`k:${k}`)).toBe(true);
      for (const e of ends) expect(e === 'c' || g.systems.includes(e.slice(2)) || g.cats.includes(+e.slice(2))).toBe(true);
    }
  });
});
