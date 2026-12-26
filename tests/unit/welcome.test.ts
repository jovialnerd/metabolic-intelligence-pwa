import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import art from '../../src/screens/welcome/art.json';
import N from '../../src/screens/welcome/numbers.json';

/**
 * The welcome's numbers are the data pack's (Phase 18, boards 183–185; 1.10.0-alpha.77). scripts/welcome-art.py writes
 * welcome/numbers.json and the pictures from the pack that public/data/pack.json points to; after a new pack this fails
 * until it is run again.
 */
const ptr = JSON.parse(readFileSync('public/data/pack.json', 'utf8')) as { pack: string; file: string };
const C = (JSON.parse(readFileSync(`public/data/${ptr.file}`, 'utf8')) as { counts: Record<string, unknown> & { types: Record<string, number> } }).counts;
const n = (x: number) => x.toLocaleString('en-US');

describe('the welcome', () => {
  it('says what the pack holds', () => {
    expect(N).toEqual({
      pack: ptr.pack, screened: C.ledgerScreened, qualifying: C.ledgerQualifying, graded: C.ingredients,
      foods: C.types.Food, powders: C.types['Food powder'], supplements: C.types.Supplement, practices: C.types.Practice,
      categories: C.categories, markers: C.markers
    });
    expect(N.foods + N.powders + N.supplements + N.practices).toBe(N.graded);
  });

  it('draws the same numbers', () => {
    for (const svg of Object.values(art.w1)) expect(svg).toContain(`${n(N.qualifying)} QUALIFYING STUDIES`);
    expect(art.studies).toContain(`${n(N.qualifying)} QUALIFYING STUDIES`);
    expect(art.w2).toContain(`${n(N.screened)} STUDIES SCREENED`);
    expect(art.w2).toContain(`${n(N.qualifying)} QUALIFY`);
    expect(art.w2).toContain(`${N.graded} GRADED`);
    for (const k of [N.foods, N.powders, N.supplements, N.practices]) expect(art.w2).toContain(`>${k}</tspan>`);
    expect(art.w4).toContain(`Your ${N.categories} categories fill in`);
  });

  it('keeps screen 1 a map you can tap: six capacities, one lit, You above', () => {
    expect(Object.keys(art.w1)).toEqual(['strength', 'recovery', 'power', 'aerobic', 'injury', 'metabolic']);
    for (const [cap, svg] of Object.entries(art.w1)) {
      expect(svg.match(/data-wcap="/g)?.length, cap).toBe(6);
      expect(svg.match(/w-cap--on/g)?.length, cap).toBe(1);
      expect(svg).toContain(`data-wcap="${cap}" aria-label=`);
      expect(svg).toMatch(/^<svg class="wl__pic w1 wanim"[^>]*role="group"/);
      expect(svg).toContain('>You</tspan>');
    }
  });

  it('promises no outcome and keeps “patterns to test, not proof”', () => {
    const src = readFileSync('src/screens/Welcome.tsx', 'utf8');
    expect(src).toContain('patterns to test, not proof');
    expect(src).not.toMatch(/550\+|146 markers|26 categories|will improve|guarantee/);
  });
});
