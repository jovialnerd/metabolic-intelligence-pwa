import { useEffect, useMemo, useState } from 'preact/hooks';
import type { DoseTaken } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, setSetting, stackChoice, touch } from '../data/settings';
import { liveRows } from '../import/pipeline';
import { familyOf, type Family } from '../today/action-log';
import { dayValues, oneSource, shift } from '../today/baseline';
import { briefingOn } from '../today/history';
import { LOOK_BACK, PAIR_N, rulesFor, TEST_DAYS, type Measure, type Morning, type PairTest, type Rules } from '../today/pairs';
import { HARD_EFFORT } from '../today/status';
import { planOf } from '../setup/polar';
import { setup } from '../setup/setup';
import { ageOn, profile } from '../markers/profile';
import { localDay } from '../ui/day';
import { counted, planOn, useDashPlans, usePlanSources } from './DayPlan';
import { sleepByMorning, useHistory } from './history-data';

/** The running (or finished, not yet closed) two-week test, and the ones closed before it. */
export const PAIR_TEST_KEY = 'pairs.test';
export const PAIR_TESTS_KEY = 'pairs.tests';
const KEEP_TESTS = 12;

export async function readTest(): Promise<PairTest | null> {
  return getSetting<PairTest | null>(PAIR_TEST_KEY, null);
}

export async function startTest(t: PairTest): Promise<void> {
  await setSetting(PAIR_TEST_KEY, t);
  touch();
}

/** Stopped before day 14, or closed after reading the result: kept in the list of earlier tests. */
export async function endTest(t: PairTest, how: 'stopped' | 'closed', today: string): Promise<void> {
  const done: PairTest = { ...t, [how]: today };
  const old = await getSetting<PairTest[]>(PAIR_TESTS_KEY, []);
  await setSetting(PAIR_TESTS_KEY, [done, ...old].slice(0, KEEP_TESTS));
  await setSetting(PAIR_TEST_KEY, null);
  touch();
}

export function usePairTest(): [PairTest | null | undefined, () => void] {
  const [t, setT] = useState<PairTest | null | undefined>(undefined);
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    void readTest().then((x) => live && setT(x));
    return () => { live = false; };
  }, [dataVersion.value, n]);
  return [t, () => setN((x) => x + 1)];
}

/**
 * The measure that leads (decided 2026-12-20): morning HRV with a watch, otherwise energy, every morning. Jump height
 * is a switch for profiles whose quick test is the jump, since Phase 6 moved it to Monday and Thursday.
 */
export function leadMeasure(hasHrv: boolean): Measure {
  const st = setup.value;
  if (st && !st.kept && st.picks.length) return st.has?.includes('watch') ? 'hrv' : 'energy';
  return hasHrv ? 'hrv' : 'energy';
}

export interface Pairs {
  today: string;
  lead: Measure;
  /** The measures that can be switched to, the lead first. */
  measures: Measure[];
  mornings: Record<Measure, Morning[]>;
  /** What came before this morning, whether or not a measure is in yet (its v is NaN). */
  now: Morning;
  age: number | null;
  /** Under 18: sleep from 8 h, no food or supplement patterns (board 115). */
  rules: Rules;
  youth: boolean;
}

const ACT_FAMILY: Record<'lights' | 'carbs' | 'protein', Family> = { lights: 'sleep', carbs: 'carbs', protein: 'protein' };

/**
 * Every morning of the last 90 days with each measure, and what came before it. Only the mornings a screen reads in
 * full (each measure's last 14, this morning, and a test's 14 days) get what came before them: the briefing and Plan's
 * doses are worked out for those alone, so Today stays quick with years of data. The others carry their value only,
 * for the medians.
 */
