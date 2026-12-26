import { describe, expect, it } from 'vitest';
import type { MarkerLog, Session } from '../../src/data/db';
import { evaluate, feed, type InsightCard, type InsightInput } from '../../src/insights/engine';
import { INSIGHT_IDS, RULES } from '../../src/insights/rulepack';
import { addDays } from '../../src/train/plan';
import { SKIN_ACTIONS } from '../../src/skin/state';

/** Made-up data for one person; no real values. Today is a Friday. */
const TODAY = '2026-12-11';
let id = 1;
const row = (metric: string, date: string, value: number, extra: Partial<MarkerLog> = {}): MarkerLog => ({ id: id++, metric, date, value, unit: '', source: 'test', tier: 'F', ...extra });
const days = (n: number, end = TODAY) => Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i)));
const series = (metric: string, n: number, f: (i: number, d: string) => number | null, end = TODAY): MarkerLog[] =>
  days(n, end).flatMap((d, i) => { const v = f(i, d); return v === null ? [] : [row(metric, d, v)]; });
const session = (date: string, load: number, minutes = 60, kind = 'polar:Strength'): Session => ({ id: id++, start: `${date}T17:00:00-05:00`, kind, durationMin: minutes, load, source: 'polar' });

function input(rows: MarkerLog[], extra: Partial<InsightInput> = {}): InsightInput {
  return { today: TODAY, rows, sessions: [], profile: { sex: 'male', birthDate: '1970-03-01' }, days: { week: {}, matches: [] }, ...extra };
}
const get = (cards: InsightCard[], cardId: string) => cards.find((c) => c.id === cardId)!;
const one = (cardId: string, rows: MarkerLog[], extra: Partial<InsightInput> = {}) => get(evaluate(input(rows, extra)), cardId);

