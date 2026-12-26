/**
 * One source for each kind of data (design board 60, 1.10.0-alpha.21). Health Connect can hold the same kind of
 * data from several apps; the app takes each kind from one of them, so nothing is counted twice.
 *
 * - A phone that synced before this release keeps its rule: workouts, sleep and VO₂max from Polar Flow; body
 *   readings, the scale's heart rate and blood pressure from Withings ("legacy").
 * - A new phone starts on "most data": each kind takes the app that has sent the most of it, fixed once that app
 *   is known; an app that starts writing the same kind later is offered once.
 * - "Don't use" brings nothing of that kind in.
 * Which records each app writes varies; the mapping is Health Connect's own record shape, the same for every app.
 */

export const POLAR = 'fi.polar.polarflow';
export const WITHINGS = 'com.withings.wiscale2';
/** The import source of Health Connect's export ZIP (src/import/sources/hc-export-source.ts). */
export const HC_EXPORT_SOURCE = 'hcexport';
const DEVICE_SCALE = 3;

export type HcKind = 'workouts' | 'sleep' | 'heart' | 'body' | 'bp';

export interface KindInfo {
  id: HcKind;
  title: string;
  /** What one record counts as, for "26 workouts". */
  unit: [string, string];
  /** What it lets the app see (the science thread: why the data matters). */
  lets: string;
  /** What stays unknown without it. */
  without: string;
}

export const HC_KINDS: readonly KindInfo[] = [
  { id: 'workouts', title: 'Workouts', unit: ['workout', 'workouts'], lets: 'Training load, workout heart rate and VO₂max from a fitness test.', without: 'Without it, This week counts only sessions you log by hand.' },
  { id: 'sleep', title: 'Sleep', unit: ['night', 'nights'], lets: 'Sleep time, stages and regularity for recovery.', without: 'Without it, the sleep cards wait for your morning check-in.' },
  { id: 'heart', title: 'Heart rate from a scale', unit: ['reading', 'readings'], lets: 'The heart rate a scale measures with each weigh-in.', without: 'Resting and night heart rate come from your morning check-in for now.' },
  { id: 'body', title: 'Body: weight and composition', unit: ['reading', 'readings'], lets: 'Weight, fat, muscle and bone readings for body composition.', without: 'Without it, body composition waits for a typed reading or a DEXA scan.' },
  { id: 'bp', title: 'Blood pressure', unit: ['reading', 'readings'], lets: 'Blood pressure for the heart and blood vessels cards.', without: 'Without it, blood pressure stays unknown unless you type it in.' }
];

/** An app's package, "most" (the app with the most data, fixed once known) or "none" (don't use). */
export type HcPick = string;
export type HcChoice = Record<HcKind, HcPick>;

export const LEGACY: HcChoice = { workouts: POLAR, sleep: POLAR, heart: WITHINGS, body: WITHINGS, bp: WITHINGS };
export const MOST: HcChoice = { workouts: 'most', sleep: 'most', heart: 'most', body: 'most', bp: 'most' };

/** Stored under "hc.sources": the choice and where it came from. Offers are made only once it is not legacy. */
export interface HcSources {
  choice: HcChoice;
  from: 'legacy' | 'new' | 'chosen';
}

/** Records seen per kind and app since the first sync (stored under "hc.tally"). */
export type Tally = Partial<Record<HcKind, Record<string, number>>>;
/** Apps already offered for a kind (stored under "hc.offered"). */
export type Offered = Partial<Record<HcKind, string[]>>;

export function appName(origin: string): string {
  if (origin === POLAR) return 'Polar Flow';
  if (origin === WITHINGS) return 'Withings';
  if (origin.startsWith('com.fitbit.')) return 'Fitbit';
  if (origin.startsWith('com.android.healthconnect.phone')) return "the phone's own tracking";
  return origin;
}

/** Stored rows name their source by this: the two apps the import rules were checked with keep their short names. */
export function sourceId(origin: string): string {
  return origin === POLAR ? 'polar' : origin === WITHINGS ? 'withings' : origin;
}

interface RecLike {
  type?: unknown;
  origin?: unknown;
  method?: unknown;
  device?: { type?: number } | undefined;
  samples?: unknown[];
}

/** A Polar value with no device and an unknown recording method is a profile setting, not a measurement. */
export function isProfileValue(r: RecLike): boolean {
  return r.method === 0 && !r.device;
}

