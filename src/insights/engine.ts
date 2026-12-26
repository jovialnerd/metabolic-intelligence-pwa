import type { MarkerLog, Session, SkinCheck, SkinSession } from '../data/db';
import { liveRows } from '../import/pipeline';
import { bioAgeEntries } from '../markers/bioage';
import { clockText, daysBetween } from '../markers/dates';
import { latestByMetric } from '../markers/latest';
import { almiOf, almiText, bpPair, bpText, readingParts, readingText } from '../markers/reading';
import type { Profile } from '../markers/profile';
import { bpGroup, pwvWindow, VASC, vascular as vascularModel, type Est, type VascularResult } from '../markers/vascular';
import { skinState, type SkinProfile, type SkinState } from '../skin/state';
import { SIGN_LABEL } from '../skin/signs';
import { addDays, dayType, type DaySources } from '../train/plan';
import { ACTIONS, RULES, T, type Evidence, type InsightId } from './rulepack';
import { band, between, daily, hm, lastDate, mean, median, readings, rolling, round1, sd, shortDay, type Band } from './stats';
import { NIGHT_METRICS, oneSource, rangeText } from '../today/baseline';

/**
 * The insight engine: fixed rules over your own stored data, run on the phone after every sync or import.
 * The same data always gives the same cards. No card from too little or stale data: it says what it waits for.
 */

export type CardState = 'win' | 'improve' | 'clinician' | 'steady' | 'waiting';
export interface Point { date: string; v: number }
export interface Vote { label: string; value: string; ok: boolean | null }

export interface InsightCard {
  id: InsightId;
  state: CardState;
  /** A short headline in plain words ("Recovery is lagging"). */
  headline: string;
  /** The key value, its unit and a note beside it; `prefix` is a word before it ("about"). */
  prefix?: string;
  value?: string;
  unit?: string;
  valueNote?: string;
  /** A trend line, with your band behind it when there is one. */
  series?: Point[];
  band?: [number, number];
  bandLabel?: string;
  /** A second series drawn as dots (wake time beside bedtime). */
  series2?: Point[];
  /** Bars (weekly load). */
  bars?: Point[];
  /** Where the value sits among guideline cuts (blood pressure). */
  scale?: { value: number; cuts: [number, number]; labels: [string, string, string] };
  /** What the data says, in a line. */
  detail: string;
  actions: string[];
  /** A clinician card names only the appointment. */
  clinician?: string;
  nextCheck: string;
  /** The latest date and the grade of the data. */
  dataNote: string;
  /** The data is too old to judge: the card turns grey. */
  stale?: boolean;
  /** Since when the card has been in this state. */
  since?: string;
  /** Size of the gap, 0 to about 3, used to rank the feed and to judge "worse" during a cooldown. */
  gap: number;
  /** Date of the newest value the card read. */
  latest?: string;
  /**
   * The latest single reading behind the card (1.10.0-alpha.27), as Markers shows it: `text` its value and unit,
   * `date` its stored date. `same`: the big value is this reading, so the line gives only its day.
   */
  last?: { text: string; date: string; same?: boolean };
  /** The signals a card reads, for its detail screen. */
  votes?: Vote[];
  /** The Vascular age card's numbers, for its detail screen. */
  vascular?: VascularInfo;
  /** The Skin card's full state, for its detail screen (the same state every Skin screen shows). */
  skin?: SkinState;
}

export interface VascularInfo extends VascularResult {
  /** Withings' own vascular age, its latest value. */
  withings?: { value: number; date: string };
  /** Your calendar age today, when your profile has it. */
  calendar?: number;
}

export interface InsightInput {
  today: string;
  rows: MarkerLog[];
  sessions: Session[];
  profile: Profile;
  days: DaySources;
  /** Usual protein, g a day (7-day average or entered), when known. */
  proteinG?: number;
  /** Skin checks, the noise session and the routine profile; given in staging builds only, until Phase 3 passes. */
  skin?: { checks: SkinCheck[]; session: SkinSession | null; profile: SkinProfile };
}

type Draft = Omit<InsightCard, 'id' | 'actions' | 'gap'> & { actions?: string[]; gap?: number };
const card = (id: InsightId, d: Draft): InsightCard => ({ id, actions: [], gap: 0, ...d });
const waiting = (id: InsightId, headline: string, detail: string, nextCheck: string, dataNote = 'No data yet', extra: Partial<Draft> = {}): InsightCard =>
  card(id, { state: 'waiting', headline, detail, nextCheck, dataNote, ...extra });

/** A card's "Last reading" line: the metric's current row, formatted as everywhere else. */
function lastOf(c: Ctx, id: string, what = ''): Pick<Draft, 'last'> {
  const r = c.now.get(id);
  return r ? { last: { text: `${what}${readingText(id, r.value)}`, date: r.date } } : {};
}
/** The big value is the last reading: the line gives its day. */
const lastSame = (text: string, date: string): Pick<Draft, 'last'> => ({ last: { text, date, same: true } });

const ln = Math.log;
const exp = Math.exp;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

interface Ctx extends InsightInput {
  live: MarkerLog[];
  live2: Session[];
  d: (metric: string) => Map<string, number>;
  /** The current row of each metric, by the rule Markers uses (src/markers/latest.ts). */
  now: Map<string, MarkerLog>;
}

function context(input: InsightInput): Ctx {
  const live = liveRows(input.rows);
  const live2 = liveRows(input.sessions).filter((s) => !s.removed);
  const cache = new Map<string, Map<string, number>>();
  return {
    ...input,
    live,
    live2,
    now: latestByMetric(live),
    d: (m) => {
      let v = cache.get(m);
      // Night signals from one device at a time, as the morning briefing reads them (1.10.0-alpha.37).
      if (!v) cache.set(m, (v = daily(NIGHT_METRICS.has(m) ? oneSource(live.filter((r) => r.metric === m)) : live, m, input.today)));
      return v;
    }
  };
}

// ---------------- Recovery ----------------

interface RecoveryState {
  last?: string;
  hrvBand: Band | null;
  hr7: (d: string) => number | null;
  hrv7: (d: string) => number | null;
  offCount: (d: string) => { off: number; votes: number };
}

function recoveryState(c: Ctx): RecoveryState {
  const hrv = c.d('hrv_rmssd_night');
  const hr = c.d('hr_night');
  const rd = c.d('readiness');
  const last = lastDate(hrv);
  // Your band: the 60 days before the latest 7-night window, so a recent drop does not pull the band down with it.
  const end = last ? addDays(last, -6) : c.today;
  const hrvBand = band(hrv, end, T.band.days, T.band.minValues, ln, T.band.sd);
  const hrBand = band(hr, end, T.band.days, T.band.minValues, undefined, T.band.sd);
  const hrv7 = (d: string) => rolling(hrv, d, 7, T.band.minWindow, ln);
  const hr7 = (d: string) => rolling(hr, d, 7, T.band.minWindow);
  const offCount = (d: string) => {
    let off = 0;
    let votes = 0;
    const h = hrv7(d);
    if (h !== null && hrvBand) { votes++; if (h < hrvBand.lo) off++; }
    const r = hr7(d);
    if (r !== null && hrBand) { votes++; if (r > hrBand.hi) off++; }
    const f = rolling(rd, d, 3, 1);
    if (f !== null) { votes++; if (f < T.recovery.readinessLow) off++; }
    return { off, votes };
  };
  return { last, hrvBand, hr7, hrv7, offCount };
}

