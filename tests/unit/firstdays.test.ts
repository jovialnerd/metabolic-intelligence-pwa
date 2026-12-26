import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KINDS, planOf, POLAR, polarOf, polarSport, sportsOf, TESTS } from '../../src/setup/polar';
import { bestOf, capShort, FIRST_BARS, headline, pairMeasure } from '../../src/setup/blueprint';
import { setupCapacity } from '../../src/setup/capacity';
import { DAY_ONE_DAYS, KEPT, setupDay, type Setup } from '../../src/setup/rules';
import { CAPACITIES } from '../../src/health/capacities';
import { metric, toCanonical } from '../../src/metrics/registry';
import art from '../../src/screens/welcome/art.json';
import { cardsFor, GOALS, MAX_PICKS, MAX_TAGS, pinnedFor } from '../../src/setup/goals';

/** The welcome, onboarding's three steps and the first days (design boards 68–78, 1.10.0-alpha.31). */

const base: Setup = { v: 1, picks: ['athlete'], tags: {}, sports: [], matchSport: {}, science: false, at: '2026-12-18' };

describe('Polar Flow sport profiles (board 73)', () => {
  it('holds Polar’s 18 named groups and the 81 profiles it lists with no group, each once', () => {
    expect(POLAR.filter((p) => p.set === 'group')).toHaveLength(18);
    expect(POLAR.filter((p) => p.set === 'single')).toHaveLength(81);
    expect(new Set(POLAR.map((p) => p.id)).size).toBe(99);
    for (const p of POLAR) expect(Object.keys(KINDS)).toContain(p.kind);
  });

  it('keeps the app’s own sports, so match days and plans work as before; any other sport is Other', () => {
    expect(sportsOf(['beach-volley', 'volleyball', 'table-tennis'])).toEqual(['beach', 'indoor', 'tabletennis']);
    expect(sportsOf(['soccer', 'futsal', 'football'])).toEqual(['football']); // one app sport, once
    expect(sportsOf(['strength-training', 'kettlebell', 'high-intensity-interval-training'])).toEqual(['gym', 'hiit']);
    expect(sportsOf(['swimming', 'yoga'])).toEqual(['other']);
    expect(polarSport('running')?.set).toBe('group');
  });

  it('reads a setup from before as Polar profiles, and prefers the profiles a setup saved', () => {
    expect(polarOf({ sports: ['gym', 'beach'] })).toEqual(['strength-training', 'beach-volley']);
    expect(polarOf({ sports: ['hiking', 'walking'] })).toEqual(['walking']); // both are Polar's Walking group
    expect(polarOf({ sports: ['gym'], polar: ['kettlebell', 'nope'] })).toEqual(['kettlebell']);
    expect(polarOf(null)).toEqual([]);
  });
});

describe('what the answers pick (boards 73–75)', () => {
  it('the main sport picks the quick test and the capacity; no sport: the main goal does', () => {
    const cases: [Partial<Setup>, string, string, string][] = [
      [{ polar: ['beach-volley'] }, 'jump', 'power', 'sts30'],
      [{ polar: ['strength-training'] }, 'jump', 'strength', 'sts30'],
      [{ polar: ['running'] }, 'rhr', 'aerobic', 'hrsupine'],
      [{ polar: ['yoga'] }, 'sls', 'injury', 'sls'],
      [{ polar: ['les-mills-bodyjam'] }, 'sts', 'recovery', 'sts30'],
      [{}, 'jump', 'power', 'sts30'],
      [{ picks: ['longevity'] }, 'sts', 'metabolic', 'sts30'],
      [{ picks: ['everyday'] }, 'sts', 'recovery', 'sts30'],
      [{ picks: [] }, 'sts', 'recovery', 'sts30'] // "Not sure yet": the everyday set
    ];
    for (const [s, test, cap, bars] of cases) {
      const p = planOf({ ...base, ...s });
      expect([p.test.id, p.rule.cap, p.bars]).toEqual([test, cap, bars]);
    }
  });

  it('the first three bars: labs → fasting glucose, else a watch → overnight HRV, else the kind’s own', () => {
    expect(planOf({ ...base, has: ['watch', 'labs'] }).bars).toBe('glucose');
    expect(planOf({ ...base, has: ['watch', 'scale'] }).bars).toBe('rmssd');
    expect(planOf({ ...base, has: ['scale'] }).bars).toBe('sts30');
    for (const id of ['sts30', 'rmssd', 'hrsupine', 'glucose', 'sls']) expect(FIRST_BARS[id]?.metric).toBeTruthy();
  });

  it('every quick test saves to a registered metric in a unit it accepts; a jump typed in cm is stored in metres', () => {
    for (const t of Object.values(TESTS)) expect(() => toCanonical(t.metric, 1, t.typed)).not.toThrow();
    expect(toCanonical('cmj_height', 36.2, 'cm')).toBeCloseTo(0.362, 6);
    expect(0.362 / metric('cmj_height').units!.cm!).toBeCloseTo(36.2, 6);
    expect(TESTS.rhr.higher).toBe(false); // the lowest resting pulse is the best
  });

  it('the best of the tries: highest, or lowest for a resting pulse; blank boxes are left out', () => {
    expect(bestOf([34.8, 36.2, NaN], true)).toBe(36.2);
    expect(bestOf([58, 61], false)).toBe(58);
    expect(bestOf([], true)).toBeNull();
  });

  it('the capacity: Athletic Drive (Power Output before), fed by its categories', () => {
    expect(CAPACITIES.find((c) => c.id === 'power')?.name).toBe('Athletic Drive');
    expect(setupCapacity('power')).toEqual({ id: 'power', name: 'Athletic Drive', index: 2, cats: 5 });
    expect(capShort('Aerobic Capacity (VO₂max)')).toBe('Aerobic Capacity');
    expect(capShort('Muscle Protein Synthesis')).toBe('Muscle Protein');
  });

  it('day pairs lead with a daily measure, HRV with a watch, else energy; jump height joins on test days (decided 2026-12-20)', () => {
    expect(pairMeasure(planOf({ ...base, polar: ['tennis'] }), [])).toBe('energy, with jump height on test days,');
    expect(pairMeasure(planOf({ ...base, polar: ['tennis'] }), ['watch'])).toBe('morning HRV, with jump height on test days,');
    expect(pairMeasure(planOf({ ...base, polar: ['running'] }), ['watch'])).toBe('morning HRV');
    expect(pairMeasure(planOf({ ...base, polar: ['running'] }), [])).toBe('energy');
  });
});

