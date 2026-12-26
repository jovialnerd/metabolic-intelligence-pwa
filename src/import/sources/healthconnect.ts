import { inRange, metric } from '../../metrics/registry';
import { appName, HC_KINDS, isProfileValue, isScaleReading, LEGACY, POLAR, resolve, sourceId, type HcKind, type Resolved } from './hc-choice';
import { minutesFromNight } from '../../markers/dates';
import type { SleepStage } from '../../data/db';
import type { Observation, ParsedImport, SessionRecord, SkippedPart, SleepStages, WorkoutHr } from '../types';

/**
 * Health Connect records, as the Android app sends them over the bridge (protocol v2), turned into
 * the same import shape a file produces. Each kind of data comes from one app (src/import/sources/hc-choice.ts);
 * without a choice, the rules checked on the phone on 2026-12-11 apply (Health Connect data dictionary):
 * - workouts and sleep from Polar Flow; body scans and blood pressure from Withings;
 * - Polar profile values (no device, recording method 0), Fitbit and the phone's own tracking are skipped;
 * - each row keeps the writing app as its source and Health Connect's record id as `externalId`;
 * - steps are not used (1.10.0-alpha.51): distance, or the peak heart rate, of each workout stands in for them.
 * The adapter only maps: it reads no database, so it is tested on its own.
 */

/** What every record carries. Times are UTC instants (ISO 8601); offsets are ±HH:MM. */
export interface HcBase {
  /** Health Connect's record id (metadata.id). */
  id: string;
  /** Package of the app that wrote it (metadata.dataOrigin.packageName). */
  origin: string;
  /** metadata.recordingMethod: 0 unknown, 1 actively recorded, 2 automatically recorded, 3 manual entry. */
  method: number;
  /** metadata.lastModifiedTime. */
  modified?: string;
  /** metadata.device: type 1 watch, 2 phone, 3 scale (Device.TYPE_*). */
  device?: { type: number; maker?: string; model?: string };
}

export type HcRecord = HcBase &
  (
    | {
        type: 'ExerciseSession';
        start: string;
        end: string;
        offset: string;
        exerciseType: number;
        title?: string;
        /** Totals Health Connect worked out over the workout's window, from the same app. */
        hrAvg?: number;
        hrMax?: number;
        activeKcal?: number;
        totalKcal?: number;
        distanceM?: number;
        /** The heart-rate curve the Android app (1.0.3 on) works out on the phone: mean bpm per `step` seconds, 0 for none. */
        hrCurve?: { step: number; bpm: number[] };
      }
    | { type: 'SleepSession'; start: string; end: string; offset: string; stages: { start: string; end: string; stage: number }[] }
    | { type: 'Weight' | 'BoneMass' | 'BodyWaterMass' | 'LeanBodyMass'; time: string; offset: string; kg: number }
    | { type: 'BodyFat'; time: string; offset: string; percent: number }
    | { type: 'BasalMetabolicRate'; time: string; offset: string; kcalPerDay: number }
    | { type: 'HeartRate'; start: string; end: string; offset: string; samples: { time: string; bpm: number }[] }
    | { type: 'BloodPressure'; time: string; offset: string; systolic: number; diastolic: number }
    | { type: 'Vo2Max'; time: string; offset: string; value: number; measurementMethod: number }
    /** Steps over an interval: not used (1.10.0-alpha.51); the type stays so a record of it is named when skipped. */
    | { type: 'Steps'; start: string; end: string; offset: string; endOffset?: string; count: number }
  );

/** One sync: the records that are new or changed since the last one, and the ids deleted since. */
export interface HcSync {
  records: HcRecord[];
  deletedIds: string[];
}

export const HC_SOURCE = 'health-connect';