function recovery(c: Ctx, s: RecoveryState): InsightCard {
  const hrv = c.d('hrv_rmssd_night');
  const n60 = between(hrv, addDays(c.today, -60), c.today).length;
  if (!s.last || !s.hrvBand)
    return waiting('recovery', 'Building your band', `Your band needs ${T.band.minValues} nights of HRV in 60 days; ${plural(n60, 'night')} so far.`, 'after more nights', s.last ? `Polar export · ${shortDay(s.last)}` : 'No HRV yet', lastOf(c, 'hrv_rmssd_night'));
  const age = daysBetween(s.last, c.today);
  const b = s.hrvBand;
  const bandMs: [number, number] = [exp(b.lo), exp(b.hi)];
  const series: Point[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = addDays(s.last, -i);
    const v = s.hrv7(d);
    if (v !== null) series.push({ date: d, v: exp(v) });
  }
  const now = s.hrv7(s.last);
  const base: Draft = {
    state: 'steady', headline: '', detail: '', nextCheck: 'after 3 nights', dataNote: `Polar export · ${shortDay(s.last)}`, latest: s.last,
    series, band: bandMs, bandLabel: `Your usual range: ${rangeText({ lo: bandMs[0], hi: bandMs[1] })} ms`, ...lastOf(c, 'hrv_rmssd_night'),
    ...(now !== null ? { value: String(Math.round(exp(now))), unit: 'ms HRV', valueNote: '7-day average' } : {})
  };
  const hr = c.d('hr_night');
  const hrNow = s.hr7(s.last);
  const hrBand = band(hr, addDays(s.last, -6), T.band.days, T.band.minValues, undefined, T.band.sd);
  const rdNow = rolling(c.d('readiness'), s.last, 3, 1);
  base.votes = [
    { label: 'Night HRV, 7-day average', value: now !== null ? `${Math.round(exp(now))} ms, your usual ${rangeText({ lo: bandMs[0], hi: bandMs[1] })}` : 'not enough nights', ok: now === null ? null : now >= b.lo },
    { label: 'Night heart rate, 7-day average', value: hrNow !== null && hrBand ? `${Math.round(hrNow)} bpm, your usual ${rangeText(hrBand)}` : 'range still building', ok: hrNow === null || !hrBand ? null : hrNow <= hrBand.hi },
    { label: 'Morning check-in, readiness', value: rdNow !== null ? `${round1(rdNow)} of 5, last 3 days` : 'no check-in in 3 days', ok: rdNow === null ? null : rdNow >= T.recovery.readinessLow }
  ];
  if (age > T.hrvStaleDays)
    return card('recovery', { ...base, state: 'waiting', stale: true, headline: `No fresh HRV for ${plural(age, 'day')}`, detail: 'This card says nothing until new nights of HRV arrive.', nextCheck: 'after new nights' });
  const lagging = (d: string) => { const o = s.offCount(d); return o.votes >= 2 && o.off >= 2; };
  const offRun = [0, 1, 2].every((i) => lagging(addDays(s.last!, -i)));
  if (offRun) {
    let start = s.last;
    for (let i = 3; i < 60 && lagging(addDays(s.last, -i)); i++) start = addDays(s.last, -i);
    const o = s.offCount(s.last);
    return card('recovery', {
      ...base, state: 'improve', headline: 'Recovery is lagging', since: addDays(start, -2),
      detail: `${o.off} of ${o.votes} signals off your band for 3 days or more.`,
      actions: [ACTIONS.easyDay, ACTIONS.saveHard], gap: now !== null && b.sd > 0 ? Math.max(0, (b.lo - now) / b.sd) + o.off / 3 : o.off / 3
    });
  }
  const inBand14 = Array.from({ length: T.recovery.winDays }, (_, i) => s.hrv7(addDays(s.last!, -i)));
  const sessions14 = c.live2.filter((x) => x.start.slice(0, 10) > addDays(c.today, -14)).length;
  if (inBand14.every((v) => v !== null && v >= b.lo) && sessions14 >= 3)
    return card('recovery', { ...base, state: 'win', headline: 'Adapting well', detail: `HRV inside or above your band for ${T.recovery.winDays} days of training (${plural(sessions14, 'workout')}).`, since: addDays(s.last, -(T.recovery.winDays - 1)) });
  return card('recovery', { ...base, headline: now !== null && now >= b.lo ? 'In your band' : 'Watching your HRV', detail: now !== null && now >= b.lo ? 'Night HRV is inside your band.' : 'HRV is under your band, but the other signals do not agree yet.' });
}

function feelData(c: Ctx, s: RecoveryState): InsightCard {
  const from = addDays(c.today, -2);
  const rd = between(c.d('readiness'), from, c.today);
  const en = between(c.d('energy'), from, c.today);
  const so = between(c.d('soreness'), from, c.today);
  const days = new Set([...c.d('readiness').keys(), ...c.d('energy').keys(), ...c.d('soreness').keys()].filter((d) => d >= from && d <= c.today)).size;
  if (days < 2) return waiting('feeldata', 'Waiting for check-ins', `This card compares how you feel over 3 days with your HRV; ${plural(days, 'check-in')} in the last 3 days.`, 'after your next check-in', 'Morning check-in');
  const parts: string[] = [];
  if (rd.length && mean(rd) <= T.feel.readinessLow) parts.push(`readiness ${round1(mean(rd))} of 5`);
  if (en.length && mean(en) <= T.feel.energyLow) parts.push(`energy ${round1(mean(en))} of 5`);
  if (so.length && mean(so) >= T.feel.sorenessHigh) parts.push(`soreness ${round1(mean(so))} of 5`);
  const fresh = s.last !== undefined && daysBetween(s.last, c.today) <= T.hrvStaleDays;
  const h = s.last ? s.hrv7(s.last) : null;
  const hrvOk = fresh && h !== null && s.hrvBand !== null ? h >= s.hrvBand.lo : null;
  const base: Draft = { state: 'steady', headline: '', detail: '', nextCheck: 'after 3 check-ins', dataNote: `Check-in · ${shortDay(c.today)}`, latest: c.today };
  if (parts.length && hrvOk)
    return card('feeldata', { ...base, state: 'improve', headline: 'You feel worse than the data says', detail: `Over 3 days: ${parts.join(', ')}, while HRV is inside your band. The card sides with how you feel.`, actions: [ACTIONS.easyDay], gap: parts.length / 2 });
  if (parts.length) return card('feeldata', { ...base, headline: 'Feel and data agree', detail: hrvOk === false ? 'You feel low and HRV is under your band: see Recovery Status.' : `You feel low (${parts.join(', ')}); no fresh HRV to compare.` });
  return card('feeldata', { ...base, headline: 'Feel and data agree', detail: 'How you feel matches what the night data says.' });
}

function sleepTime(c: Ctx): InsightCard {
  const sl = c.d('sleep_duration');
  const from = addDays(c.today, -6);
  const week = between(sl, from, c.today);
  const last = lastDate(sl);
  const range: [number, number] = [7, (c.profile.birthDate || c.profile.ageAt) && ageOf(c.profile, c.today) >= 65 ? 8 : 9];
  const series: Point[] = [...sl].filter(([d]) => d > addDays(c.today, -14)).map(([date, v]) => ({ date, v: v / 3600 }));
  if (week.length < T.sleep.minNights)
    return waiting('sleeptime', 'Waiting for nights', `${plural(week.length, 'night')} of the last 7 logged; the card needs ${T.sleep.minNights}.`, 'after your next night', last ? `Polar · ${shortDay(last)}` : 'No sleep yet', { series, ...lastOf(c, 'sleep_duration') });
  const avg = mean(week);
  const good = week.filter((v) => v >= T.sleep.goodH * 3600).length;
  const short = week.filter((v) => v < T.sleep.shortH * 3600).length;
  const base: Draft = { state: 'steady', headline: '', detail: '', value: hm(avg).replace(' min', ''), unit: 'average', valueNote: 'last 7 nights', series, band: range, bandLabel: `The ${range[0]} to ${range[1]} hour range`, nextCheck: '7-night average', dataNote: `Polar · ${shortDay(last!)}`, latest: last, ...lastOf(c, 'sleep_duration') };
  if (avg < T.sleep.goodH * 3600 || short >= 3)
    return card('sleeptime', { ...base, state: 'improve', headline: short >= 3 ? `${short} short nights this week` : 'Under 7 hours on average', detail: `7-night average ${hm(avg)}; ${plural(short, 'night')} under ${T.sleep.shortH} hours.`, actions: [ACTIONS.bedtimeEarlier], gap: Math.max(0, (T.sleep.goodH * 3600 - avg) / 3600) + short / 7 });
  if (good >= 6)
    return card('sleeptime', { ...base, state: 'win', headline: `7 hours or more on ${good} of 7 nights`, detail: `7-night average ${hm(avg)}.` });
  return card('sleeptime', { ...base, headline: 'Enough sleep on average', detail: `7-night average ${hm(avg)}; ${plural(good, 'night')} of 7 at 7 hours or more.` });
}

function ageOf(p: Profile, day: string): number {
  if (p.birthDate) return daysBetween(p.birthDate, day) / 365.25;
  if (p.ageAt) return p.ageAt.age + daysBetween(p.ageAt.on, day) / 365.25;
  return NaN;
}

