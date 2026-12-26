import type { MarkerLog } from '../data/db';
import { formatDay } from '../markers/dates';
import { almiOf, readingText } from '../markers/reading';
import { bpAverage } from '../markers/vascular';
import { METRICS } from '../metrics/registry';
import { avg7, dayValues, oneSource, shift } from './baseline';
import { crisisLine } from './crisis';
import { weightEnergyDrop } from './weight-energy';

export { crisisLine };

/**
 * Values to Watch (1.10.0-alpha.40): every value that may put you at risk, raised on Today, on the bell and in Inbox,
 * and kept there until a newer reading is back inside its range. It cannot be dismissed; when a value comes back, it
 * says so for a week. Each item names the value, its date, the range and where the range comes from; it says a
 * professional may help and never names a cause.
 *
 * Ranges, in this order:
 * - the lab's own printed range for that reading;
 * - where the lab printed none, the sourced healthy range the app shows elsewhere (25(OH)D 50–125 nmol/L, Ross 2011;
 *   Omega-3 Index 8% or more, Harris 2004; eGFR 60 or more, KDIGO 2024; hs-CRP under 1 mg/L, Pearson 2003; from
 *   1.10.0-alpha.57, SpO₂ at rest 94% or more, BTS 2017, and eye pressure 21 mmHg or less, Wang 2018);
 * - ferritin under 35 µg/L, the athlete iron line (AIS iron 2022), even inside the lab's range;
 * - DEXA: Z-score above −2.0 (ISCD 2019, any age); T-score −1.0 or above from age 50 (WHO 1994; ISCD: the T-score is
 *   for 50 and over); trabecular bone score above 1.20 (Silva 2014); ALMI 7.0 kg/m² (male) or 5.5 (female), EWGSOP2
 *   (Cruz-Jentoft 2019), only when the profile gives one;
 * - blood pressure: a 7-day average under 140/90 mmHg (ESH 2023); one reading of 180/110 or more in the last 3 days
 *   asks you to talk to your doctor today (ESH 2023 grade 3; AHA, hypertensive crisis);
 * - resting pulse (7-day night heart rate): 40 to 100 for adults, from 50 under 18 (AHA 60–100 by day; the lower
 *   lines are design defaults for athletes);
 * - red flags from the Phase 6 design (design defaults): weight and energy dropping together for 2 weeks; high stress
 *   or short sleep on most days for 2 weeks, with a crisis line;
 * - under 18: height checked each quarter, and fast growth (7 cm a year or more over 8 weeks or longer) to staff.
 *
 * A lab value out of range for over 12 weeks, or a DEXA value for over a year, adds a re-test reminder.
 */

export type WatchLevel = 'now' | 'staff' | 'watch';

export interface WatchItem {
  id: string;
  level: WatchLevel;
  label: string;
  /** "40 nmol/L", or "" where the number is not shown (weight under 18). */
  value: string;
  /** The range and where it comes from: "75–250 nmol/L, the lab’s printed range". */
  range: string;
  /** The latest reading, and the first of the run of readings outside the range. */
  date: string;
  since: string;
  text: string;
  href: string;
  retest?: string;
}

export interface BackItem {
  id: string;
  label: string;
  value: string;
  date: string;
}

export interface WatchResult {
  items: WatchItem[];
  back: BackItem[];
}

export interface SourcedRange {
  metric: string;
  low?: number;
  high?: number;
  source?: string;
  lab?: boolean;
}

export interface WatchInput {
  rows: readonly MarkerLog[];
  ranges: readonly SourcedRange[];
  today: string;
  age: number | null;
  sex?: 'male' | 'female';
  lang?: string;
}

const SOURCE_NAME: Record<string, string> = { ross2011: 'Ross 2011', harris2004: 'Harris 2004', kdigo2024: 'KDIGO 2024', pearson2003: 'Pearson 2003', bts2017: 'BTS 2017', wang2018: 'Wang 2018' };
/** Home readings with a sourced range (1.10.0-alpha.57: SpO₂ at rest, BTS 2017). */
const HOME_RANGED = new Set(['spo2']);
/**
 * Sourced ranges are for labs and scans (tiers R and S) and the home readings that have one: without such a reading
 * the science pack is not needed.
 */