describe('rule pack', () => {
  it('has words, evidence and a link to its data for every card, and every evaluated card is in it', () => {
    const cards = evaluate(input([]));
    // Skin is evaluated only when its data is given (staging builds, until its Phase 3 passes).
    expect(cards.map((c) => c.id).sort()).toEqual(INSIGHT_IDS.filter((k) => k !== 'skin').sort());
    expect(evaluate({ ...input([]), skin: { checks: [], session: null, profile: {} } }).map((c) => c.id).sort()).toEqual([...INSIGHT_IDS].sort());
    for (const k of INSIGHT_IDS) {
      expect(RULES[k].title.length).toBeGreaterThan(3);
      expect(RULES[k].href).toMatch(/^#\//);
      expect(['Strong', 'Moderate', 'Low']).toContain(RULES[k].evidence);
    }
  });

  it('says what each card waits for when there is no data, and never names a diagnosis', () => {
    const all = evaluate({ ...input([]), skin: { checks: [], session: null, profile: {} } });
    for (const c of all) {
      expect(['waiting', 'steady']).toContain(c.state);
      // what it waits for is in the headline; since 1.10.0-alpha.67 no card says where the data comes from or how to get it
      expect(c.headline.length).toBeGreaterThan(8);
      expect(`${c.headline} ${c.detail} ${c.nextCheck} ${c.valueNote ?? ''}`).not.toMatch(/Polar|Withings|Health Connect|export|import|from your (lab|watch|scale)/i);
    }
    const words = JSON.stringify(all) + JSON.stringify(RULES) + JSON.stringify(SKIN_ACTIONS);
    expect(words).not.toMatch(/\b(diabet|hypertensi|sarcopeni|prediabet|rosace|melanom|eczem|actinic|keratos|dermatit)/i);
  });
});

describe('recovery status', () => {
  const steadyHrv = (i: number) => 60 + (i % 3) - 1;
  it('waits for 14 nights of HRV', () => {
    expect(one('recovery', series('hrv_rmssd_night', 10, steadyHrv)).state).toBe('waiting');
  });

  it('turns to be improved when 2 of 3 signals are off for 3 days', () => {
    const rows = [
      ...series('hrv_rmssd_night', 75, (i) => (i < 69 ? steadyHrv(i) : 44)),
      ...series('hr_night', 75, (i) => (i < 69 ? 50 + (i % 2) : 57)),
      ...series('readiness', 5, () => 4)
    ];
    const c = one('recovery', rows);
    expect(c.state).toBe('improve');
    expect(c.headline).toBe('Recovery is lagging');
    expect(c.actions).toHaveLength(2);
    expect(c.votes?.filter((v) => v.ok === false)).toHaveLength(2);
    expect(c.band![0]).toBeLessThan(60);
  });

  it('is an accomplishment after 14 days in band with training', () => {
    const rows = series('hrv_rmssd_night', 75, steadyHrv);
    const sessions = days(14).filter((_, i) => i % 3 === 0).map((d) => session(d, 100));
    expect(one('recovery', rows, { sessions }).state).toBe('win');
  });

  it('goes grey after 3 days without fresh HRV', () => {
    const rows = series('hrv_rmssd_night', 60, steadyHrv, addDays(TODAY, -5));
    const c = one('recovery', rows);
    expect(c.state).toBe('waiting');
    expect(c.stale).toBe(true);
    expect(c.headline).toBe('No fresh HRV for 5 days');
  });
});

describe('feel vs data', () => {
  it('sides with how you feel when you feel worse than the data says', () => {
    const rows = [...series('hrv_rmssd_night', 75, (i) => 60 + (i % 3)), ...series('readiness', 3, () => 2), ...series('energy', 3, () => 2)];
    const c = one('feeldata', rows);
    expect(c.state).toBe('improve');
    expect(c.detail).toMatch(/sides with how you feel/);
  });
});

describe('sleep', () => {
  it('sleep time: a win at 7 h on 6 of 7 nights, to be improved under 7 h, waiting under 5 nights', () => {
    expect(one('sleeptime', series('sleep_duration', 7, () => 7.4 * 3600)).state).toBe('win');
    expect(one('sleeptime', series('sleep_duration', 7, () => 6.5 * 3600)).state).toBe('improve');
    expect(one('sleeptime', series('sleep_duration', 4, () => 8 * 3600)).state).toBe('waiting');
  });

  it('sleep regularity: a 1-hour window is a win, a 3-hour spread is to be improved', () => {
    const regular = [...series('sleep_start', 14, (i) => -60 + ((i * 7) % 40) - 20), ...series('sleep_end', 14, (i) => 400 + ((i * 11) % 40) - 20)];
    const r = one('sleepreg', regular);
    expect(r.state).toBe('win');
    expect(r.value).toBe('22:55');
    const wide = [...series('sleep_start', 14, (i) => (i % 2 ? -150 : 60)), ...series('sleep_end', 14, () => 420)];
    expect(one('sleepreg', wide).state).toBe('improve');
    expect(one('sleepreg', [...series('sleep_start', 6, () => -60), ...series('sleep_end', 6, () => 400)]).state).toBe('waiting');
  });
});

describe('orthostatic test', () => {
  const tests = (hrLast: number, rmLast: number, lastDay = TODAY) => {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(lastDay, -7 * (6 - i)));
    return dates.flatMap((d, i) => [row('hr_standing', d, i === 6 ? hrLast : 80 + (i % 2) * 2), row('rmssd_standing', d, i === 6 ? rmLast : 30 + (i % 2) * 2)]);
  };
  it('flags standing heart rate up with HRV down, is stable otherwise, and waits after 14 days', () => {
    expect(one('ortho', tests(92, 20)).state).toBe('improve');
    expect(one('ortho', tests(81, 31)).state).toBe('win');
    expect(one('ortho', tests(81, 31, addDays(TODAY, -20))).stale).toBe(true);
  });
});

describe('fitness', () => {
  const vo = (vals: number[], gap = 30) => vals.map((v, i) => row('vo2max_fitness_test', addDays(TODAY, -gap * (vals.length - 1 - i)), v));
  it('a new 12-month best, a level held for 6 months, a drop of 1 MET over two tests', () => {
    expect(one('fitness', vo([40, 41, 43])).headline).toBe('A new 12-month best');
    expect(one('fitness', vo([41, 41, 40, 41, 41, 41])).headline).toMatch(/^Held for \d months$/);
    const drop = one('fitness', vo([44, 42, 40, 40]));
    expect(drop.state).toBe('improve');
    expect(drop.actions[0]).toMatch(/aerobic/);
    expect(one('fitness', vo([40], 1)).headline).toBe('First test in');
  });
});

