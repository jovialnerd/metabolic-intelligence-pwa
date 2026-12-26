import { inRange, metric } from '../../metrics/registry';
import { minutesFromNight } from '../../markers/dates';
import { basename, type FileSource, type Observation, type ParsedImport, type SessionRecord, type SkippedPart, type SourceAdapter, type SourceSummary } from '../types';

/**
 * Polar account export (account.polar.com › Download your data): a ZIP of JSON files.
 * Layout confirmed against a real export (Dec 2026, exportVersion 2.7). Read:
 * - nightly_recovery_*.json: Nightly Recharge, one record per night;
 * - sleep_result_*.json and sleep_score_*.json: sleep time, stages, efficiency, score;
 * - fitness-test, orthostatic-test and jump-test results;
 * - training-session_*.json: one workout per file (summary only; samples and routes are not kept).
 * Left out: minute-level activity, 24/7 heart rate, beat-to-beat (PPI) samples, the raw
 * Nightly Recharge curves and account settings. Only the entries read are unpacked.
 *
 * Field names in nightly_recovery differ from Polar's AccessLink API; the mapping follows
 * the value ranges in the file: ansStatus −10…+10 is the ANS charge, recoveryIndicator 1–6
 * is the Nightly Recharge status.
 */

const SOURCE = 'polar';
const TIER = 'F' as const;

const RE = {
  nightly: /^nightly_recovery_\d+-.*\.json$/,
  sleepResult: /^sleep_result_.*\.json$/,
  sleepScore: /^sleep_score_.*\.json$/,
  fitness: /^fitness-test-results-.*\.json$/,
  ortho: /^orthostatic-test-result-.*\.json$/,
  jump: /^jump-test-result-.*\.json$/,
  session: /^training-session_(\d{4}-\d{2}-\d{2})T.*\.json$/,
  activity: /^activity-\d{4}-\d{2}-\d{2}-.*\.json$/,
  ohr: /^247ohr_.*\.json$/,
  ppi: /^ppi_samples_.*\.json$/,
  blob: /^nightly_recovery_blob_.*\.json$/,
  sleepWake: /^sleep_wake_.*\.json$/
};

const SKIP: [RegExp, string][] = [
  [RE.activity, 'daily activity (steps, MET minutes): not imported yet'],
  [RE.ohr, '24/7 heart rate samples'],
  [RE.ppi, 'beat-to-beat (PPI) samples'],
  [RE.blob, 'raw Nightly Recharge HRV and breathing curves'],
  [RE.sleepWake, 'sleep/wake state changes (the sleep results are read instead)']
];

const G = 9.81;

type Json = Record<string, unknown>;

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function get(o: unknown, path: string): unknown {
  let cur: unknown = o;
  for (const k of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Json)[k];
  }
  return cur;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "2022-05-17T09:14:31.000" → "2022-05-17T09:14:31" (local time, as written). */
export function polarLocal(s: unknown): string | null {
  const t = typeof s === 'string' ? s.replace(/\.\d+$/, '') : '';
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(t) ? t : null;
}