function sleepRegularity(c: Ctx): InsightCard {
  const st = c.d('sleep_start');
  const en = c.d('sleep_end');
  const from = addDays(c.today, -(T.regularity.nights - 1));
  const nights = [...st.keys()].filter((d) => d >= from && en.has(d));
  const series = nights.map((d) => ({ date: d, v: st.get(d)! }));
  const series2 = nights.map((d) => ({ date: d, v: en.get(d)! }));
  const last = nights[nights.length - 1];
  const bed = c.now.get('sleep_start');
  const up = c.now.get('sleep_end');
  const lastNight: Pick<Draft, 'last'> = bed ? { last: { text: `bedtime ${readingText('sleep_start', bed.value)}${up && up.date.slice(0, 10) === bed.date.slice(0, 10) ? `, wake ${readingText('sleep_end', up.value)}` : ''}`, date: bed.date } } : {};
  if (nights.length < T.regularity.minNights)
    return waiting('sleepreg', 'Collecting bedtimes', `Bedtime and wake time are saved from each night from this version on: ${plural(nights.length, 'night')} of ${T.regularity.minNights} so far.`, 'every night', last ? `Polar · ${shortDay(last)}` : 'No bedtimes yet', { series, series2, ...lastNight });
  const s = nights.map((d) => st.get(d)!);
  const e = nights.map((d) => en.get(d)!);
  const ms = median(s);
  const me = median(e);
  const half = T.regularity.windowMin / 2;
  const within = nights.filter((d) => Math.abs(st.get(d)! - ms) <= half && Math.abs(en.get(d)! - me) <= half).length;
  const spread = (xs: number[]) => { const o = [...xs].sort((a, b) => a - b); return o[o.length - 2]! - o[1]!; };
  const wide = Math.max(spread(s), spread(e));
  const base: Draft = {
    state: 'steady', headline: '', detail: `Usual bedtime ${clockText(ms)}, wake ${clockText(me)}; ${within} of ${nights.length} nights within a 1-hour window.`,
    value: clockText(ms), unit: 'usual bedtime', valueNote: `wake ${clockText(me)}`, series, series2, nextCheck: 'every night', dataNote: `Polar · ${shortDay(last!)}`, latest: last, ...lastNight
  };
  if (wide >= T.regularity.wideMin)
    return card('sleepreg', { ...base, state: 'improve', headline: `Bedtimes spread over about ${round1(wide / 60)} hours`, actions: [ACTIONS.wakeWindow], gap: wide / 60 / 3 });
  if (within >= T.regularity.mostNights)
    return card('sleepreg', { ...base, state: 'win', headline: `${within} nights in a 1-hour window`, since: nights[0] });
  return card('sleepreg', { ...base, headline: 'Fairly regular' });
}

function ortho(c: Ctx): InsightCard {
  const hs = c.d('hr_standing');
  const rs = c.d('rmssd_standing');
  const last = lastDate(hs);
  if (!last) return waiting('ortho', 'No orthostatic test yet', '', 'after your first test');
  const age = daysBetween(last, c.today);
  const prev = [...hs.keys()].filter((d) => d < last).slice(-T.ortho.lookback);
  const series = [...hs].slice(-12).map(([date, v]) => ({ date, v }));
  const note = `Polar · ${shortDay(last)}`;
  const test = lastOf(c, 'hr_standing', 'standing heart rate ');
  if (age > T.ortho.staleDays) return card('ortho', { state: 'waiting', stale: true, headline: `No test in ${age} days`, detail: 'This card says nothing until a new test. Do it lying, then standing, on a quiet morning.', nextCheck: 'after your next test', dataNote: note, latest: last, series, actions: [], gap: 0, ...test });
  if (prev.length < T.ortho.minTests) return waiting('ortho', 'Building a trend', `${plural(prev.length + 1, 'test')} so far; the trend needs ${T.ortho.minTests + 1}.`, 'after your next test', note, { series, ...test });
  const hv = prev.map((d) => hs.get(d)!);
  const hMean = mean(hv);
  const hSd = Math.max(sd(hv), 1);
  const hNow = hs.get(last)!;
  const rv = prev.map((d) => rs.get(d)).filter((v): v is number => v !== undefined);
  const rNow = rs.get(last);
  const hrUp = hNow > hMean + hSd;
  const rmDown = rNow !== undefined && rv.length >= T.ortho.minTests && rNow < mean(rv) - Math.max(sd(rv), 1);
  const base: Draft = { state: 'steady', headline: '', detail: `Standing heart rate ${Math.round(hNow)} bpm (your usual ${Math.round(hMean)})${rNow !== undefined ? `, standing HRV ${Math.round(rNow)} ms${rv.length ? ` (usual ${Math.round(mean(rv))})` : ''}` : ''}.`, value: String(Math.round(hNow)), unit: 'bpm standing', valueNote: `test of ${shortDay(last)}`, series, band: [hMean - hSd, hMean + hSd], bandLabel: `Your last ${prev.length} tests`, nextCheck: 'next weekly test', dataNote: note, latest: last, ...lastSame(`standing heart rate ${readingText('hr_standing', hNow)}`, last) };
  if (hrUp && rmDown) return card('ortho', { ...base, state: 'improve', headline: 'Standing heart rate up, HRV down', actions: [ACTIONS.easyDay], gap: (hNow - hMean) / hSd });
  if (!hrUp && (rNow === undefined || rv.length < T.ortho.minTests || Math.abs(rNow - mean(rv)) <= Math.max(sd(rv), 1)) && Math.abs(hNow - hMean) <= hSd)
    return card('ortho', { ...base, state: 'win', headline: `Stable against your last ${prev.length} tests` });
  return card('ortho', { ...base, headline: 'Within your usual range' });
}

// ---------------- Fitness ----------------

function fitness(c: Ctx): InsightCard {
  const vo = c.d('vo2max_fitness_test');
  const last = lastDate(vo);
  if (!last) return waiting('fitness', 'No fitness test yet', '', 'after your first test');
  const age = daysBetween(last, c.today);
  const series = [...vo].filter(([d]) => d >= addDays(last, -365)).map(([date, v]) => ({ date, v }));
  const now = vo.get(last)!;
  const note = `Polar export · ${shortDay(last)}`;
  const base: Draft = { state: 'steady', headline: '', detail: '', value: readingParts('vo2max_fitness_test', now).value, unit: 'mL/kg/min', valueNote: 'estimate made at rest', series, nextCheck: 'next fitness test', dataNote: note, latest: last, ...lastSame(readingText('vo2max_fitness_test', now), last) };
  if (age > T.fitness.staleDays) return card('fitness', { ...base, state: 'waiting', stale: true, headline: `Last test ${Math.round(age / 30)} months ago`, detail: 'This card says nothing until a new test.' });
  const tests = [...vo.keys()];
  const prior = tests.filter((d) => d < last && d >= addDays(last, -365)).map((d) => vo.get(d)!);
  const best = prior.length ? Math.max(...prior) : null;
  const lastTwo = tests.slice(-2).map((d) => vo.get(d)!);
  const before = tests.slice(0, -2).filter((d) => d >= addDays(last, -365)).map((d) => vo.get(d)!);
  const best2 = before.length ? Math.max(...before) : null;
  if (best2 !== null && lastTwo.length === 2 && lastTwo.every((v) => v <= best2 - T.fitness.metDrop))
    return card('fitness', { ...base, state: 'improve', headline: 'Down 1 MET or more', detail: `Your last two tests are ${T.fitness.metDrop} mL/kg/min or more under your 12-month best of ${Math.round(best2)}.`, actions: [ACTIONS.aerobic], nextCheck: 'fitness test in 8 weeks', gap: (best2 - mean(lastTwo)) / T.fitness.metDrop });
  if (best !== null && now > best)
    return card('fitness', { ...base, state: 'win', headline: 'A new 12-month best', detail: `Up from your previous best of ${Math.round(best)}.`, since: last });
  const window = tests.filter((d) => d >= addDays(last, -T.fitness.holdMonths * 31));
  if (window.length >= 3 && daysBetween(window[0]!, last) >= 150 && now >= vo.get(window[0]!)! - 1)
    return card('fitness', { ...base, state: 'win', headline: `Held for ${Math.round(daysBetween(window[0]!, last) / 30)} months`, detail: `${window.length} tests without a drop. At 55+ the age curve slopes down, so holding a level counts.`, since: window[0] });
  return card('fitness', { ...base, headline: prior.length ? 'Steady' : 'First test in', detail: prior.length ? `Within 1 MET of your 12-month best of ${Math.round(best!)}.` : 'The trend starts with your next test.' });
}