describe('training week and matches', () => {
  const usual = (extraThisWeek: number) => days(35).filter((_, i) => i % 2 === 0).map((d, i, a) => session(d, i >= a.length - 4 ? 100 + extraThisWeek : 100));
  it('a sudden jump is to be improved; a steady week with easy days between is a win', () => {
    const jump = one('trainweek', [], { sessions: usual(80) });
    expect(jump.state).toBe('improve');
    expect(jump.headline).toBe('A sudden jump in load');
    expect(jump.value).toMatch(/^\+\d+%$/);
    expect(one('trainweek', [], { sessions: usual(0) }).state).toBe('win');
    expect(one('trainweek', [], { sessions: usual(0).slice(-4) }).state).toBe('waiting');
  });

  it('match exposure: more matches with rising joint scores, a block absorbed, or no matches', () => {
    const matches = [addDays(TODAY, -1), addDays(TODAY, -2), addDays(TODAY, -4)].map((date) => ({ date, firstServe: '10:00' }));
    const rising = [...series('joints', 17, (i) => (i < 14 ? 1 : 3))];
    expect(one('matches', rising, { days: { week: {}, matches } }).state).toBe('improve');
    expect(one('matches', series('joints', 17, () => 1), { days: { week: {}, matches } }).state).toBe('win');
    expect(one('matches', series('joints', 3, () => 1)).headline).toBe('No matches in the last 4 weeks');
    const volley = [session(addDays(TODAY, -1), 200, 90, 'polar:Beach volley'), session(addDays(TODAY, -3), 200, 90, 'polar:Beach volley')];
    expect(one('matches', series('joints', 17, () => 1), { sessions: volley }).value).toBe('2');
  });

  it('match day: quiet on other days; adjusts the warm-up after a short night', () => {
    expect(one('matchday', []).headline).toBe('No match today');
    const c = one('matchday', [row('sleep_duration', TODAY, 5.5 * 3600)], { days: { week: { fri: 'match' }, matches: [] } });
    expect(c.state).toBe('improve');
    expect(c.detail).toMatch(/5 h 30 min/);
  });
});

describe('jump power', () => {
  it('fading over 3 months, or held', () => {
    const jumps = (a: number, b: number) => [150, 130, 110, 60, 40, 20].map((ago, i) => row('cmj_height', addDays(TODAY, -ago), (i < 3 ? a : b) / 100));
    expect(one('jump', jumps(40, 35)).state).toBe('improve');
    expect(one('jump', jumps(38, 38.5)).state).toBe('win');
  });
});

describe('body composition', () => {
  const height = row('height', '2026-01-10', 1.8);
  it('muscle reserve: under a cut-off is a clinician card; held between scans and well above is a win; close to a cut-off is to be improved', () => {
    expect(one('muscle', [height, row('dexa_alm', '2026-11-14', 21)]).state).toBe('clinician');
    const held = one('muscle', [height, row('dexa_alm', '2026-03-10', 27.1), row('dexa_alm', '2026-11-14', 27.2), row('grip_strength', '2026-11-20', 41)]);
    expect(held.state).toBe('win');
    expect(held.value).toBe('8.40');
    const near = one('muscle', [height, row('dexa_alm', '2026-11-14', 24.5)], { proteinG: 80, rows: [] });
    expect(['improve', 'waiting']).toContain(near.state);
    const nearWithWeight = one('muscle', [height, row('dexa_alm', '2026-11-14', 24.5), row('weight', '2026-12-01', 82)], { proteinG: 80 });
    expect(nearWithWeight.state).toBe('improve');
    expect(nearWithWeight.actions[0]).toMatch(/protein/);
    expect(one('muscle', [height, row('dexa_alm', '2026-11-14', 27)], { profile: {} }).state).toBe('waiting');
  });

  it('visceral fat: rising across two scans, or down since the last', () => {
    expect(one('visceral', [row('dexa_vat', '2024-11-01', 0.9), row('dexa_vat', '2025-11-01', 1.0), row('dexa_vat', '2026-11-01', 1.1)]).state).toBe('improve');
    expect(one('visceral', [row('dexa_vat', '2025-11-01', 1.0), row('dexa_vat', '2026-11-01', 0.9)]).state).toBe('win');
  });
});