export function offsetString(minutes: number | undefined): string {
  if (minutes === undefined) return '';
  const sign = minutes < 0 ? '-' : '+';
  const a = Math.abs(minutes);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

/** ISO 8601 time duration ("PT7H36M", "PT9M30S") in seconds; undefined if not of that form. */
export function isoSeconds(s: unknown): number | undefined {
  if (typeof s !== 'string') return undefined;
  const m = /^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(s);
  if (!m || s === 'PT') return undefined;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/**
 * Countermovement jump height from flight time: h = g·t²/8 (Bosco, Luhtanen & Komi 1983,
 * Eur J Appl Physiol 50:273–282, doi:10.1007/BF00422166). t in seconds, h in metres.
 */
export function jumpHeight(flightMs: number): number {
  const t = flightMs / 1000;
  return (G * t * t) / 8;
}

class Collector {
  obs: Observation[] = [];
  sessions: SessionRecord[] = [];
  rowsRead = 0;
  bad = 0;

  add(metricId: string, date: string, value: number | undefined, original?: { value: number | string; unit: string }): void {
    if (value === undefined || !Number.isFinite(value)) return;
    const m = metric(metricId);
    this.obs.push({
      metric: metricId,
      date,
      value,
      unit: m.unit,
      ...(original ? { originalValue: original.value, originalUnit: original.unit } : {}),
      source: SOURCE,
      tier: TIER,
      ...(m.estimate ? { estimate: true } : {})
    });
  }
}

function asArray(v: unknown): Json[] {
  return Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Json[]) : [];
}

function readNightly(data: unknown, c: Collector): void {
  for (const r of asArray(data)) {
    const night = str(r.night);
    if (!night || !DAY.test(night)) {
      c.bad++;
      continue;
    }
    c.rowsRead++;
    c.add('hrv_rmssd_night', night, num(r.meanNightlyRecoveryRmssd));
    const rri = num(r.meanNightlyRecoveryRri);
    if (rri && rri > 0) c.add('hr_night', night, 60000 / rri, { value: rri, unit: 'ms (mean beat-to-beat interval)' });
    const ri = num(r.meanNightlyRecoveryRespirationInterval);
    if (ri && ri > 0) c.add('breathing_rate_night', night, 60000 / ri, { value: ri, unit: 'ms (mean breath interval)' });
    c.add('ans_charge', night, num(r.ansStatus));
    c.add('nightly_recharge_status', night, num(r.recoveryIndicator));
  }
}

function readSleepResult(data: unknown, c: Collector): void {
  for (const r of asArray(data)) {
    const night = str(r.night);
    if (!night || !DAY.test(night)) {
      c.bad++;
      continue;
    }
    c.rowsRead++;
    const e = r.evaluation;
    const asleep = get(e, 'asleepDuration');
    c.add('sleep_duration', night, isoSeconds(asleep), { value: String(asleep), unit: 'ISO 8601 duration' });
    for (const [k, id] of [['deep', 'sleep_deep'], ['rem', 'sleep_rem'], ['light', 'sleep_light'], ['wake', 'sleep_wake']] as const) {
      const v = get(e, `phaseDurations.${k}`);
      if (v !== undefined) c.add(id, night, isoSeconds(v), { value: String(v), unit: 'ISO 8601 duration' });
    }
    c.add('sleep_efficiency', night, num(get(e, 'analysis.efficiencyPercent')));
    c.add('sleep_continuity', night, num(get(e, 'analysis.continuityIndex')));
    // Bedtime and wake time: the hypnogram's local times ("2026-12-07T23:12:34.000-05:00"), as minutes from midnight of the night.
    for (const [metricId, key] of [['sleep_start', 'sleepStart'], ['sleep_end', 'sleepEnd']] as const) {
      const at = str(get(r, `sleepResult.hypnogram.${key}`));
      const min = at && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at) ? minutesFromNight(at, night) : null;
      if (min !== null && inRange(metricId, min)) c.add(metricId, night, min, { value: at!, unit: 'local time' });
    }
  }
}

function readSleepScore(data: unknown, c: Collector): void {
  for (const r of asArray(data)) {
    const night = str(r.night);
    if (!night || !DAY.test(night)) {
      c.bad++;
      continue;
    }
    c.rowsRead++;
    c.add('sleep_score', night, num(get(r, 'sleepScoreResult.sleepScore')));
  }
}