export const needsRanges = (rows: readonly { tier?: string; metric?: string }[]): boolean => rows.some((r) => r.tier === 'R' || r.tier === 'S' || (r.metric !== undefined && HOME_RANGED.has(r.metric)));
export const RETEST_LAB_DAYS = 84;
export const RETEST_DEXA_DAYS = 365;
export const BACK_DAYS = 7;
const DEXA = new Set(['dexa_t_score', 'dexa_z_score', 'dexa_tbs']);
const day = (r: MarkerLog) => r.date.slice(0, 10);
const undated = (r: MarkerLog) => r.date.startsWith('0000');
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const fmt = (id: string, v: number) => readingText(id, v);
const num = (id: string, v: number) => {
  const m = METRICS[id];
  return m ? String(Number(v.toFixed(m.decimals))) : String(v);
};
const rangeText = (id: string, lo?: number, hi?: number) => {
  const u = METRICS[id]?.unit ?? '';
  const unit = u && u !== 'index' && u !== 'ratio' && u !== 'SD' ? ` ${u}` : '';
  return lo !== undefined && hi !== undefined ? `${num(id, lo)}–${num(id, hi)}${unit}` : lo !== undefined ? `${num(id, lo)}${unit} or more` : `under ${num(id, hi!)}${unit}`;
};

/** Readings of one metric, oldest first, dated, up to today. */
function series(rows: readonly MarkerLog[], metric: string, today: string): MarkerLog[] {
  return rows.filter((r) => r.metric === metric && !undated(r) && day(r) <= today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id ?? 0) - (b.id ?? 0)));
}

type Judge = (r: MarkerLog) => { out: boolean; below: boolean; range: string } | null;

/** The run of readings outside, ending at the latest; or the back-in-range note when the latest is inside. */
function runOf(xs: MarkerLog[], judge: Judge): { latest: MarkerLog; since: string; below: boolean; range: string } | { back: MarkerLog } | null {
  const latest = xs[xs.length - 1];
  if (!latest) return null;
  const j = judge(latest);
  if (!j) return null;
  if (!j.out) {
    const prev = xs[xs.length - 2];
    const pj = prev ? judge(prev) : null;
    return pj?.out ? { back: latest } : null;
  }
  let since = day(latest);
  for (let i = xs.length - 2; i >= 0; i--) {
    const k = judge(xs[i]!);
    if (!k?.out) break;
    since = day(xs[i]!);
  }
  return { latest, since, below: j.below, range: j.range };
}

const PROF = 'A professional may help: share it with your staff or doctor.';