describe('metabolic', () => {
  it('glucose: ADA bands; a non-fasting glucose is not read', () => {
    expect(one('glucose', [row('hba1c', '2026-12-09', 6.6)]).state).toBe('clinician');
    expect(one('glucose', [row('hba1c', '2026-12-09', 5.9)]).state).toBe('improve');
    expect(one('glucose', [row('hba1c', '2026-12-09', 5.3), row('glucose', '2026-12-09', 5.0)]).state).toBe('win');
    expect(one('glucose', [row('glucose', '2026-12-09', 8.0, { fasting: false })]).state).toBe('waiting');
    expect(one('glucose', [row('hba1c', '2025-06-01', 5.3)]).stale).toBe(true);
  });

  it('lipids: Lp(a) over the line is a clinician card; ApoB rising or falling between draws', () => {
    expect(one('lipids', [row('lpa_mgdl', '2026-12-09', 62)]).state).toBe('clinician');
    expect(one('lipids', [row('lpa_mgdl', '2025-01-09', 62), row('apob', '2026-06-01', 0.9), row('apob', '2026-12-01', 1.0)]).state).toBe('improve');
    expect(one('lipids', [row('apob', '2026-06-01', 0.95), row('apob', '2026-12-01', 0.9)]).headline).toBe('ApoB falling');
  });

  it('hs-CRP: two draws under 1 is a win, one draw over 1 asks for a repeat, over 10 reads as acute', () => {
    expect(one('crp', [row('crp', '2026-11-25', 0.6), row('crp', '2026-12-09', 0.8)]).state).toBe('win');
    const once = one('crp', [row('crp', '2026-12-09', 2.1)]);
    expect(once.state).toBe('improve');
    expect(once.actions[0]).toMatch(/2 weeks later/);
    expect(one('crp', [row('crp', '2026-12-09', 14)]).state).toBe('clinician');
  });

  it('blood pressure: ESC home bands on a 7-day average, never one reading', () => {
    const bp = (s: number, d: number, n: number) => days(n).flatMap((day) => [row('bp_systolic', `${day}T07:30`, s), row('bp_diastolic', `${day}T07:30`, d), row('bp_systolic', `${day}T21:00`, s + 2), row('bp_diastolic', `${day}T21:00`, d)]);
    const high = one('bp', bp(141, 88, 4));
    expect(high.state).toBe('clinician');
    expect(high.value).toBe('142/88');
    expect(high.clinician).toMatch(/doctor/);
    expect(one('bp', bp(124, 76, 4)).state).toBe('improve');
    expect(one('bp', bp(114, 66, 4)).state).toBe('win');
    expect(one('bp', [row('bp_systolic', `${TODAY}T07:30`, 170), row('bp_diastolic', `${TODAY}T07:30`, 100)]).state).toBe('waiting');
    expect(one('bp', bp(133, 84, 4)).state).toBe('improve');
  });

  it('arterial stiffness: rising with blood pressure, rising alone, or flat', () => {
    const pwv = (old: number, now: number) => [
      ...[100, 95, 92].map((ago) => row('pwv', addDays(TODAY, -ago), old)),
      ...[20, 14, 8, 2].map((ago) => row('pwv', addDays(TODAY, -ago), now))
    ];
    const sys = (old: number, now: number) => [...[100, 95, 92].map((ago) => row('bp_systolic', addDays(TODAY, -ago), old)), ...[20, 14, 8].map((ago) => row('bp_systolic', addDays(TODAY, -ago), now))];
    expect(one('pwv', [...pwv(8, 9), ...sys(120, 130)]).state).toBe('clinician');
    expect(one('pwv', pwv(8, 9)).state).toBe('improve');
    expect(one('pwv', pwv(8.6, 8.6)).headline).toBe('Trend flat');
  });
});

describe('the Today feed', () => {
  const mk = (cardId: string, state: InsightCard['state'], gap = 1, latest = TODAY) => ({ id: cardId, state, headline: '', detail: '', actions: [], nextCheck: '', dataNote: '', gap, latest }) as InsightCard;

  it('puts clinician cards first, then at most 3 to be improved by evidence and gap, then the best win', () => {
    const cards = [mk('ortho', 'improve', 3), mk('recovery', 'improve', 1), mk('trainweek', 'improve', 2), mk('sleeptime', 'improve', 0.5), mk('bp', 'clinician'), mk('sleepreg', 'win'), mk('fitness', 'win'), mk('pwv', 'steady')];
    const { shown, held } = feed(cards, {}, TODAY);
    expect(shown.map((c) => c.id)).toEqual(['bp', 'sleeptime', 'trainweek', 'recovery', 'fitness']);
    expect(held.map((c) => c.id)).toEqual(['ortho']);
  });

  it('keeps a card that just left "to be improved" out for its cooldown, unless it is worse', () => {
    const first = feed([mk('trainweek', 'improve', 1)], {}, TODAY);
    const ended = feed([mk('trainweek', 'steady')], first.fired, addDays(TODAY, 1));
    expect(ended.fired.trainweek?.ended).toBe(addDays(TODAY, 1));
    const back = feed([mk('trainweek', 'improve', 0.8)], ended.fired, addDays(TODAY, 3));
    expect(back.shown).toHaveLength(0);
    const worse = feed([mk('trainweek', 'improve', 1.6)], ended.fired, addDays(TODAY, 3));
    expect(worse.shown.map((c) => c.id)).toEqual(['trainweek']);
    const later = feed([mk('trainweek', 'improve', 0.8)], ended.fired, addDays(TODAY, 9));
    expect(later.shown).toHaveLength(1);
  });
});