/** Training load by day over the last `days` days: Polar cardio load when most workouts carry it, else minutes. */
function loadByDay(c: Ctx, days: number, end = c.today): { byDay: Map<string, number>; unit: 'load' | 'minutes'; first?: string } {
  const from = addDays(end, -(days - 1));
  const list = c.live2.filter((s) => s.start.slice(0, 10) >= from && s.start.slice(0, 10) <= end);
  const withLoad = list.filter((s) => s.load !== undefined).length;
  const unit = list.length && withLoad / list.length >= 0.8 ? 'load' : 'minutes';
  const byDay = new Map<string, number>();
  for (let i = 0; i < days; i++) byDay.set(addDays(from, i), 0);
  for (const s of list) {
    const v = unit === 'load' ? s.load ?? 0 : s.durationMin ?? 0;
    const d = s.start.slice(0, 10);
    byDay.set(d, (byDay.get(d) ?? 0) + v);
  }
  const first = c.live2.map((s) => s.start.slice(0, 10)).sort()[0];
  return { byDay, unit, ...(first ? { first } : {}) };
}

function trainWeek(c: Ctx): InsightCard {
  const { byDay, unit, first } = loadByDay(c, 35);
  const vals = [...byDay.values()];
  const weeks = [0, 1, 2, 3, 4].map((w) => vals.slice(w * 7, w * 7 + 7).reduce((a, b) => a + b, 0));
  const thisWeek = weeks[4]!;
  const prev = weeks.slice(0, 4);
  const baseLoad = mean(prev);
  const note = unit === 'load' ? 'Polar cardio load' : 'Workout minutes';
  const bars = weeks.map((v, i) => ({ date: addDays(c.today, -(34 - i * 7)), v }));
  if (!first || daysBetween(first, c.today) < T.load.minWeeks * 7 || baseLoad <= 0)
    return waiting('trainweek', 'Building your usual week', `The card compares this week with your last 4; it needs ${T.load.minWeeks} weeks of workouts.`, 'next Sunday', note, { bars });
  const week7 = vals.slice(28);
  const mono = sd(week7) > 0 ? mean(week7) / sd(week7) : 0;
  const ratio = thisWeek / baseLoad;
  const sessions = c.live2.filter((s) => s.start.slice(0, 10) > addDays(c.today, -7)).length;
  const pct = Math.round((ratio - 1) * 100);
  const base: Draft = { state: 'steady', headline: '', detail: '', value: `${pct >= 0 ? '+' : ''}${pct}%`, unit: unit === 'load' ? 'load' : 'minutes', valueNote: 'on your last 4 weeks', bars, nextCheck: 'next Sunday', dataNote: note, latest: c.today };
  if (ratio >= T.load.jump)
    return card('trainweek', { ...base, state: 'improve', headline: 'A sudden jump in load', detail: `${plural(sessions, 'workout')} in the last 7 days, ${pct}% above your usual week.`, actions: [ACTIONS.holdLoad], gap: (ratio - 1) * 2 });
  if (thisWeek > 0 && mono > T.load.monotony)
    return card('trainweek', { ...base, state: 'improve', headline: 'Every day equally hard', detail: 'Little difference between hard and easy days this week.', actions: [ACTIONS.spreadLoad], gap: mono - T.load.monotony });
  if (Math.abs(ratio - 1) <= T.load.steady && mono < 1.5 && sessions >= 3)
    return card('trainweek', { ...base, state: 'win', headline: 'A steady week', detail: `${plural(sessions, 'workout')}, close to your usual week, with lighter days between hard ones.` });
  return card('trainweek', { ...base, headline: ratio < 1 ? 'A lighter week' : 'A normal week', detail: `${plural(sessions, 'workout')} in the last 7 days.` });
}

const isVolley = (s: Session) => /volley/i.test(s.kind);

function matchDays(c: Ctx, from: string, to: string): Set<string> {
  const out = new Set<string>();
  for (let d = from; d <= to; d = addDays(d, 1)) if (dayType(d, c.days) === 'match') out.add(d);
  for (const s of c.live2) { const d = s.start.slice(0, 10); if (d >= from && d <= to && isVolley(s)) out.add(d); }
  return out;
}

function matches(c: Ctx): InsightCard {
  const thisWeek = matchDays(c, addDays(c.today, -6), c.today).size;
  const usual = mean([1, 2, 3].map((w) => matchDays(c, addDays(c.today, -6 - 7 * w), addDays(c.today, -7 * w)).size));
  const joints = c.d('joints');
  const jNow = between(joints, addDays(c.today, -2), c.today);
  const jBefore = between(joints, addDays(c.today, -16), addDays(c.today, -3));
  const note = 'Train match days and workouts';
  const recent = matchDays(c, addDays(c.today, -27), c.today).size;
  if (recent === 0) return card('matches', { state: 'steady', headline: 'No matches in the last 4 weeks', detail: 'Match days come from Train and from workouts named beach volley.', nextCheck: 'after your next match', dataNote: note, actions: [], gap: 0 });
  if (!jNow.length) return waiting('matches', 'Waiting for joint scores', 'Log knees, shoulders and Achilles in the morning check-in after match days.', 'after your next check-in', note);
  const base: Draft = { state: 'steady', headline: '', detail: `${plural(thisWeek, 'match day')} this week (usual ${round1(usual)}); joints ${round1(mean(jNow))} of 5.`, value: String(thisWeek), unit: thisWeek === 1 ? 'match day' : 'match days', valueNote: 'last 7 days', nextCheck: 'joint scores, 7 days', dataNote: note, latest: c.today };
  const rising = jBefore.length > 0 && mean(jNow) >= mean(jBefore) + 1;
  if (thisWeek > usual && rising)
    return card('matches', { ...base, state: 'improve', headline: 'More matches while joints get worse', actions: [ACTIONS.cutJumps], gap: mean(jNow) - mean(jBefore) });
  if (thisWeek >= 2 && (!jBefore.length || mean(jNow) <= mean(jBefore)))
    return card('matches', { ...base, state: 'win', headline: 'A match block absorbed', detail: `${plural(thisWeek, 'match day')} this week without joint scores getting worse.` });
  return card('matches', { ...base, headline: 'Joints holding up' });
}

function jump(c: Ctx): InsightCard {
  const cmj = c.d('cmj_height');
  const last = lastDate(cmj);
  if (!last) return waiting('jump', 'No jump test yet', '', 'after your first test');
  const cm = (v: number) => v * 100;
  const six = [...cmj].filter(([d]) => d > addDays(c.today, -183));
  const series = six.map(([date, v]) => ({ date, v: cm(v) }));
  const note = `Polar · ${shortDay(last)}`;
  if (six.length < 3 || daysBetween(six[0]![0], last) < 60) return waiting('jump', 'Building a 3-month trend', `${plural(six.length, 'test')} in 6 months; the trend needs 3 over 2 months.`, 'next jump test', note, { series, ...lastOf(c, 'cmj_height') });
  const typical = Math.max(sd(six.map(([, v]) => cm(v))), 1);
  const recent = between(cmj, addDays(c.today, -90), c.today).map(cm);
  const prior = between(cmj, addDays(c.today, -182), addDays(c.today, -91)).map(cm);
  const now = cm(cmj.get(last)!);
  const base: Draft = { state: 'steady', headline: '', detail: '', value: now.toFixed(1), unit: 'cm', valueNote: `test of ${shortDay(last)}`, series, nextCheck: 'jump test in 6 weeks', dataNote: note, latest: last, ...lastSame(`${now.toFixed(1)} cm`, last) };
  if (!recent.length || !prior.length) return card('jump', { ...base, headline: 'Building a 3-month trend', detail: 'The trend compares your last 3 months with the 3 before.' });
  const diff = mean(recent) - mean(prior);
  if (diff < -typical)
    return card('jump', { ...base, state: 'improve', headline: 'Power is fading', detail: `Last 3 months ${mean(recent).toFixed(1)} cm, down ${Math.abs(diff).toFixed(1)} cm on the 3 before (your typical variation ${typical.toFixed(1)} cm).`, actions: [ACTIONS.power], gap: -diff / typical });
  if (diff >= 0)
    return card('jump', { ...base, state: 'win', headline: 'Jump height held over 3 months', detail: `Last 3 months ${mean(recent).toFixed(1)} cm against ${mean(prior).toFixed(1)} cm the 3 before.` });
  return card('jump', { ...base, headline: 'Within your typical variation', detail: `Down ${Math.abs(diff).toFixed(1)} cm, inside your typical ${typical.toFixed(1)} cm.` });
}