export function usePairs(): Pairs | null {
  const h = useHistory();
  const [test] = usePairTest();
  const src = usePlanSources();
  const dash = useDashPlans();
  const p = pack.value;
  const today = localDay();
  const since = shift(today, -LOOK_BACK);
  const [doses, setDoses] = useState<DoseTaken[] | null>(null);
  useEffect(() => {
    let live = true;
    void personalDb().doseLog.where('date').between(shift(since, -1), today, true, true).toArray().then((r) => live && setDoses(liveRows(r)));
    return () => { live = false; };
  }, [dataVersion.value, since, today]);
  const choice = stackChoice.value;
  return useMemo(() => {
    if (!h || !src || !p || !doses || test === undefined) return null;
    const age = ageOn(profile.value, today);
    const under18 = age !== null && age >= 0 && age < 18;
    const days = Array.from({ length: LOOK_BACK + 1 }, (_, i) => shift(since, i)).filter((d) => d <= today);
    const series = (metric: string) => dayValues(oneSource(h.rows.filter((r) => r.metric === metric)));
    const hrv = series('hrv_rmssd_night');
    const jumpAvg = series('cmj_height_avg');
    const jumpBest = series('cmj_height');
    // energy as the briefing reads it: your own check-in, one value a day
    const energy = dayValues(h.parts.checkin.filter((r) => r.metric === 'energy' && r.source === 'self'));
    const values: Record<Measure, (d: string) => number | undefined> = { hrv: (d) => hrv.get(d), energy: (d) => energy.get(d), jump: (d) => jumpAvg.get(d) ?? jumpBest.get(d) };
    const has = (m: Measure) => days.filter((d) => { const v = values[m](d); return v !== undefined && Number.isFinite(v); });
    const withValue: Record<Measure, string[]> = { hrv: has('hrv'), energy: has('energy'), jump: has('jump') };
    const full = new Set<string>([today]);
    for (const m of ['hrv', 'energy', 'jump'] as const) for (const d of withValue[m].slice(-PAIR_N)) full.add(d);
    if (test) for (let i = 0; i <= TEST_DAYS; i++) full.add(shift(test.start, i + 1));
    const brief = new Map([...full].map((d) => [d, briefingOn(h.parts, d, { checkIns: h.checkIns, under18 })]));
    const sleep = sleepByMorning(h.rows);
    const efforts = h.parts.efforts.filter((e) => e.day >= shift(since, -1));
    const hard = new Set(efforts.filter((e) => e.rpe >= HARD_EFFORT).map((e) => e.day));
    const anyEffort = efforts.length > 0;
    // Doses: what Plan showed for the day, and which of them were ticked. A day with no tick at all is "not recorded",
    // not "none taken": many people take their stack without ticking it.
    const taken = new Set(doses.filter((d) => d.taken).map((d) => `${d.date}|${d.ingredientId}|${d.window}`));
    const ticked = new Set(doses.map((d) => d.date));
    const doseCache = new Map<string, { taken: number; planned: number } | undefined>();
    const dosesOn = (d: string) => {
      if (!ticked.has(d)) return undefined;
      if (doseCache.has(d)) return doseCache.get(d);
      const plan = planOn(src, p, d, choice, dash);
      let planned = 0, got = 0;
      for (const w of plan.windows) for (const e of counted(w)) { planned++; if (taken.has(`${d}|${e.id}|${w.id}`)) got++; }
      const out = planned ? { taken: got, planned } : undefined;
      doseCache.set(d, out);
      return out;
    };
    const act = (d: string, k: keyof typeof ACT_FAMILY): boolean | undefined => {
      const e = h.log[d];
      if (!e || !e.acts.some((a) => familyOf(a.id) === ACT_FAMILY[k])) return undefined;
      return e.done.some((id) => familyOf(id) === ACT_FAMILY[k]);
    };
    const before = (d: string, v: number): Morning => {
      const y = shift(d, -1);
      const b = brief.get(d);
      const st = b?.hrv.state;
      const lights = act(y, 'lights'), carbs = act(y, 'carbs'), protein = act(y, 'protein');
      const ds = dosesOn(y);
      return {
        day: d,
        v,
        ...(sleep.has(d) ? { sleep: sleep.get(d)! } : {}),
        ...(ds ? { doses: ds } : {}),
        ...(anyEffort ? { hard: hard.has(y) } : {}),
        ...(lights !== undefined ? { lights } : {}),
        ...(carbs !== undefined ? { carbs } : {}),
        ...(protein !== undefined ? { protein } : {}),
        ...(st === 'under' ? { hrvBand: 'below' as const } : st === 'inside' || st === 'over' ? { hrvBand: 'in' as const } : {})
      };
    };
    const of = (m: Measure) => withValue[m].map((d) => (full.has(d) ? before(d, values[m](d)!) : { day: d, v: values[m](d)! }));
    const mornings: Record<Measure, Morning[]> = { hrv: of('hrv'), energy: of('energy'), jump: of('jump') };
    const lead = leadMeasure(mornings.hrv.length > 0);
    const st = setup.value;
    const jumps = mornings.jump.length > 0 || (!!st && !st.kept && st.picks.length > 0 && planOf(st).rule.test === 'jump');
    const measures = [lead, ...(['hrv', 'energy', 'jump'] as const).filter((m) => m !== lead && (m === 'jump' ? jumps : mornings[m].length > 0))];
    return { today, lead, measures, mornings, now: before(today, Number.NaN), age, rules: rulesFor(under18), youth: under18 };
  }, [h, src, p, doses, dash, choice, today, since, test, profile.value, setup.value]);
}
