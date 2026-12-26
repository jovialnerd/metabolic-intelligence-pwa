import type { SqliteFile, SqlValue } from '../sqlite';
import { localTime, type HcBase, type HcRecord } from './healthconnect';

/**
 * Health Connect's own export (Settings › Health Connect › Backup and restore › Scheduled export): a ZIP holding one
 * SQLite database, `health_connect_export.db`. This turns its tables into the records the Android app sends over
 * the bridge (src/import/sources/healthconnect.ts), so the same rules apply to both routes: one source for each
 * kind, Polar's profile values skipped, the record's id kept as `externalId`.
 *
 * Checked against a real export on 2026-12-15 (database version 28): one table per record type, times in epoch
 * milliseconds with the zone offset in seconds beside them, each row linked to the app and device that wrote it.
 * Units are Health Connect's own: mass in grams, energy in calories, power in watts, length in metres.
 *
 * What the Android app worked out on the phone is worked out here from the same rows, by the same rules:
 * - a workout's heart-rate average and maximum, active and total calories and distance, from the app that wrote
 *   the workout, over the workout's window (Health Connect's aggregate call there);
 * - its heart-rate curve, the mean of each 5-second slot (HrCurve.kt there, hrCurve() in healthconnect.ts).
 * Health Connect's aggregate may round differently, so these totals can differ from a synced workout's by a beat
 * or a calorie: the import says so (`totalsWorkedOut`), and the pipeline does not count that as a change.
 *
 * Not read: steps (1.10.0-alpha.51: the app's own sync does not bring them, so the export does not either), routes
 * (GPS), speed, all-day calories and distance outside workouts, and record types the app does not use.
 */

export const HC_EXPORT_DB = 'health_connect_export.db';

/** 1 W = 86 400 J a day; Health Connect's calorie is the thermochemical one, 4.184 J. */
const KCAL_PER_DAY_PER_WATT = 86_400 / 4184;

/** At most this many 5-second slots per curve (the web app's limit, about 28 hours). */
const MAX_SLOTS = 20_000;
const STEP_MS = 5000;

type Session = Extract<HcRecord, { type: 'ExerciseSession' }>;
/** A value as a scan hands it over (a column past the row's end reads as undefined in a destructuring). */
type V = SqlValue | undefined;

interface Acc {
  rec: Session;
  app: number;
  from: number;
  to: number;
  hrSum: number;
  hrN: number;
  hrMax: number;
  slotSum?: Float64Array;
  slotN?: Uint16Array;
  active?: number;
  total?: number;
  dist?: number;
}

interface HrRec {
  rowid: number;
  base: HcBase;
  from: number;
  to: number;
  offset: string;
  accs: Acc[];
  n: number;
  t0: number;
  b0: number;
}

const num = (v: V): number | null => (typeof v === 'number' ? v : null);
const pad = (n: number) => String(n).padStart(2, '0');