function matchDay(c: Ctx, rec: InsightCard): InsightCard {
  const isMatch = dayType(c.today, c.days) === 'match';
  const note = 'Train · today';
  if (!isMatch) return card('matchday', { state: 'steady', headline: 'No match today', detail: 'On days marked Match in Train, this card checks recovery, last night’s sleep and the last 3 days’ load.', nextCheck: 'your next match day', dataNote: note, actions: [], gap: 0 });
  const reasons: string[] = [];
  let known = 0;
  if (rec.state !== 'waiting') { known++; if (rec.state === 'improve') reasons.push('recovery is lagging'); }
  const sleep = c.d('sleep_duration').get(c.today);
  if (sleep !== undefined) { known++; if (sleep < T.sleep.goodH * 3600) reasons.push(`last night ${hm(sleep)}`); }
  const { byDay } = loadByDay(c, 31, addDays(c.today, -1));
  const v = [...byDay.values()];
  const usual3 = (mean(v.slice(0, 28)) || 0) * 3;
  const last3 = v.slice(28).reduce((a, b) => a + b, 0);
  if (usual3 > 0) { known++; if (last3 > usual3 * 1.2) reasons.push('a heavy last 3 days'); }
  const base: Draft = { state: 'steady', headline: '', detail: '', nextCheck: 'your next match day', dataNote: note, latest: c.today, votes: [
    { label: 'Recovery', value: rec.headline, ok: rec.state === 'waiting' ? null : rec.state !== 'improve' },
    { label: 'Last night’s sleep', value: sleep !== undefined ? hm(sleep) : 'not logged', ok: sleep === undefined ? null : sleep >= T.sleep.goodH * 3600 },
    { label: 'Last 3 days’ load', value: usual3 > 0 ? `${Math.round((last3 / usual3) * 100)}% of usual` : 'not enough history', ok: usual3 > 0 ? last3 <= usual3 * 1.2 : null }
  ] };
  if (reasons.length) return card('matchday', { ...base, state: 'improve', headline: 'Adjust your warm-up', detail: `Today: ${reasons.join(', ')}.`, actions: [ACTIONS.warmUp], gap: reasons.length / 3 });
  if (known >= 2) return card('matchday', { ...base, state: 'win', headline: 'Ready', detail: `Green on ${known} of 3 checks.` });
  return card('matchday', { ...base, headline: 'Not enough data today', detail: 'Log last night’s sleep and keep your HRV current for a match-day verdict.' });
}

// ---------------- Body ----------------

function latestRow(c: Ctx, metric: string): MarkerLog | undefined {
  let best: MarkerLog | undefined;
  for (const r of c.live) if (r.metric === metric && !r.date.startsWith('0000') && (!best || r.date > best.date || (r.date === best.date && (r.id ?? 0) > (best.id ?? 0)))) best = r;
  return best;
}

function muscle(c: Ctx): InsightCard {
  const alm = c.d('dexa_alm');
  const h = latestRow(c, 'height');
  const grip = latestRow(c, 'grip_strength');
  const sex = c.profile.sex;
  const scans = [...alm.keys()];
  const last = scans[scans.length - 1];
  const almi = last && h ? almiOf(alm.get(last)!, h.value) : null;
  // The reading the big number shows, as Profile and Health Score show it (ALMI to 2 decimals, grip to 1).
  const anyAlm = c.now.get('dexa_alm');
  const lastMuscle: Pick<Draft, 'last'> = almi !== null ? lastSame(`lean mass index ${almiText(alm.get(last!)!, h!.value)}`, last!)
    : grip ? lastSame(`grip ${readingText('grip_strength', grip.value)}`, grip.date)
    : anyAlm && h ? { last: { text: `lean mass index ${almiText(anyAlm.value, h.value)}`, date: anyAlm.date } } : {};
  if (!sex) return waiting('muscle', 'Set your sex in Profile', 'The EWGSOP2 cut-offs differ for men and women.', 'after you set it', 'Profile', lastMuscle.last ? { last: { ...lastMuscle.last, same: false } } : {});
  const cut = T.muscle[sex];
  if (almi === null && !grip) return waiting('muscle', 'Needs a DEXA scan or a grip test', 'The card reads lean mass (with your height) and grip strength.', 'next DEXA scan or grip test', undefined, lastMuscle);
  const latest = [last, grip?.date.slice(0, 10)].filter(Boolean).sort().pop()!;
  const note = [last ? `DEXA · ${shortDay(last)}` : '', grip ? `grip · ${shortDay(grip.date)}` : ''].filter(Boolean).join(' · ');
  const parts = [almi !== null ? `lean mass index ${almi.toFixed(2)} kg/m² (cut-off ${cut.almi})` : '', grip ? `grip ${readingText('grip_strength', grip.value)} (cut-off ${cut.grip})` : ''].filter(Boolean);
  const base: Draft = { state: 'steady', headline: '', detail: parts.join(', ') + '.', nextCheck: 'next DEXA scan', dataNote: note, latest, ...lastMuscle,
    ...(almi !== null ? { value: almi.toFixed(2), unit: 'kg/m²', valueNote: 'lean mass index' } : { value: readingParts('grip_strength', grip!.value).value, unit: 'kg', valueNote: 'grip strength' }) };
  const weight = latestRow(c, 'weight');
  const gPerKg = c.proteinG !== undefined && weight ? c.proteinG / weight.value : undefined;
  const proteinAction = gPerKg === undefined || gPerKg < 1.2 ? [ACTIONS.protein] : [];
  const proteinNote = gPerKg !== undefined ? ` Your usual protein: ${gPerKg.toFixed(1)} g/kg a day.` : '';
  if ((almi !== null && almi < cut.almi) || (grip && grip.value < cut.grip))
    return card('muscle', { ...base, state: 'clinician', headline: 'Below the EWGSOP2 cut-off', clinician: 'Talk with your doctor about it at your next visit, and bring the scan or test.', gap: 3 });
  const prevScan = scans.length >= 2 ? alm.get(scans[scans.length - 2]!)! : null;
  const falling = prevScan !== null && alm.get(last!)! < prevScan * (1 - T.muscle.fall);
  const near = (almi !== null && almi < cut.almi * (1 + T.muscle.near)) || (grip !== undefined && grip.value < cut.grip * (1 + T.muscle.near));
  if (falling || near)
    return card('muscle', { ...base, state: 'improve', headline: falling ? 'Lean mass falling between scans' : 'Close to a cut-off', detail: base.detail + proteinNote, actions: proteinAction, gap: falling ? 1.5 : 1 });
  if (prevScan !== null && alm.get(last!)! >= prevScan * (1 - T.muscle.fall))
    return card('muscle', { ...base, state: 'win', headline: alm.get(last!)! >= prevScan ? 'Lean mass held or up between scans' : 'Lean mass held between scans', detail: `${base.detail} Holding muscle after 55 is a real win.`, since: scans[scans.length - 2] });
  return card('muscle', { ...base, headline: 'Well above the cut-offs', detail: base.detail + ' The trend starts with your next scan.' });
}

function visceral(c: Ctx): InsightCard {
  const vat = c.d('dexa_vat');
  const scans = [...vat.keys()];
  if (scans.length >= 2) {
    const v = scans.map((d) => vat.get(d)!);
    const last = scans[scans.length - 1]!;
    const n = v.length;
    // In kg, as the DEXA form, Profile and Markers show it (1.10.0-alpha.27; grams before).
    const base: Draft = { state: 'steady', headline: '', detail: `${readingText('dexa_vat', v[n - 1]!)} at the last scan, ${readingText('dexa_vat', v[n - 2]!)} the one before.`, value: readingParts('dexa_vat', v[n - 1]!).value, unit: 'kg visceral fat', valueNote: 'at the last scan', series: scans.map((d) => ({ date: d, v: vat.get(d)! })), nextCheck: 'next DEXA scan', dataNote: `DEXA · ${shortDay(last)}`, latest: last, ...lastSame(readingText('dexa_vat', v[n - 1]!), last) };
    if (n >= 3 && v[n - 1]! > v[n - 2]! && v[n - 2]! > v[n - 3]!) return card('visceral', { ...base, state: 'improve', headline: 'Rising across two scans', gap: 1 });
    if (v[n - 1]! <= v[n - 2]!) return card('visceral', { ...base, state: 'win', headline: v[n - 1]! < v[n - 2]! ? 'Down since the last scan' : 'Held since the last scan' });
    return card('visceral', { ...base, headline: 'Up a little since the last scan' });
  }
  const idx = c.d('visceral_fat');
  const last = lastDate(idx);
  if (!last) return waiting('visceral', 'Needs a DEXA scan or the scale', '', 'next weigh-in or scan', undefined, c.now.has('dexa_vat') ? lastOf(c, 'dexa_vat') : lastOf(c, 'visceral_fat', 'scale index '));
  const recent = between(idx, addDays(c.today, -29), c.today);
  const older = between(idx, addDays(c.today, -120), addDays(c.today, -90));
  const series = [...idx].filter(([d]) => d > addDays(c.today, -120)).map(([date, v]) => ({ date, v }));
  const base: Draft = { state: 'steady', headline: '', detail: '', series, nextCheck: 'next weigh-in', dataNote: `Withings · ${shortDay(last)}`, latest: last,
    ...(recent.length ? { value: round1(mean(recent)).toString(), unit: 'index', valueNote: '30-day average', ...lastOf(c, 'visceral_fat', 'index ') }
      : { value: readingParts('visceral_fat', idx.get(last)!).value, unit: 'index', ...lastSame(`index ${readingText('visceral_fat', idx.get(last)!)}`, last) }) };
  if (recent.length < 2 || older.length < 2) return card('visceral', { ...base, headline: 'Building a 3-month trend', detail: 'The trend compares this month with 3 months ago.' });
  const diff = mean(recent) - mean(older);
  if (diff >= 1) return card('visceral', { ...base, state: 'improve', headline: 'Scale index rising', detail: `Up ${round1(diff)} on 3 months ago.`, gap: diff / 2 });
  if (diff <= 0) return card('visceral', { ...base, state: 'win', headline: diff < 0 ? 'Scale index down' : 'Scale index held', detail: `${round1(mean(recent))} this month against ${round1(mean(older))} 3 months ago.` });
  return card('visceral', { ...base, headline: 'Scale index flat', detail: `${round1(mean(recent))} this month against ${round1(mean(older))} 3 months ago.` });
}