export function watchList(i: WatchInput): WatchResult {
  const items: WatchItem[] = [];
  const back: BackItem[] = [];
  const live = i.rows;
  const youth = i.age !== null && i.age >= 0 && i.age < 18;
  const metrics = new Set(live.map((r) => r.metric));
  const sourced = new Map(i.ranges.filter((r) => !r.lab && (r.low !== undefined || r.high !== undefined)).map((r) => [r.metric, r]));
  const recent = (d: string) => daysBetween(d, i.today) <= BACK_DAYS;

  // Labs and every reading with a printed range, else the sourced range
  for (const m of metrics) {
    if (DEXA.has(m)) continue;
    const xs = series(live, m, i.today);
    const s = sourced.get(m);
    const judge: Judge = (r) => {
      const lo = r.refLow, hi = r.refHigh;
      if (lo !== undefined || hi !== undefined) {
        const below = lo !== undefined && r.value < lo;
        const above = hi !== undefined && r.value > hi;
        return { out: below || above, below, range: `${rangeText(m, lo, hi)}, the lab’s printed range` };
      }
      if (s) {
        const below = s.low !== undefined && r.value < s.low;
        const above = s.high !== undefined && r.value > s.high;
        return { out: below || above, below, range: `${rangeText(m, s.low, s.high)} (${SOURCE_NAME[s.source ?? ''] ?? 'sourced'})` };
      }
      return null;
    };
    const run = runOf(xs, judge);
    const label = METRICS[m]?.label ?? m;
    if (run && 'back' in run) {
      if (recent(day(run.back))) back.push({ id: m, label, value: fmt(m, run.back.value), date: day(run.back) });
    } else if (run) {
      const age = daysBetween(day(run.latest), i.today);
      items.push({
        id: m, level: 'staff', label, value: fmt(m, run.latest.value), range: run.range, date: day(run.latest), since: run.since,
        text: `${run.below ? 'Below' : 'Above'} the range. ${PROF}`, href: '#/markers',
        ...(age > RETEST_LAB_DAYS ? { retest: `A re-test shows whether it is back in range; this reading is ${Math.round(age / 7)} weeks old.` } : {})
      });
    }
  }

  // Ferritin under 35 µg/L, the athlete line, when the lab's range did not already flag it
  const fe = series(live, 'ferritin', i.today);
  const feL = fe[fe.length - 1];
  if (feL && feL.value < 35 && !items.some((x) => x.id === 'ferritin')) {
    let since = day(feL);
    for (let k = fe.length - 2; k >= 0 && fe[k]!.value < 35; k--) since = day(fe[k]!);
    items.push({ id: 'ferritin', level: 'staff', label: 'Ferritin', value: fmt('ferritin', feL.value), range: '35 µg/L or more, the athlete iron line (AIS 2022)', date: day(feL), since, text: `Under the athlete line, though inside the lab’s range. Talk to your staff before any iron; iron-rich meals continue.`, href: '#/markers' });
  } else if (feL && feL.value >= 35 && fe.length > 1 && fe[fe.length - 2]!.value < 35 && recent(day(feL)) && !back.some((b) => b.id === 'ferritin')) {
    back.push({ id: 'ferritin', label: 'Ferritin', value: fmt('ferritin', feL.value), date: day(feL) });
  }

  // DEXA
  const dexa = (id: string, label: string, judge: Judge, text: (below: boolean) => string) => {
    const run = runOf(series(live, id, i.today), judge);
    if (run && 'back' in run) {
      if (recent(day(run.back))) back.push({ id, label, value: fmt(id, run.back.value), date: day(run.back) });
    } else if (run) {
      const age = daysBetween(day(run.latest), i.today);
      items.push({ id, level: 'staff', label, value: fmt(id, run.latest.value), range: run.range, date: day(run.latest), since: run.since, text: text(run.below), href: '#/markers/profile', ...(age > RETEST_DEXA_DAYS ? { retest: `A new scan shows whether it has changed; this one is ${Math.floor(age / 30.4)} months old.` } : {}) });
    }
  };
  dexa('dexa_z_score', 'Z-score (spine)', (r) => ({ out: r.value <= -2.0, below: true, range: 'above −2.0, the expected range for your age (ISCD 2019)' }), () => `Below the expected range for your age. ${PROF}`);
  if (i.age !== null && i.age >= 50) dexa('dexa_t_score', 'T-score (spine)', (r) => ({ out: r.value < -1.0, below: true, range: '−1.0 or above, the WHO reference for bone density' }), () => `Below the reference for bone density. ${PROF}`);
  dexa('dexa_tbs', 'Trabecular bone score', (r) => ({ out: r.value <= 1.2, below: true, range: 'above 1.20 (Silva 2014)' }), () => `Below the reference for bone texture. ${PROF}`);
  const cut = i.sex === 'male' ? 7.0 : i.sex === 'female' ? 5.5 : null;
  const h = series(live, 'height', i.today);
  const hM = h[h.length - 1]?.value;
  if (cut !== null && hM) {
    const alm = series(live, 'dexa_alm', i.today);
    const run = runOf(alm, (r) => ({ out: almiOf(r.value, hM) < cut, below: true, range: `${cut.toFixed(1)} kg/m² or more (EWGSOP2, Cruz-Jentoft 2019)` }));
    if (run && !('back' in run)) items.push({ id: 'almi', level: 'staff', label: 'Lean mass index (ALMI)', value: `${almiOf(run.latest.value, hM).toFixed(2)} kg/m²`, range: run.range, date: day(run.latest), since: run.since, text: `Below the reference for muscle mass. ${PROF}`, href: '#/markers/profile' });
    else if (run && recent(day(run.back))) back.push({ id: 'almi', label: 'Lean mass index (ALMI)', value: `${almiOf(run.back.value, hM).toFixed(2)} kg/m²`, date: day(run.back) });
  }

  // Blood pressure: one very high reading in 3 days, or the 7-day average
  const sys = series(live, 'bp_systolic', i.today).filter((r) => daysBetween(day(r), i.today) <= 2);
  const dia = series(live, 'bp_diastolic', i.today).filter((r) => daysBetween(day(r), i.today) <= 2);
  const high = sys.find((r) => r.value >= 180) ?? dia.find((r) => r.value >= 110);
  if (high) {
    const pair = (m: string, at: MarkerLog) => series(live, m, i.today).find((r) => r.date === at.date);
    const s0 = high.metric === 'bp_systolic' ? high : pair('bp_systolic', high);
    const d0 = high.metric === 'bp_diastolic' ? high : pair('bp_diastolic', high);
    items.push({ id: 'bp_high', level: 'now', label: 'Blood pressure', value: `${s0 ? Math.round(s0.value) : '–'}/${d0 ? Math.round(d0.value) : '–'} mmHg`, range: 'a reading of 180/110 or more (ESH 2023)', date: day(high), since: day(high), text: 'Please talk to your doctor today. If you also have chest pain, breathlessness, a severe headache, or changes in sight or speech, call emergency services.', href: '#/markers/bioage/vascular' });
  }
  const bp = bpAverage([...live], i.today, 7);
  const bpPrev = bpAverage([...live], shift(i.today, -7), 7);
  if (bp && (bp.sys >= 140 || bp.dia >= 90)) {
    let since = i.today;
    for (let k = 1; k <= 12; k++) { const b = bpAverage([...live], shift(i.today, -7 * k), 7); if (!b || (b.sys < 140 && b.dia < 90)) break; since = shift(i.today, -7 * k); }
    items.push({ id: 'bp', level: 'staff', label: 'Blood pressure, 7-day average', value: `${bp.sys}/${bp.dia} mmHg`, range: 'under 140/90 mmHg (ESH 2023)', date: i.today, since, text: `Above the range, from ${bp.n} readings. ${PROF}`, href: '#/markers/bioage/vascular' });
  } else if (bp && bpPrev && (bpPrev.sys >= 140 || bpPrev.dia >= 90)) {
    back.push({ id: 'bp', label: 'Blood pressure, 7-day average', value: `${bp.sys}/${bp.dia} mmHg`, date: i.today });
  }

  // Resting pulse: the 7-day night heart rate
  const hr = dayValues(oneSource(series(live, 'hr_night', i.today), i.today));
  const p7 = avg7(hr, i.today, false);
  const lo = youth ? 50 : 40;
  if (p7 && (p7.v < lo || p7.v > 100)) {
    items.push({ id: 'pulse', level: 'staff', label: 'Resting pulse, 7-day', value: `${Math.round(p7.v)} bpm`, range: youth ? `${lo}–100 bpm under 18 (a design default)` : `${lo}–100 bpm (AHA; the lower line a design default for athletes)`, date: i.today, since: i.today, text: `${p7.v < lo ? 'Below' : 'Above'} the range. ${PROF}`, href: '#/today/readiness' });
  }

  // Weight and energy dropping together for 2 weeks (design default)
  const we = weightEnergyDrop(live, i.today);
  if (we) items.push({ id: 'weight_energy', level: 'staff', label: 'Weight and energy', value: youth ? '' : `weight ${we.pct.toFixed(1)}% in 2 weeks`, range: 'a weight drop of 2% or more with energy 1 below your usual (a design default)', date: i.today, since: i.today, text: 'Weight and energy have dropped together. Please talk to your staff or doctor.', href: '#/today/readiness' });

  // High stress or short sleep on most days for 2 weeks (design default: 8 of the last 14)
  const stress = dayValues(series(live, 'stress', i.today).filter((r) => r.source === 'self'));
  const sleep = dayValues(oneSource(series(live, 'sleep_duration', i.today), i.today));
  const in14 = (m: Map<string, number>) => [...m].filter(([d]) => daysBetween(d, i.today) <= 13).map(([, v]) => v);
  const hiStress = in14(stress).filter((v) => v >= 4).length;
  const nights = in14(sleep);
  const short = nights.filter((v) => v < (youth ? 8 : 7) * 3600).length;
  if (hiStress >= 8 || (nights.length >= 10 && short >= 8)) {
    items.push({ id: 'stress_sleep', level: 'staff', label: hiStress >= 8 ? 'Stress, 2 weeks' : 'Sleep, 2 weeks', value: hiStress >= 8 ? `4 or 5 on ${hiStress} of 14 days` : `under ${youth ? 8 : 7} h on ${short} of ${nights.length} nights`, range: 'most days for 2 weeks (a design default)', date: i.today, since: i.today, text: `This has lasted a while: talk to someone you trust or your staff. ${crisisLine(i.lang)}`, href: '#/today/talk' });
  }

  // Under 18: height each quarter, and fast growth
  if (youth) {
    const last = h[h.length - 1];
    if (!last || daysBetween(day(last), i.today) > 91) items.push({ id: 'height_due', level: 'watch', label: 'Height', value: last ? fmt('height', last.value) : '', range: 'measured each quarter under 18', date: last ? day(last) : i.today, since: last ? day(last) : i.today, text: last ? `Last measured ${formatDay(day(last))}. Measure it again so growth can be followed.` : 'Not measured yet. Under 18, height is checked each quarter.', href: '#/markers/profile' });
    const prev = [...h].reverse().find((r) => last && daysBetween(day(r), day(last)) >= 56);
    if (last && prev) {
      const perYear = ((last.value - prev.value) * 100) / (daysBetween(day(prev), day(last)) / 365.25);
      if (perYear >= 7) items.push({ id: 'growth', level: 'staff', label: 'Growth', value: `${((last.value - prev.value) * 100).toFixed(1)} cm in ${Math.round(daysBetween(day(prev), day(last)) / 7)} weeks`, range: 'under 7 cm a year (a design default)', date: day(last), since: day(last), text: 'Talk to your staff: training may need to change during a growth spurt.', href: '#/markers/profile' });
    }
  }

  const order: Record<WatchLevel, number> = { now: 0, staff: 1, watch: 2 };
  items.sort((a, b) => order[a.level] - order[b.level] || (a.since < b.since ? -1 : 1));
  return { items, back };
}