/** Sleep stage codes (SleepSessionRecord.STAGE_TYPE_*). */
const STAGE = { unknown: 0, awake: 1, sleeping: 2, outOfBed: 3, light: 4, deep: 5, rem: 6, awakeInBed: 7 } as const;
/** The stage letters a night's timeline keeps; unknown and out of bed are left out. */
const STAGE_CODE: Record<number, SleepStage> = { [STAGE.light]: 'l', [STAGE.deep]: 'd', [STAGE.rem]: 'r', [STAGE.sleeping]: 's', [STAGE.awake]: 'w', [STAGE.awakeInBed]: 'w' };

const originName = appName;

function offsetMinutes(off: string): number | null {
  if (off === 'Z') return 0;
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(off);
  if (!m) return null;
  const v = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === '-' ? -v : v;
}

/** Local wall-clock time of an instant at an offset: "YYYY-MM-DDTHH:MM:SS". */
export function localTime(instant: string, off: string): string | null {
  const t = Date.parse(instant);
  const mins = offsetMinutes(off);
  if (Number.isNaN(t) || mins === null) return null;
  return new Date(t + mins * 60_000).toISOString().slice(0, 19);
}

function normOffset(off: string): string {
  return off === 'Z' ? '+00:00' : off;
}

function round(metricId: string, v: number): number {
  return Number(v.toFixed(metric(metricId).decimals));
}


function deviceName(r: HcBase): string | undefined {
  const d = r.device;
  if (!d) return undefined;
  const name = [d.maker, d.model].filter(Boolean).join(' ');
  return name || undefined;
}

class Skips {
  private parts = new Map<string, SkippedPart>();
  add(what: string, why: string): void {
    const k = `${what}|${why}`;
    const p = this.parts.get(k);
    if (p) p.count++;
    else this.parts.set(k, { what, count: 1, why });
  }
  list(): SkippedPart[] {
    return [...this.parts.values()].map((p) => ({ ...p, what: `${p.count} ${p.what}` }));
  }
}

const BODY: Record<'Weight' | 'BoneMass' | 'BodyWaterMass' | 'LeanBodyMass', string> = {
  Weight: 'weight',
  BoneMass: 'bone_mass',
  BodyWaterMass: 'body_water',
  LeanBodyMass: 'fat_free_mass'
};

/** The date a night is filed under: the local date it ended (the morning you woke), as Polar files it (checked against the 9 Dec 2026 account export: `night` is the local date of sleepEnd, also for nights that began before midnight). */
export function nightDate(end: string, off: string): string | null {
  return localTime(end, off)?.slice(0, 10) ?? null;
}

const LEGACY_RESOLVED = resolve(LEGACY);

/** "workouts come from Polar Flow only", or that the kind is not used. */
function onlyFrom(k: HcKind, app: string | null, what: string): string {
  return app ? `${what} ${k === 'sleep' || k === 'bp' ? 'comes' : 'come'} from ${appName(app)} only` : `you chose not to bring in ${HC_KINDS.find((x) => x.id === k)!.title.toLowerCase()}`;
}