describe('My Focus’s first week (board 76)', () => {
  it('the hero card says the main goal’s headline, made specific', () => {
    const a = headline(planOf({ ...base, polar: ['beach-volley'] }), [], 38, { name: 'Athletic Drive', cats: 5 });
    expect(a.kick).toBe('A single morning rarely tells the whole story.');
    expect(a.head).toContain('with today’s explosive power, hence the patterns');
    expect(a.how).toContain('a quick jump test sit beside');
    expect(a.how).toContain('reference values for age 38.');
    const l = headline(planOf({ ...base, picks: ['longevity'] }), ['labs', 'watch'], null, { name: 'Metabolic Flexibility', cats: 6 });
    expect(l.kick).toBe('Health isn’t a collection of random numbers.');
    expect(l.how).toContain('Your blood panel, HRV and chair stands feed one map; yours starts with Metabolic Flexibility, fed by 6 biomarker categories.');
    const e = headline(planOf({ ...base, picks: ['everyday'] }), [], null, { name: 'Recovery Capacity', cats: 4 });
    expect(e.how).toMatch(/^No device needed to start: a 30-second chair test is enough\./);
    expect(e.how).toContain('the reference for your age.');
  });

  it('shows for the first seven days after setup, not for a phone that kept its setup', () => {
    expect(setupDay(base, '2026-12-18')).toBe(1);
    expect(setupDay(base, '2026-12-24')).toBe(DAY_ONE_DAYS);
    expect(setupDay(base, '2026-12-25')).toBeNull();
    expect(setupDay(base, '2026-12-17')).toBeNull();
    expect(setupDay(KEPT, '2026-12-18')).toBeNull();
    expect(setupDay(null, '2026-12-18')).toBeNull();
  });
});

describe('the welcome’s pictures (boards 68–71)', () => {
  const all = [...Object.values(art.w1), art.w2, art.w3, art.w4, art.you, art.studies];
  it('four screens; the first has a map for each of six capacities, each tappable', () => {
    expect(Object.keys(art.w1).sort()).toEqual(['aerobic', 'injury', 'metabolic', 'power', 'recovery', 'strength']);
    for (const [id, svg] of Object.entries(art.w1)) {
      expect(svg).toContain(`data-wcap="${id}"`);
      expect(svg.match(/role="button"/g)).toHaveLength(6);
      expect(svg).toMatch(/^<svg class="wl__pic w1 wanim"[^>]*role="group"/);
    }
    expect(art.w4).toContain('EVERY YEAR'); // 1.10.0-alpha.77: what you’ll know, and when (board 183)
  });

  it('are plain SVG: no scripts, event handlers or outside links; every class they use is styled', () => {
    const css = readFileSync(join(__dirname, '../../src/screens/Welcome.css'), 'utf8');
    for (const svg of all) {
      expect(svg).not.toMatch(/<script|\son[a-z]+=|href=|xlink:|<foreignObject|url\((?!#)/i);
      for (const cls of new Set([...svg.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/)))) {
        if (cls === 'wpulses') continue; // a group only
        expect(css, cls).toContain(`.${cls}`);
      }
    }
  });
});

describe('focus tags (1.10.0-alpha.32)', () => {
  it('a pick takes up to three, and all three shape My Focus', () => {
    expect(MAX_TAGS).toBe(3);
    expect(MAX_PICKS).toBe(3); // three of the four goals (1.10.0-alpha.33)
    for (const g of Object.values(GOALS)) expect(Object.keys(g.tags).length).toBeGreaterThanOrEqual(MAX_TAGS);
    // DEXA puts the body card first; timing brings the plan and flags up; labs adds a question only
    expect(cardsFor('longevity', ['dexa', 'timing', 'labs'])).toEqual(['body', 'plan', 'flags', 'insights', 'signals']);
    // each tag's insight moves to the front, the last one picked ending first
    expect(pinnedFor('athlete', ['sport', 'power', 'mix'])).toEqual(['recovery', 'jump', 'matchday']);
  });
});