/** Health Connect's record id: its 16 bytes as the usual UUID text, as `metadata.id` gives it. */
export function uuidText(v: V): string | null {
  if (!(v instanceof Uint8Array) || v.length !== 16) return null;
  const h = Array.from(v, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The record's offset as the Android app wrote it: "+00:00" for UTC, else ±HH:MM. A record without one takes the
 * phone's offset at that moment (here: this browser's), as the Android app did.
 */
export function offsetText(seconds: V, at: number): string {
  let s = typeof seconds === 'number' ? seconds : -new Date(at).getTimezoneOffset() * 60;
  if (s === 0) return '+00:00';
  const sign = s < 0 ? '-' : '+';
  s = Math.abs(s);
  return `${sign}${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}`;
}

const iso = (ms: number) => new Date(ms).toISOString();

export interface HcExportRead {
  records: HcRecord[];
  /** Rows of the tables read, for the Check step. */
  rows: number;
}

/** The record types read, in order, for progress. */
const STEPS = ['apps', 'workouts', 'calories and distance', 'heart rate', 'sleep', 'body', 'blood pressure', 'VO₂max'] as const;

export function readHcExport(f: SqliteFile, opts: { sessionsSince?: string; onStep?: (done: number, total: number) => void } = {}): HcExportRead {
  const records: HcRecord[] = [];
  let rows = 0;
  let step = 0;
  const next = () => opts.onStep?.(++step, STEPS.length);
  opts.onStep?.(0, STEPS.length);

  // Apps and devices the rows point to.
  const apps = new Map<number, string>();
  rows += f.scan('application_info_table', ['row_id', 'package_name'], ([id, pkg]) => {
    if (typeof id === 'number' && typeof pkg === 'string') apps.set(id, pkg);
  });
  const devices = new Map<number, HcBase['device']>();
  rows += f.scan('device_info_table', ['row_id', 'manufacturer', 'model', 'device_type'], ([id, maker, model, type]) => {
    if (typeof id !== 'number') return;
    // A row with nothing in it stands for "no device": the Android app received none for such records.
    if (maker == null && model == null && !type) return;
    devices.set(id, { type: num(type) ?? 0, ...(typeof maker === 'string' ? { maker } : {}), ...(typeof model === 'string' ? { model } : {}) });
  });
  next();

  /** The metadata every record carries; null when its id or app cannot be read. */
  const meta = (uuid: V, app: V, device: V, method: V, modified: V): HcBase | null => {
    const id = uuidText(uuid);
    const origin = typeof app === 'number' ? apps.get(app) : undefined;
    if (!id || !origin) return null;
    const d = typeof device === 'number' ? devices.get(device) : undefined;
    return { id, origin, method: num(method) ?? 0, ...(typeof modified === 'number' ? { modified: iso(modified) } : {}), ...(d ? { device: d } : {}) };
  };
  const META = ['uuid', 'app_info_id', 'device_info_id', 'recording_method', 'last_modified_time'];

  // Workouts. Their totals and curves are filled in from the tables below.
  const byApp = new Map<number, Acc[]>();
  rows += f.scan('exercise_session_record_table', [...META, 'start_time', 'start_zone_offset', 'end_time', 'exercise_type', 'title'], (r) => {
    const b = meta(r[0]!, r[1]!, r[2]!, r[3]!, r[4]!);
    const from = num(r[5]!);
    const to = num(r[7]!);
    if (!b || from === null || to === null) return;
    const offset = offsetText(r[6]!, from);
    if (opts.sessionsSince && (localTime(iso(from), offset) ?? '').slice(0, 10) < opts.sessionsSince) return;
    const rec: Session = { ...b, type: 'ExerciseSession', start: iso(from), end: iso(to), offset, exerciseType: num(r[8]!) ?? 0, ...(typeof r[9] === 'string' ? { title: r[9] } : {}) };
    records.push(rec);
    const app = r[1] as number;
    const list = byApp.get(app) ?? [];
    list.push({ rec, app, from, to, hrSum: 0, hrN: 0, hrMax: 0 });
    byApp.set(app, list);
  });
  next();

  /** Workouts of the same app whose window meets [a, b] (an instant when a = b). */
  const overlapping = (app: V, a: number, b: number): Acc[] => {
    const list = typeof app === 'number' ? byApp.get(app) : undefined;
    if (!list) return [];
    return a === b ? list.filter((s) => a >= s.from && a < s.to) : list.filter((s) => a < s.to && b > s.from);
  };

  // Calories and distance: each row's share that falls inside a workout (a row across the edge counts in part).
  const intervalTotal = (table: string, column: string, add: (s: Acc, v: number) => void) => {
    rows += f.scan(table, ['app_info_id', 'start_time', 'end_time', column], ([app, a, b, v]) => {
      if (typeof a !== 'number' || typeof b !== 'number' || typeof v !== 'number') return;
      for (const s of overlapping(app, a, b)) {
        const share = b > a ? (Math.min(b, s.to) - Math.max(a, s.from)) / (b - a) : 1;
        if (share > 0) add(s, v * share);
      }
    });
  };
  intervalTotal('active_calories_burned_record_table', 'energy', (s, v) => (s.active = (s.active ?? 0) + v / 1000));
  intervalTotal('total_calories_burned_record_table', 'energy', (s, v) => (s.total = (s.total ?? 0) + v / 1000));
  intervalTotal('distance_record_table', 'distance', (s, v) => (s.dist = (s.dist ?? 0) + v));
  next();

  // Heart rate: each record's samples feed the workouts it falls in; a record of one sample (a scale's reading)
  // goes on as it is.
  const hr = new Map<number, HrRec>();
  rows += f.scan('heart_rate_record_table', ['row_id', ...META, 'start_time', 'start_zone_offset', 'end_time'], (r) => {
    const b = meta(r[1]!, r[2]!, r[3]!, r[4]!, r[5]!);
    const from = num(r[6]!);
    const to = num(r[8]!);
    if (!b || from === null || to === null || typeof r[0] !== 'number') return;
    hr.set(r[0], { rowid: r[0], base: b, from, to, offset: offsetText(r[7]!, from), accs: overlapping(r[2]!, from, to), n: 0, t0: 0, b0: 0 });
  });
  let lastParent: V = null;
  let cur: HrRec | undefined;
  rows += f.scan('heart_rate_record_series_table', ['parent_key', 'beats_per_minute', 'epoch_millis'], ([p, bpm, t]) => {
    if (p !== lastParent) {
      lastParent = p;
      cur = typeof p === 'number' ? hr.get(p) : undefined;
    }
    if (!cur || typeof bpm !== 'number' || typeof t !== 'number') return;
    if (++cur.n === 1) {
      cur.t0 = t;
      cur.b0 = bpm;
    }
    for (const s of cur.accs) {
      if (t < s.from || t >= s.to) continue;
      s.hrSum += bpm;
      s.hrN++;
      if (bpm > s.hrMax) s.hrMax = bpm;
      if (bpm <= 0 || bpm > 250) continue;
      if (!s.slotSum) {
        const n = Math.ceil((s.to - s.from) / STEP_MS);
        if (n > MAX_SLOTS) continue;
        s.slotSum = new Float64Array(n);
        s.slotN = new Uint16Array(n);
      }
      const i = Math.floor((t - s.from) / STEP_MS);
      s.slotSum[i]! += bpm;
      s.slotN![i]!++;
    }
  });
  for (const h of hr.values()) {
    if (h.n !== 1) continue;
    records.push({ ...h.base, type: 'HeartRate', start: iso(h.from), end: iso(h.to), offset: h.offset, samples: [{ time: iso(h.t0), bpm: h.b0 }] });
  }
  for (const list of byApp.values()) {
    for (const s of list) {
      if (s.hrN) {
        s.rec.hrAvg = s.hrSum / s.hrN;
        s.rec.hrMax = s.hrMax;
      }
      if (s.active !== undefined) s.rec.activeKcal = s.active;
      if (s.total !== undefined) s.rec.totalKcal = s.total;
      if (s.dist !== undefined) s.rec.distanceM = s.dist;
      if (s.slotSum && s.slotN) {
        const bpm = Array.from(s.slotSum, (v, i) => (s.slotN![i] ? Math.round(v / s.slotN![i]!) : 0));
        // Too few samples (under a tenth of the slots) gives no curve, as on the phone.
        if (bpm.filter((v) => v > 0).length * 10 >= bpm.length) s.rec.hrCurve = { step: STEP_MS / 1000, bpm };
      }
    }
  }
  next();

  // Sleep, with its stages.
  const stages = new Map<number, { start: string; end: string; stage: number }[]>();
  rows += f.scan('sleep_stages_table', ['parent_key', 'stage_start_time', 'stage_end_time', 'stage_type'], ([p, a, b, t]) => {
    if (typeof p !== 'number' || typeof a !== 'number' || typeof b !== 'number') return;
    const list = stages.get(p) ?? [];
    list.push({ start: iso(a), end: iso(b), stage: num(t) ?? 0 });
    stages.set(p, list);
  });
  rows += f.scan('sleep_session_record_table', ['row_id', ...META, 'start_time', 'start_zone_offset', 'end_time'], (r) => {
    const b = meta(r[1]!, r[2]!, r[3]!, r[4]!, r[5]!);
    const from = num(r[6]!);
    const to = num(r[8]!);
    if (!b || from === null || to === null) return;
    const list = (typeof r[0] === 'number' ? stages.get(r[0]) : undefined) ?? [];
    list.sort((x, y) => (x.start < y.start ? -1 : x.start > y.start ? 1 : 0));
    records.push({ ...b, type: 'SleepSession', start: iso(from), end: iso(to), offset: offsetText(r[7]!, from), stages: list });
  });
  next();

  /** Readings taken at one moment. */
  const instant = (table: string, columns: string[], make: (b: HcBase & { time: string; offset: string }, v: V[]) => HcRecord | null) => {
    rows += f.scan(table, [...META, 'time', 'zone_offset', ...columns], (r) => {
      const b = meta(r[0]!, r[1]!, r[2]!, r[3]!, r[4]!);
      const t = num(r[5]!);
      if (!b || t === null) return;
      const rec = make({ ...b, time: iso(t), offset: offsetText(r[6]!, t) }, r.slice(7));
      if (rec) records.push(rec);
    });
  };
  const mass = (type: 'Weight' | 'BoneMass' | 'BodyWaterMass' | 'LeanBodyMass') => (b: HcBase & { time: string; offset: string }, [g]: V[]) => (typeof g === 'number' ? { ...b, type, kg: g / 1000 } : null);
  instant('weight_record_table', ['weight'], mass('Weight'));
  instant('bone_mass_record_table', ['mass'], mass('BoneMass'));
  instant('body_water_mass_record_table', ['body_water_mass'], mass('BodyWaterMass'));
  instant('lean_body_mass_record_table', ['mass'], mass('LeanBodyMass'));
  instant('body_fat_record_table', ['percentage'], (b, [p]) => (typeof p === 'number' ? { ...b, type: 'BodyFat', percent: p } : null));
  instant('basal_metabolic_rate_record_table', ['basal_metabolic_rate'], (b, [w]) => (typeof w === 'number' ? { ...b, type: 'BasalMetabolicRate', kcalPerDay: w * KCAL_PER_DAY_PER_WATT } : null));
  next();
  instant('blood_pressure_record_table', ['systolic', 'diastolic'], (b, [s, d]) => (typeof s === 'number' && typeof d === 'number' ? { ...b, type: 'BloodPressure', systolic: s, diastolic: d } : null));
  next();
  instant('vo2_max_record_table', ['vo2_milliliters_per_minute_kilogram', 'measurement_method'], (b, [v, m]) => (typeof v === 'number' ? { ...b, type: 'Vo2Max', value: v, measurementMethod: num(m) ?? 0 } : null));
  next();
  return { records, rows };
}