export function parseHealthConnect(sync: HcSync, label = 'Health Connect sync', from: Resolved = LEGACY_RESOLVED): ParsedImport {
  const observations: Observation[] = [];
  const sessions: SessionRecord[] = [];
  // The workout app's heart-rate samples, cut into each of its workouts' curve once every record is read.
  const polarHr: { t: number; bpm: number }[] = [];
  const polarWorkouts: { key: string; start: string; from: number; to: number }[] = [];
  const polarHrSpans: [number, number][] = [];
  const curves: WorkoutHr[] = [];
  const skips = new Skips();
  const warnings: string[] = [];
  let read = 0;
  // Longest night per date: a nap the same day would otherwise overwrite it.
  const nights = new Map<string, { secs: number; obs: Observation[]; stages: SleepStages | null }>();

  /** Adds one reading; false when its time cannot be read. */
  const obs = (r: HcBase & { time: string; offset: string }, source: string, metricId: string, value: number, original: { value: number; unit: string }): boolean => {
    const date = localTime(r.time, r.offset);
    if (!date) {
      skips.add('records', 'their time could not be read');
      return false;
    }
    const m = metric(metricId);
    observations.push({
      metric: metricId,
      date,
      value: round(metricId, value),
      unit: m.unit,
      originalValue: original.value,
      originalUnit: original.unit,
      source,
      tier: 'F',
      ...(m.estimate ? { estimate: true } : {}),
      externalId: `hc:${r.id}`
    });
    return true;
  };

  for (const r of sync.records) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || typeof r.origin !== 'string') {
      skips.add('records', 'they could not be read');
      continue;
    }
    try {
      readOne(r);
    } catch {
      skips.add('records', 'they could not be read');
    }
  }

  function readOne(r: HcRecord): void {
    const name = originName(r.origin);
    switch (r.type) {
      case 'ExerciseSession': {
        if (r.origin !== from.workouts) {
          skips.add(`workouts from ${name}`, onlyFrom('workouts', from.workouts, 'workouts'));
          break;
        }
        const start = localTime(r.start, r.offset);
        const end = localTime(r.end, r.offset);
        if (!start || !end) {
          skips.add('workouts', 'their time could not be read');
          break;
        }
        const off = normOffset(r.offset);
        const minutes = (Date.parse(r.end) - Date.parse(r.start)) / 60_000;
        const kcal = r.activeKcal ?? r.totalKcal;
        const s: SessionRecord = {
          source: sourceId(r.origin),
          start: start + off,
          end: end + off,
          // Health Connect has no beach-volleyball type (it arrives as 78, Volleyball): Polar's title names the sport.
          kind: `${r.origin === POLAR ? 'polar' : 'hc'}:${r.title?.trim() || `type ${r.exerciseType}`}`,
          durationMin: Math.round(minutes),
          externalId: `hc:${r.id}`
        };
        if (kcal !== undefined) {
          s.kcal = Math.round(kcal);
          s.kcalKind = r.activeKcal !== undefined ? 'active' : 'total';
          if (r.activeKcal !== undefined && r.totalKcal !== undefined) s.kcalTotal = Math.round(r.totalKcal);
        }
        if (r.hrAvg !== undefined) s.hrAvg = Math.round(r.hrAvg);
        if (r.hrMax !== undefined) s.hrMax = Math.round(r.hrMax);
        if (r.distanceM !== undefined && r.distanceM > 0) s.distanceM = Math.round(r.distanceM);
        const dev = deviceName(r);
        if (dev) s.device = dev;
        sessions.push(s);
        const c = r.hrCurve;
        if (c && Number.isInteger(c.step) && c.step >= 1 && c.step <= 60 && Array.isArray(c.bpm) && c.bpm.length <= 20_000 && c.bpm.every((b) => Number.isFinite(b) && b >= 0 && b <= 250)) {
          if (c.bpm.some((b) => b > 0)) curves.push({ key: s.externalId!, start: s.start, step: c.step, bpm: c.bpm.map((b) => Math.round(b)) });
        } else polarWorkouts.push({ key: s.externalId!, start: s.start, from: Date.parse(r.start), to: Date.parse(r.end) });
        read++;
        break;
      }
      case 'SleepSession': {
        if (r.origin !== from.sleep) {
          skips.add(`nights from ${name}`, onlyFrom('sleep', from.sleep, 'sleep'));
          break;
        }
        const date = nightDate(r.end, r.offset);
        if (!date) {
          skips.add('nights', 'their time could not be read');
          break;
        }
        if (!r.stages.length) {
          skips.add('nights', 'they have no sleep stages');
          break;
        }
        const secs = { light: 0, deep: 0, rem: 0, sleeping: 0, wake: 0 };
        for (const g of r.stages) {
          const d = (Date.parse(g.end) - Date.parse(g.start)) / 1000;
          if (!(d > 0)) continue;
          if (g.stage === STAGE.light) secs.light += d;
          else if (g.stage === STAGE.deep) secs.deep += d;
          else if (g.stage === STAGE.rem) secs.rem += d;
          else if (g.stage === STAGE.sleeping) secs.sleeping += d;
          else if (g.stage === STAGE.awake || g.stage === STAGE.awakeInBed) secs.wake += d;
          // unknown (0) and out of bed (3) count for nothing
        }
        // Time asleep = light + deep + REM (and sleep of no known stage): what Polar's export calls asleep.
        const asleep = secs.light + secs.deep + secs.rem + secs.sleeping;
        const base = { date, unit: 's', source: sourceId(r.origin), tier: 'F' as const, externalId: `hc:${r.id}` };
        const list: Observation[] = [
          { ...base, metric: 'sleep_duration', value: Math.round(asleep) },
          { ...base, metric: 'sleep_light', value: Math.round(secs.light) },
          { ...base, metric: 'sleep_deep', value: Math.round(secs.deep) },
          { ...base, metric: 'sleep_rem', value: Math.round(secs.rem) },
          { ...base, metric: 'sleep_wake', value: Math.round(secs.wake) }
        ];
        // Bedtime and wake time, as minutes from midnight of the night's date (for the sleep regularity card).
        for (const [metricId, at] of [['sleep_start', r.start], ['sleep_end', r.end]] as const) {
          const local = localTime(at, r.offset);
          const min = local ? minutesFromNight(local, date) : null;
          if (min !== null && inRange(metricId, min)) list.push({ ...base, unit: 'min', metric: metricId, value: min });
        }
        // When each stage was, for the day strip (1.10.0-alpha.50).
        const t0 = Date.parse(r.start);
        const segs: [number, number, SleepStage][] = [];
        for (const g of r.stages) {
          const code = STAGE_CODE[g.stage];
          const a = Math.round((Date.parse(g.start) - t0) / 1000);
          const b = Math.round((Date.parse(g.end) - t0) / 1000);
          if (code && Number.isFinite(a) && Number.isFinite(b) && b > a) segs.push([Math.max(0, a), b, code]);
        }
        const startLocal = localTime(r.start, r.offset);
        const stages = segs.length && startLocal ? { key: `hc:${r.id}`, date, start: startLocal + normOffset(r.offset), segs } : null;
        const prev = nights.get(date);
        if (prev && prev.secs >= asleep) skips.add('shorter sleeps', 'a longer sleep ends the same day; naps are not stored');
        else {
          if (prev) skips.add('shorter sleeps', 'a longer sleep ends the same day; naps are not stored');
          nights.set(date, { secs: asleep, obs: list, stages });
        }
        read++;
        break;
      }
      case 'Weight':
      case 'BoneMass':
      case 'BodyWaterMass':
      case 'LeanBodyMass': {
        if (r.origin === POLAR && isProfileValue(r)) {
          skips.add(`body readings from ${name}`, "Polar's are profile settings");
          break;
        }
        if (r.origin !== from.body) {
          skips.add(`body readings from ${name}`, onlyFrom('body', from.body, 'body scans'));
          break;
        }
        if (obs(r, sourceId(r.origin), BODY[r.type], r.kg, { value: r.kg, unit: 'kg' })) read++;
        break;
      }
      case 'BodyFat':
        if (r.origin !== from.body) skips.add(`body readings from ${name}`, onlyFrom('body', from.body, 'body scans'));
        else if (obs(r, sourceId(r.origin), 'fat_pct', r.percent, { value: r.percent, unit: '%' })) read++;
        break;
      case 'BasalMetabolicRate':
        if (r.origin !== from.body) skips.add(`body readings from ${name}`, onlyFrom('body', from.body, 'body scans'));
        else if (obs(r, sourceId(r.origin), 'bmr', r.kcalPerDay, { value: r.kcalPerDay, unit: 'kcal/d' })) read++;
        break;
      case 'HeartRate': {
        // Workout heart rate arrives as each workout's average and maximum; only the scale's spot reading is stored.
        if (r.origin === from.heart && isScaleReading(r)) {
          const sample = r.samples[0]!;
          if (obs({ ...r, time: sample.time, offset: r.offset }, sourceId(r.origin), 'hr_scale', sample.bpm, { value: sample.bpm, unit: 'bpm' })) read++;
        } else if (r.origin === from.workouts) {
          polarHrSpans.push([Date.parse(r.start), Date.parse(r.end)]);
          for (const x of r.samples) {
            const t = Date.parse(x.time);
            if (Number.isFinite(t) && x.bpm > 0) polarHr.push({ t, bpm: x.bpm });
          }
        }
        else skips.add(`heart-rate records from ${name}`, from.heart ? `only the ${appName(from.heart)} scale’s reading is stored` : 'you chose not to bring in heart rate from a scale');
        break;
      }
      case 'BloodPressure':
        if (r.origin !== from.bp) skips.add(`blood-pressure readings from ${name}`, onlyFrom('bp', from.bp, 'blood pressure'));
        else if (obs(r, sourceId(r.origin), 'bp_systolic', r.systolic, { value: r.systolic, unit: 'mmHg' })) {
          obs(r, sourceId(r.origin), 'bp_diastolic', r.diastolic, { value: r.diastolic, unit: 'mmHg' });
          read++;
        }
        break;
      case 'Steps':
        skips.add('step records', 'steps are not used: each workout’s distance or peak heart rate is');
        break;
      case 'Vo2Max':
        if (r.origin !== from.workouts) skips.add(`VO2max values from ${name}`, from.workouts ? `VO2max comes from a ${appName(from.workouts).replace(/ Flow$/, '')} fitness test only` : 'you chose not to bring in workouts');
        else if (isProfileValue(r)) skips.add(`VO2max values from ${name}`, 'they are profile settings, not a fitness test');
        else if (obs(r, sourceId(r.origin), 'vo2max_fitness_test', r.value, { value: r.value, unit: 'mL/kg/min' })) read++;
        break;
      default: {
        const t = (r as { type?: unknown }).type;
        skips.add('records', `type ${String(t)} is not used by the app`);
      }
    }
  }
  for (const n of nights.values()) observations.push(...n.obs);
  const sleepStages = [...nights.values()].map((n) => n.stages).filter((x): x is SleepStages => x !== null);
  const workoutHr = [...curves, ...polarWorkouts.map((w) => hrCurve(w, polarHr)).filter((c): c is WorkoutHr => c !== null)];
  for (const [a, b] of polarHrSpans) {
    if (!polarWorkouts.some((w) => a < w.to && b >= w.from)) skips.add(`heart-rate records from ${originName(from.workouts ?? POLAR)}`, 'only the heart rate during a workout is kept, as its curve');
  }

  return {
    source: HC_SOURCE,
    sourceLabel: 'Health Connect',
    fileName: label,
    rowsRead: read,
    observations,
    sessions,
    ...(workoutHr.length ? { workoutHr } : {}),
    ...(sleepStages.length ? { sleepStages } : {}),
    removals: sync.deletedIds.map((id) => `hc:${id}`),
    skipped: skips.list(),
    warnings
  };
}

/** Seconds per slot of a stored heart-rate curve: 2 hours make 1,440 numbers. */
export const HR_STEP = 5;

/**
 * A workout's curve from Polar's samples inside its window: the mean of each 5-second slot, 0 where there is none.
 * Too few samples (under a tenth of the slots) gives no curve, so a stray reading is not drawn as a workout.
 */
export function hrCurve(w: { key: string; start: string; from: number; to: number }, samples: { t: number; bpm: number }[]): WorkoutHr | null {
  const n = Math.ceil((w.to - w.from) / (HR_STEP * 1000));
  if (!(n > 0)) return null;
  const sum = new Float64Array(n), cnt = new Uint16Array(n);
  for (const x of samples) {
    if (x.t < w.from || x.t >= w.to) continue;
    const i = Math.floor((x.t - w.from) / (HR_STEP * 1000));
    sum[i]! += x.bpm;
    cnt[i]!++;
  }
  const bpm = Array.from(sum, (v, i) => (cnt[i] ? Math.round(v / cnt[i]!) : 0));
  return bpm.filter((v) => v > 0).length * 10 < n ? null : { key: w.key, start: w.start, step: HR_STEP, bpm };
}