function readTest(data: unknown, c: Collector, kind: 'fitness' | 'ortho' | 'jump'): void {
  const d = data as Json;
  const date = polarLocal(d?.startTime);
  if (!date) {
    c.bad++;
    return;
  }
  c.rowsRead++;
  if (kind === 'fitness') {
    c.add('vo2max_fitness_test', date, num(get(d, 'fitnessTestResult.ownIndex')));
  } else if (kind === 'ortho') {
    const o = (d.orthostaticTestResult ?? {}) as Json;
    const sup = num(o.rrAvgSupine);
    const st = num(o.rrAvgStand);
    if (sup && sup > 0) c.add('hr_supine', date, 60000 / sup, { value: sup, unit: 'ms (mean beat-to-beat interval)' });
    if (st && st > 0) c.add('hr_standing', date, 60000 / st, { value: st, unit: 'ms (mean beat-to-beat interval)' });
    c.add('rmssd_supine', date, num(o.rmssdSupine));
    c.add('rmssd_standing', date, num(o.rmssdStand));
  } else {
    const j = (d.jumpTestResult ?? {}) as Json;
    if (j.jumpTestType !== 'JUMP_TEST_TYPE_COUNTER') return;
    const flights = asArray(j.jumps).map((x) => num(x.flightTime) ?? 0).filter((t) => t > 0);
    if (flights.length) {
      const best = Math.max(...flights);
      c.add('cmj_height', date, jumpHeight(best), { value: best, unit: 'ms flight time (best of the test)' });
    }
  }
}

/**
 * The physical settings Polar used for the session's Cardio Load: maximum and resting heart rate, and which of
 * Banister's two weighting curves its sex setting selects (A for male, B for female). Only these three are kept.
 */
function physOf(p: unknown): SessionRecord['phys'] | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const o = p as Json;
  const out: NonNullable<SessionRecord['phys']> = {};
  const max = num(o.maximumHeartRate), rest = num(o.restingHeartRate);
  if (max !== undefined && max >= 100 && max <= 240) out.max = Math.round(max);
  if (rest !== undefined && rest >= 25 && rest <= 120) out.rest = Math.round(rest);
  const sex = String(o.sex ?? '').toUpperCase();
  if (sex.includes('FEMALE')) out.curve = 'b';
  else if (sex.includes('MALE')) out.curve = 'a';
  return Object.keys(out).length ? out : undefined;
}

function readSession(data: unknown, c: Collector): void {
  const d = data as Json;
  const start = polarLocal(d?.startTime);
  if (!start) {
    c.bad++;
    return;
  }
  c.rowsRead++;
  const off = offsetString(num(d.timezoneOffsetMinutes));
  const stop = polarLocal(d.stopTime);
  const dur = num(d.durationMillis);
  const load = num(get(d, 'trainingLoadReport.cardioLoad'));
  const pl = num(get(d, 'trainingLoadReport.perceivedLoad'));
  const sport = get(d, 'sport.id');
  const s: SessionRecord = {
    source: SOURCE,
    start: start + off,
    kind: `polar:${typeof sport === 'string' || typeof sport === 'number' ? sport : 'unknown'}`
  };
  if (stop) s.end = stop + off;
  if (dur !== undefined) s.durationMin = Math.round((dur / 60000) * 10) / 10;
  if (load !== undefined && load >= 0) s.load = Math.round(load * 10) / 10;
  if (pl !== undefined && pl >= 0) s.perceivedLoad = Math.round(pl * 10) / 10;
  const ml = num(get(d, 'trainingLoadReport.muscleLoad'));
  if (ml !== undefined && ml > 0) s.muscleLoad = Math.round(ml);
  const phys = physOf(d.physicalInformation);
  if (phys) s.phys = phys;
  const rpe = str(get(d, 'trainingLoadReport.sessionRpe'));
  if (rpe) s.rpe = rpe.replace(/^RPE_/, '').toLowerCase();
  for (const [k, f] of [['kcal', 'calories'], ['hrAvg', 'hrAvg'], ['hrMax', 'hrMax'], ['distanceM', 'distanceMeters']] as const) {
    const v = num(d[f]);
    if (v !== undefined && v > 0) s[k] = Math.round(v);
  }
  const device = str(get(d, 'product.modelName'));
  if (device) s.device = device;
  const id = str(get(d, 'identifier.id'));
  if (id) s.externalId = id;
  c.sessions.push(s);
}