/** A heart-rate record that is one reading from a scale, as Withings writes with each weigh-in. */
export function isScaleReading(r: RecLike): boolean {
  return r.device?.type === DEVICE_SCALE && Array.isArray(r.samples) && r.samples.length === 1;
}

/** The kind a record counts under; null for records that only feed another kind (workout heart rate). */
export function kindOf(r: RecLike): HcKind | null {
  switch (r.type) {
    case 'ExerciseSession':
    case 'Vo2Max':
      return 'workouts';
    case 'SleepSession':
      return 'sleep';
    case 'HeartRate':
      return isScaleReading(r) ? 'heart' : null;
    case 'Weight':
    case 'BoneMass':
    case 'BodyWaterMass':
    case 'LeanBodyMass':
    case 'BodyFat':
    case 'BasalMetabolicRate':
      return 'body';
    case 'BloodPressure':
      return 'bp';
    default:
      return null;
  }
}

/** Adds a sync's records to the tally. Profile values (no device, unknown method) are not data and do not count. */
export function addToTally(t: Tally, records: readonly RecLike[]): Tally {
  const out: Tally = {};
  for (const k of Object.keys(t) as HcKind[]) out[k] = { ...t[k] };
  for (const r of records) {
    if (!r || typeof r.origin !== 'string') continue;
    const k = kindOf(r);
    if (!k || isProfileValue(r)) continue;
    const m = (out[k] ??= {});
    m[r.origin] = (m[r.origin] ?? 0) + 1;
  }
  return out;
}

/**
 * The tally after Health Connect's export: the export holds everything Health Connect has, so each app's count is
 * what the export holds of it, or what the tally had if that was more. A second export of the same data changes
 * nothing, where adding would count it twice.
 */
export function snapshotTally(t: Tally, records: readonly RecLike[]): Tally {
  const seen = addToTally({}, records);
  const out: Tally = {};
  for (const k of new Set([...Object.keys(t), ...Object.keys(seen)]) as Set<HcKind>) {
    const m: Record<string, number> = { ...t[k] };
    for (const [origin, n] of Object.entries(seen[k] ?? {})) m[origin] = Math.max(m[origin] ?? 0, n);
    out[k] = m;
  }
  return out;
}

/** The app with the most records of a kind; ties go to the app seen first. */
export function leader(t: Tally, k: HcKind): string | null {
  let best: string | null = null;
  let n = 0;
  for (const [origin, c] of Object.entries(t[k] ?? {})) if (c > n) { best = origin; n = c; }
  return best;
}

/** "Most data" becomes the leading app once a kind has data, so the source then stays put. */
export function pinMost(choice: HcChoice, t: Tally): HcChoice {
  const out = { ...choice };
  for (const k of Object.keys(out) as HcKind[]) {
    if (out[k] === 'most') {
      const l = leader(t, k);
      if (l) out[k] = l;
    }
  }
  return out;
}

/** The app each kind comes from for this sync: null brings that kind in from no app. */
export type Resolved = Record<HcKind, string | null>;

export function resolve(choice: HcChoice): Resolved {
  const out = {} as Resolved;
  for (const k of Object.keys(choice) as HcKind[]) out[k] = choice[k] === 'none' || choice[k] === 'most' ? null : choice[k]!;
  return out;
}

/** Apps that write a kind the chosen app does not, not offered before: each is offered once. */
export function offers(src: HcSources | null, t: Tally, offered: Offered): { kind: HcKind; origin: string; count: number }[] {
  if (!src || src.from === 'legacy') return [];
  const out: { kind: HcKind; origin: string; count: number }[] = [];
  for (const { id } of HC_KINDS) {
    const chosen = src.choice[id];
    if (!chosen || chosen === 'most') continue;
    for (const [origin, count] of Object.entries(t[id] ?? {})) {
      if (origin !== chosen && count > 0 && !(offered[id] ?? []).includes(origin)) out.push({ kind: id, origin, count });
    }
  }
  return out;
}

/** "26 workouts" */
export function countWords(k: HcKind, n: number): string {
  const u = HC_KINDS.find((x) => x.id === k)!.unit;
  return `${n.toLocaleString()} ${n === 1 ? u[0] : u[1]}`;
}