function bioage(c: Ctx): InsightCard {
  const now = bioAgeEntries(c.live, c.profile, c.today);
  if (!now.length) return waiting('bioage', 'No method complete yet', 'PhenoAge and KDM need a full panel from one draw; DEXA age needs a full scan. The Bio-age tab lists what is missing.', 'next blood draw', 'Labs and scans');
  const e = now[0]!;
  const prev = bioAgeEntries(c.live.filter((r) => r.date.slice(0, 10) < e.date), c.profile, c.today).find((x) => x.id === e.id);
  const fmtD = (d: number) => `${Math.abs(d).toFixed(1)} years ${d < 0 ? 'under' : 'over'}`;
  const base: Draft = { state: 'steady', headline: '', detail: `${e.name} ${e.age.toFixed(1)}, ${fmtD(e.delta)} your calendar age.`, value: e.age.toFixed(1), unit: `y ${e.name}`, valueNote: fmtD(e.delta), nextCheck: e.kind === 'scan' ? 'next scan' : 'next blood draw', dataNote: `${e.kind === 'scan' ? 'DEXA' : 'Lab'} · ${shortDay(e.date)}`, latest: e.date };
  if (!prev) return card('bioage', { ...base, headline: fmtD(e.delta), detail: base.detail + ' The change shows from your next draw.' });
  const change = e.delta - prev.delta;
  if (change >= 1) return card('bioage', { ...base, state: 'improve', headline: `Gap worse by ${change.toFixed(1)} years`, detail: `${base.detail} At the draw before it was ${fmtD(prev.delta)}.`, gap: change });
  if (change <= -0.5) return card('bioage', { ...base, state: 'win', headline: `${Math.abs(change).toFixed(1)} years better since the last draw`, detail: `${base.detail} At the draw before it was ${fmtD(prev.delta)}.`, since: e.date });
  return card('bioage', { ...base, headline: fmtD(e.delta) });
}

// ---------------- Metabolic ----------------

function glucose(c: Ctx): InsightCard {
  const a1c = latestRow(c, 'hba1c');
  const fpgRows = c.live.filter((r) => r.metric === 'glucose' && r.fasting !== false && !r.date.startsWith('0000'));
  const fpg = fpgRows.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!a1c && !fpg) return waiting('glucose', 'Needs a lab value', 'The card reads HbA1c and fasting glucose.', 'next blood draw', 'Labs', c.now.has('hba1c') ? lastOf(c, 'hba1c', 'HbA1c ') : lastOf(c, 'glucose', 'glucose '));
  const latest = [a1c?.date, fpg?.date].filter(Boolean).map((d) => d!.slice(0, 10)).sort().pop()!;
  const parts = [a1c ? `HbA1c ${a1c.value.toFixed(1)}%` : '', fpg ? `fasting glucose ${fpg.value.toFixed(1)} mmol/L (${Math.round(fpg.value * 18.016)} mg/dL)` : ''].filter(Boolean);
  const base: Draft = { state: 'steady', headline: '', detail: parts.join(', ') + '.', nextCheck: 'next blood draw', dataNote: `Lab · ${shortDay(latest)}`, latest,
    ...(a1c ? { value: readingParts('hba1c', a1c.value).value, unit: '% HbA1c', ...lastSame(`HbA1c ${readingText('hba1c', a1c.value)}`, a1c.date) }
      : { value: readingParts('glucose', fpg!.value).value, unit: 'mmol/L fasting', ...lastSame(`fasting glucose ${readingText('glucose', fpg!.value)}`, fpg!.date) }) };
  if (daysBetween(latest, c.today) > T.glucose.staleDays) return card('glucose', { ...base, state: 'waiting', stale: true, headline: 'Last draw over a year ago', detail: `${base.detail} A new draw brings this card up to date.` });
  const g = T.glucose;
  if ((a1c && a1c.value >= g.a1cClin) || (fpg && fpg.value >= g.fpgClin))
    return card('glucose', { ...base, state: 'clinician', headline: 'Above the ADA line', clinician: 'Book a check with your doctor about this result.', gap: 3 });
  if ((a1c && a1c.value >= g.a1cHigh) || (fpg && fpg.value >= g.fpgHigh))
    return card('glucose', { ...base, state: 'improve', headline: a1c && a1c.value >= g.a1cHigh ? 'HbA1c in the 5.7 to 6.4% band' : 'Fasting glucose in the 5.6 to 6.9 band', actions: [ACTIONS.glucosePlan], gap: 1.5 });
  return card('glucose', { ...base, state: 'win', headline: 'In range', detail: `${base.detail} Under the ADA lines of 5.7% and 5.6 mmol/L.` });
}

function lipids(c: Ctx): InsightCard {
  const lpaM = latestRow(c, 'lpa_mgdl');
  const lpaN = latestRow(c, 'lpa_nmol');
  const lpa = lpaM && lpaM.value > T.lipids.lpaMgdl ? `${Math.round(lpaM.value)} mg/dL` : lpaN && lpaN.value > T.lipids.lpaNmol ? `${Math.round(lpaN.value)} nmol/L` : null;
  const lpaDate = (lpaM ?? lpaN)?.date.slice(0, 10);
  const metricId = c.d('apob').size ? 'apob' : 'ldl';
  const hist = c.d(metricId);
  const draws = [...hist.keys()];
  const label = metricId === 'apob' ? 'ApoB' : 'LDL';
  const unit = metricId === 'apob' ? 'g/L' : 'mmol/L';
  if (lpa && lpaDate && daysBetween(lpaDate, c.today) <= 180)
    return card('lipids', { state: 'clinician', headline: 'Lp(a) above the line', detail: `Lp(a) ${lpa}, over 50 mg/dL (105 nmol/L). It is measured once and sets how low your LDL target is.`, clinician: 'Talk about your LDL target with your doctor, once.', nextCheck: 'next blood draw', dataNote: `Lab · ${shortDay(lpaDate)}`, latest: lpaDate, actions: [], gap: 2, last: { text: `Lp(a) ${lpa}`, date: lpaDate } });
  if (!draws.length) return waiting('lipids', 'Needs a lab value', 'The card reads ApoB or LDL, and Lp(a) once.', 'next blood draw', 'Labs', c.now.has('apob') ? lastOf(c, 'apob', 'ApoB ') : lastOf(c, 'ldl', 'LDL '));
  const last = draws[draws.length - 1]!;
  const now = hist.get(last)!;
  const base: Draft = { state: 'steady', headline: '', detail: `${label} ${readingText(metricId, now)}${lpa ? `; Lp(a) ${lpa}` : ''}.`, value: readingParts(metricId, now).value, unit: `${unit} ${label}`, ...lastSame(`${label} ${readingText(metricId, now)}`, last), series: draws.slice(-6).map((d) => ({ date: d, v: hist.get(d)! })), nextCheck: 'next blood draw', dataNote: `Lab · ${shortDay(last)}`, latest: last };
  if (draws.length < 2) return card('lipids', { ...base, headline: `${label} measured once`, detail: base.detail + ' The trend shows from your next draw.' });
  const prev = hist.get(draws[draws.length - 2]!)!;
  if (now > prev * (1 + T.lipids.rise)) return card('lipids', { ...base, state: 'improve', headline: `${label} up since the last draw`, detail: `${label} ${now.toFixed(2)} ${unit}, up from ${prev.toFixed(2)}.`, gap: (now / prev - 1) * 10 });
  return card('lipids', { ...base, state: 'win', headline: `${label} ${now <= prev ? 'falling' : 'stable'}`, detail: `${label} ${now.toFixed(2)} ${unit}, ${now <= prev ? 'down' : 'about level'} from ${prev.toFixed(2)}.` });
}

