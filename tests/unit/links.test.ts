import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { changeItems } from '../../src/today/review';
import { RULES } from '../../src/insights/rulepack';
import { INPUT_SOURCES } from '../../src/markers/inputs';

/**
 * Since 1.10.0-alpha.45 a bare #/stack, #/train or #/library opens on the profile's tab. A link that means a tab
 * must name it (audit finding 1, fixed in alpha.46). Only the bar, the Plan switch and You › Where each screen opens
 * may use the bare address, because there "open as your profile does" is the point. Since 1.10.0-alpha.70 Home ›
 * Nutrition's Your Stack (src/today/groups.ts) takes the Plan switch's place for the Stack.
 */

const ALLOWED = new Set(['src/app/nav.ts', 'src/screens/PlanHead.tsx', 'src/screens/Opens.tsx', 'src/today/groups.ts']);
const BARE = /['"`]#\/(stack|train|library)['"`]/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe('links that mean a tab', () => {
  it('name the tab everywhere except the bar, the Plan switch and Where each screen opens', () => {
    const found: string[] = [];
    for (const f of files('src')) {
      const rel = f.replace(/\\/g, '/');
      if (ALLOWED.has(rel)) continue;
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        for (const m of line.matchAll(BARE)) found.push(`${rel}:${i + 1} ${m[0]}`);
      });
    }
    expect(found).toEqual([]);
  });
  it('the weekly review sends next week to Training › Week and limits to the Builder', () => {
    const quiet = { mornings: [], counts: { primed: 0, steady: 0, recover: 0 }, hrv: { under: 0, judged: 0 }, hr: { over: 0, judged: 0 }, deload: [], training: { hours: 0, sessions: 0, lastWeekHours: 0 } };
    expect(changeItems(quiet, [], { week: {}, matches: [] }, [], '2026-12-14').find((c) => c.id === 'week')?.action?.[1]).toBe('#/train/week');
  });
  it('insight cards about training open the Week; Inputs › Supplements opens the Builder', () => {
    for (const id of ['Aerobic Fitness', 'Training Week', 'Match Exposure']) expect(Object.values(RULES).find((r) => r.title === id)?.href, id).toBe('#/train/week');
    expect(INPUT_SOURCES.find((i) => i.id === 'supplements')?.enter).toEqual(['Stack', '#/stack/builder']);
  });
});