function sessionDate(name: string): string | null {
  return RE.session.exec(basename(name))?.[1] ?? null;
}

export const polar: SourceAdapter = {
  id: SOURCE,
  label: 'Polar',

  recognise(src) {
    if (src.kind !== 'zip') return 0;
    const b = src.names.map(basename);
    const kinds = [RE.session, RE.activity, RE.nightly, RE.sleepResult, RE.ohr].filter((re) => b.some((n) => re.test(n))).length;
    return kinds >= 2 ? 0.95 : kinds === 1 ? 0.5 : 0;
  },

  summarise(src): SourceSummary {
    const b = src.names.map(basename);
    const dates = src.names.map(sessionDate).filter((d): d is string => !!d).sort();
    const has = (re: RegExp) => b.some((n) => re.test(n));
    const parts = [
      has(RE.nightly) && 'Nightly Recharge',
      has(RE.sleepResult) && 'sleep',
      has(RE.sleepScore) && 'sleep scores',
      (has(RE.fitness) || has(RE.ortho) || has(RE.jump)) && 'fitness, orthostatic and jump tests'
    ].filter(Boolean);
    const lines = [`Reads ${parts.join(', ')}${dates.length ? ', and workouts' : ''}.`];
    const left = b.filter((n) => SKIP.some(([re]) => re.test(n))).length;
    if (left) lines.push(`Leaves out ${left} files of minute-level activity and raw heart-rate samples; they are not unpacked.`);
    const first = dates[0];
    const last = dates[dates.length - 1];
    return { lines, ...(first && last ? { sessions: { count: dates.length, first, last } } : {}) };
  },

  async parse(src: FileSource, opts = {}): Promise<ParsedImport> {
    if (src.kind !== 'zip') throw new Error('Import the whole Polar export ZIP.');
    const c = new Collector();
    const jobs: { name: string; read: (data: unknown) => void }[] = [];
    const skipped: SkippedPart[] = [];
    let before = 0;
    for (const name of src.names) {
      const b = basename(name);
      if (RE.nightly.test(b)) jobs.push({ name, read: (d) => readNightly(d, c) });
      else if (RE.sleepResult.test(b)) jobs.push({ name, read: (d) => readSleepResult(d, c) });
      else if (RE.sleepScore.test(b)) jobs.push({ name, read: (d) => readSleepScore(d, c) });
      else if (RE.fitness.test(b)) jobs.push({ name, read: (d) => readTest(d, c, 'fitness') });
      else if (RE.ortho.test(b)) jobs.push({ name, read: (d) => readTest(d, c, 'ortho') });
      else if (RE.jump.test(b)) jobs.push({ name, read: (d) => readTest(d, c, 'jump') });
      else if (RE.session.test(b)) {
        const day = sessionDate(name);
        if (opts.sessionsSince && day && day < opts.sessionsSince) before++;
        else jobs.push({ name, read: (d) => readSession(d, c) });
      }
    }
    for (const [re, why] of SKIP) {
      const n = src.names.filter((x) => re.test(basename(x))).length;
      if (n) skipped.push({ what: `${n} file${n > 1 ? 's' : ''}`, count: n, why });
    }
    if (before) skipped.push({ what: `${before} workout${before === 1 ? '' : 's'}`, count: before, why: `before ${opts.sessionsSince}` });

    let done = 0;
    for (const job of jobs) {
      let data: unknown;
      try {
        data = JSON.parse(await src.readText(job.name));
      } catch {
        c.bad++;
        opts.onProgress?.(++done, jobs.length);
        continue;
      }
      job.read(data);
      opts.onProgress?.(++done, jobs.length);
    }
    const warnings = c.bad ? [`${c.bad} records could not be read (missing date or damaged file) and were left out.`] : [];
    return {
      source: SOURCE,
      sourceLabel: 'Polar',
      fileName: src.fileName,
      rowsRead: c.rowsRead,
      observations: c.obs,
      sessions: c.sessions,
      skipped,
      warnings
    };
  }
};