function crp(c: Ctx): InsightCard {
  const hist = c.d('crp');
  const draws = [...hist.keys()];
  if (!draws.length) return waiting('crp', 'Needs a lab value', 'The card reads hs-CRP from two draws about 2 weeks apart.', 'next blood draw', 'Labs', lastOf(c, 'crp', 'hs-CRP '));
  const last = draws[draws.length - 1]!;
  const now = hist.get(last)!;
  const pair = draws.length >= 2 && daysBetween(draws[draws.length - 2]!, last) <= T.crp.pairDays ? hist.get(draws[draws.length - 2]!)! : null;
  const avg = pair !== null ? (now + pair) / 2 : now;
  const f = (v: number) => readingParts('crp', v).value;
  const base: Draft = { state: 'steady', headline: '', detail: pair !== null ? `hs-CRP ${f(now)} and ${f(pair)} mg/L, average ${f(avg)}.` : `hs-CRP ${f(now)} mg/L from one draw.`, value: f(avg), unit: 'mg/L hs-CRP', valueNote: pair !== null ? 'two draws' : 'one draw', nextCheck: 'next blood draw', dataNote: `Lab · ${shortDay(last)}`, latest: last,
    ...(pair !== null ? { last: { text: `hs-CRP ${readingText('crp', now)}`, date: last } } : lastSame(`hs-CRP ${readingText('crp', now)}`, last)) };
  if (daysBetween(last, c.today) > T.glucose.staleDays) return card('crp', { ...base, state: 'waiting', stale: true, headline: 'Last draw over a year ago' });
  if (now > T.crp.acute) return card('crp', { ...base, state: 'clinician', headline: 'Over 10 mg/L: likely acute', clinician: 'Repeat the test once you are well, before reading anything into it; talk with your doctor if it stays high.', gap: 2 });
  if (avg >= T.crp.low || (pair !== null && now > T.crp.persist && pair > T.crp.persist))
    return card('crp', { ...base, state: 'improve', headline: avg > T.crp.high ? 'In the high band' : 'In the average band', actions: pair === null ? [ACTIONS.crpRepeat] : [], gap: avg / T.crp.high });
  if (pair !== null) return card('crp', { ...base, state: 'win', headline: 'Under 1 mg/L', detail: `${base.detail} In the low band.` });
  return card('crp', { ...base, headline: 'Under 1 mg/L, one draw', actions: [], detail: `${base.detail} A second draw about 2 weeks later confirms it.` });
}

function bp(c: Ctx): InsightCard {
  const from = addDays(c.today, -6);
  const sys = readings(c.live, 'bp_systolic', from, c.today);
  const dia = readings(c.live, 'bp_diastolic', from, c.today);
  const days = new Set(sys.map((r) => r.date.slice(0, 10))).size;
  const all = c.live.filter((r) => r.metric === 'bp_systolic').map((r) => r.date.slice(0, 10)).sort();
  const lastAny = all[all.length - 1];
  const sysDaily = daily(c.live.filter((r) => r.metric === 'bp_systolic'), 'bp_systolic', c.today);
  const series = [...sysDaily].filter(([d]) => d > addDays(c.today, -30)).map(([date, v]) => ({ date, v }));
  // The last single reading, systolic with the diastolic taken with it, beside the 7-day average.
  const pair = bpPair(c.now.get('bp_systolic'), c.live);
  const lastBp: Pick<Draft, 'last'> = pair ? { last: { text: bpText(pair), date: pair.sys.date } } : {};
  if (days < T.bp.minDays || sys.length < T.bp.minReadings || !dia.length)
    return waiting('bp', 'Waiting for a week of readings', `The card reads a 7-day home average, never one reading: ${plural(days, 'day')} with readings this week, it needs ${T.bp.minDays}.`, 'after 3 days of readings', lastAny ? `Withings · ${shortDay(lastAny)}` : 'No readings yet', { series, ...lastBp });
  const s = Math.round(mean(sys.map((r) => r.value)));
  const d = Math.round(mean(dia.map((r) => r.value)));
  const [ns, nd] = T.bp.nonElevated;
  const [ts, td] = T.bp.threshold;
  const base: Draft = {
    state: 'steady', headline: '', detail: `7-day home average ${s}/${d} mmHg from ${plural(sys.length, 'reading')} on ${plural(days, 'day')}.`, value: `${s}/${d}`, unit: 'mmHg', valueNote: '7-day home average',
    scale: { value: s, cuts: [ns, ts], labels: [`Under ${ns}/${nd}`, `${ns}/${nd} to ${ts - 1}/${td - 1}`, `${ts}/${td} or more`] }, series,
    nextCheck: 'tomorrow', dataNote: `Withings · ${plural(sys.length, 'reading')}`, latest: lastAny, ...lastBp
  };
  if (s >= ts || d >= td) return card('bp', { ...base, state: 'clinician', headline: 'Above the home threshold', clinician: 'Book a check with your doctor and bring this week’s readings.', gap: 2 + Math.max(s - ts, (d - td) * 1.5) / 10 });
  if (s >= ns || d >= nd) return card('bp', { ...base, state: 'improve', headline: 'In the elevated band', gap: Math.max(s - ns, (d - nd) * 1.5) / 15 });
  return card('bp', { ...base, state: 'win', headline: `Under ${ns}/${nd}` });
}

function pwv(c: Ctx): InsightCard {
  // The 4 weeks to your latest reading, as on the Vascular age card, so both show the same average.
  const w = pwvWindow(c.live, c.today);
  const all = w.days;
  const last = w.last;
  if (!last) return waiting('pwv', c.now.has('pwv') ? 'No dated reading yet' : 'No reading yet', '', 'next weigh-in', undefined, lastOf(c, 'pwv'));
  const recent = w.values;
  const old = between(all, addDays(last, -120), addDays(last, -90));
  const age = ageOf(c.profile, c.today);
  const ref = age >= 50 && age < 60 ? 8.3 : age >= 60 && age < 70 ? 10.3 : null;
  const series = [...all].filter(([d]) => d > addDays(c.today, -120)).map(([date, v]) => ({ date, v }));
  const base: Draft = { state: 'steady', headline: '', detail: '', value: mean(recent).toFixed(1), unit: 'm/s', valueNote: '4-week average', series, nextCheck: 'next weigh-in', dataNote: `Withings · ${shortDay(last)}`, latest: last, ...lastOf(c, 'pwv') };
  const refNote = ref ? ` A clinic reference for healthy people your age is about ${ref} m/s, on a different path than the scale.` : '';
  if (recent.length < T.pwv.minReadings || old.length < 2) return card('pwv', { ...base, headline: 'Building a 3-month trend', detail: `The trend compares 4 weeks with 3 months ago; it needs ${T.pwv.minReadings} readings in 4 weeks.${refNote}` });
  const diff = mean(recent) - mean(old);
  const sysRecent = readings(c.live, 'bp_systolic', addDays(last, -27), last).map((r) => r.value);
  const sysOld = readings(c.live, 'bp_systolic', addDays(last, -120), addDays(last, -90)).map((r) => r.value);
  const bpUp = sysRecent.length >= 3 && sysOld.length >= 3 && mean(sysRecent) - mean(sysOld) >= T.pwv.bpRise;
  const detail = `4-week average ${mean(recent).toFixed(1)} m/s to ${shortDay(last)}, against ${mean(old).toFixed(1)} three months before.${refNote}`;
  if (diff >= T.pwv.rise && bpUp) return card('pwv', { ...base, state: 'clinician', headline: 'Stiffness and blood pressure rising together', detail, clinician: 'Mention both trends at your next visit; bring your readings.', gap: 2 });
  if (diff >= T.pwv.rise) return card('pwv', { ...base, state: 'improve', headline: 'Stiffness trend rising', detail, gap: diff });
  return card('pwv', { ...base, state: 'win', headline: diff < 0 ? 'Trend falling' : 'Trend flat', detail });
}

const ageText = (e: Est) => String(Math.round(e.age));
const prefixOf = (e: Est) => (e.clamp < 0 ? 'under' : e.clamp > 0 ? 'over' : 'about');

/**
 * Vascular age: your 4-week scale PWV read against healthy people in your blood pressure group (RVAS 2010),
 * with the scale-vs-clinic range. Steady inside your usual range; younger or older only when it leaves it.
 * Never a clinician card: the Arterial stiffness card keeps that rule.
 */
function vascularCard(c: Ctx): InsightCard {
  const v = vascularModel(c.live, c.today);
  if (v.kind === 'noPwv')
    return waiting('vascular', 'No reading yet', 'The estimate needs 2 readings in 4 weeks and your blood pressure group.', 'next weigh-in');
  if (v.kind === 'fewPwv')
    return waiting('vascular', 'Needs one more weigh-in', `The estimate uses a 4-week average of at least 2 readings; ${plural(v.n, 'reading')} in the 4 weeks to ${shortDay(v.last)}.`, 'next weigh-in', `Withings · ${shortDay(v.last)}`, { latest: v.last, actions: [ACTIONS.weighIn] });
  if (v.kind === 'noBp')
    return waiting('vascular', 'Needs your blood pressure group', `The estimate compares you with healthy people whose blood pressure is like yours: it needs 3 cuff readings in 12 months, ${v.bpN} so far.`, 'after 3 cuff readings', `Withings · ${shortDay(v.last)}`, { latest: v.last });
  const r = v.r;
  const g = bpGroup(r.bp.group);
  const age = ageOf(c.profile, c.today);
  const lastV = c.live.filter((x) => x.metric === 'vascular_age' && !x.date.startsWith('0000')).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id ?? 0) - (b.id ?? 0))).pop();
  const info: VascularInfo = { ...r, ...(lastV ? { withings: { value: lastV.value, date: lastV.date.slice(0, 10) } } : {}), ...(Number.isFinite(age) ? { calendar: Math.floor(age) } : {}) };
  const range = `could be ${ageText(r.lo)}–${ageText(r.hi)}`;
  const actions = [...(r.n < 3 ? [ACTIONS.weighIn] : []), ...(r.sameDayBp ? [] : [ACTIONS.cuffSameDay])];
  const base: Draft = {
    state: 'steady', headline: '', prefix: prefixOf(r.est), value: ageText(r.est), unit: 'y',
    valueNote: Number.isFinite(age) ? `you’re ${Math.floor(age)} · ${range}` : range,
    detail: `Compared with healthy people whose blood pressure is like yours: ${g.label.toLowerCase()}, ${r.bp.sys}/${r.bp.dia} on average over 12 months.`,
    series: r.series, nextCheck: 'next weigh-in', dataNote: `Withings · ${shortDay(r.last)}`, latest: r.last, actions, vascular: info
  };
  if (r.stale) return card('vascular', { ...base, state: 'waiting', stale: true, headline: 'Last reading over 3 months ago', actions: [ACTIONS.weighIn] });
  if (!r.band) return card('vascular', { ...base, headline: 'Building your usual range', detail: `${base.detail} Your usual range needs ${VASC.bandMin} estimates over 2 months or more.` });
  const b = r.band;
  const withBand: Draft = { ...base, band: [b.lo, b.hi], bandLabel: `Your usual range: ${Math.round(b.lo)}–${Math.round(b.hi)}` };
  const years = (x: number) => plural(Math.max(1, Math.round(x)), 'year');
  if (r.est.age < b.lo) return card('vascular', { ...withBand, state: 'win', headline: `About ${years(b.mean - r.est.age)} younger than your usual` });
  if (r.est.age > b.hi) return card('vascular', { ...withBand, state: 'improve', headline: `About ${years(r.est.age - b.mean)} older than your usual`, gap: Math.min(3, (r.est.age - b.hi) / Math.max(b.sd, 1)) });
  const months = Math.max(1, Math.min(12, Math.round(daysBetween(r.series[0]!.date, r.last) / 30.4)));
  return card('vascular', { ...withBand, headline: `Steady over ${plural(months, 'month')}` });
}

// ---------------- Skin ----------------

/**
 * Skin: your weekly face check against your own baseline and repeat-photo noise (src/skin/state.ts, which the Skin
 * tile and detail call too). The trend line is the sign that moved, or else the first one followed, over 12 weeks.
 */
function skinCard(c: Ctx): InsightCard | null {
  if (!c.skin) return null;
  const s = skinState(c.skin.checks, c.skin.session, c.skin.profile, c.today);
  const t = s.signs.find((x) => x.key === s.moved) ?? s.signs.find((x) => x.status === 'steady');
  const trend = t && t.baseline !== undefined && t.band && t.series.length > 1
    ? { series: t.series, band: [t.baseline - t.band.step, t.baseline + t.band.step] as [number, number], bandLabel: `${SIGN_LABEL[t.key]}: your baseline ± the smallest change` }
    : {};
  return card('skin', {
    state: s.card, headline: s.headline, detail: s.detail, actions: s.actions, nextCheck: s.nextCheck, gap: s.gap, skin: s,
    dataNote: s.latest ? `Skin check · ${shortDay(s.latest.date.slice(0, 10))}` : 'No check yet',
    ...(s.latest ? { latest: s.latest.date.slice(0, 10) } : {}),
    ...(s.stale ? { stale: true } : {}),
    ...trend
  });
}

// ---------------- All cards and the feed ----------------

export function evaluate(input: InsightInput): InsightCard[] {
  const c = context(input);
  const s = recoveryState(c);
  const rec = recovery(c, s);
  return [
    rec, feelData(c, s), sleepTime(c), sleepRegularity(c), ortho(c),
    fitness(c), trainWeek(c), matches(c), jump(c), matchDay(c, rec),
    muscle(c), visceral(c), bioage(c),
    glucose(c), lipids(c), crp(c), bp(c), pwv(c), vascularCard(c),
    ...[skinCard(c)].filter((x): x is InsightCard => x !== null)
  ];
}

const RANK: Record<Evidence, number> = { Strong: 3, Moderate: 2, Low: 1 };

export interface FiredRecord { since: string; gap: number; ended?: string }
export type Fired = Partial<Record<InsightId, FiredRecord>>;

/**
 * The Today feed: every clinician card first, then at most 3 to-be-improved cards (by evidence, gap, recency),
 * and always your best current accomplishment. A card that left "to be improved" stays out for its cooldown,
 * unless its gap is now larger. Returns the feed and the updated fired records to keep.
 */
export function feed(cards: InsightCard[], fired: Fired, today: string, maxImprove = 3, prefer: readonly string[] = []): { shown: InsightCard[]; fired: Fired; held: InsightCard[] } {
  const next: Fired = { ...fired };
  const held: InsightCard[] = [];
  const improve: InsightCard[] = [];
  for (const c of cards) {
    const rec = next[c.id];
    if (c.state === 'improve') {
      if (rec?.ended && daysBetween(rec.ended, today) < RULES[c.id].cooldownDays && c.gap <= rec.gap) { held.push(c); continue; }
      next[c.id] = rec && !rec.ended ? { since: rec.since, gap: Math.max(rec.gap, c.gap) } : { since: today, gap: c.gap };
      improve.push(c);
    } else if (rec && !rec.ended) next[c.id] = { ...rec, ended: today };
  }
  // Onboarding's picks put their insights first (1.10.0-alpha.21); clinician cards still lead the feed.
  const pref = (c: InsightCard) => (prefer.includes(c.id) ? prefer.indexOf(c.id) : prefer.length);
  const byRank = (a: InsightCard, b: InsightCard) => pref(a) - pref(b) || RANK[RULES[b.id].evidence] - RANK[RULES[a.id].evidence] || b.gap - a.gap || (b.latest ?? '').localeCompare(a.latest ?? '');
  const clin = cards.filter((c) => c.state === 'clinician').sort(byRank);
  improve.sort(byRank);
  held.push(...improve.slice(maxImprove));
  const wins = cards.filter((c) => c.state === 'win').sort((a, b) => pref(a) - pref(b) || RANK[RULES[b.id].evidence] - RANK[RULES[a.id].evidence] || (b.latest ?? '').localeCompare(a.latest ?? ''));
  return { shown: [...clin, ...improve.slice(0, maxImprove), ...wins.slice(0, 1)], fired: next, held };
}

// "Seen in your data" now comes from the day-pairs engine (src/today/pairs.ts), the same pattern as Today, Day pairs
// and Today › Week (1.10.0-alpha.48). The old rule here (30 paired days and a correlation of 0.3) is gone.
