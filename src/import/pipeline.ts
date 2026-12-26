import type { CheckIn, ImportBatch, MarkerLog, PersonalDB, Session, SleepStagesRow, StackItem, WorkoutHrRow } from '../data/db';
import { inRange, metric, sameReading } from '../metrics/registry';
import type { CheckInRecord, Observation, ParsedImport, SessionRecord, SleepStages, WorkoutHr } from './types';
import { LEGACY_PREFIX, latestSnapshot, snapshotFingerprint, snapshotKey, type LegacySnapshot } from '../legacy/snapshot';
import { isUndated } from '../markers/dates';
import { isRealDay, quoteDay } from './morning';

/**
 * The shared import pipeline (Sources board, "Import rules"):
 * 1. append only: every value is a dated row with its source;
 * 2. a row with the same key and the same value as a stored row is a duplicate and is skipped;
 * 3. same key, different value: held, and the user keeps the new value or the old one;
 * 4. values arrive already in the metric's canonical unit, the original kept beside it;
 * 5. out-of-range values, readings the file itself flags, and a weigh-in far from the person's own (with the rest
 *    of that scan) are held for Keep or Skip;
 * 6. each import is one `imports` row, and Undo removes exactly that batch.
 * Keys: markers metric + date + source; workouts source + start; check-in notes date + source;
 * dose changes effective date + ingredient.
 * Health Connect adds two things: a reading or workout keeps the record's id (`externalId`, "hc:…"),
 * so its later edits and deletions find it; and the same workout from an export and from
 * Health Connect (starts within a minute) is stored once, as the export's row, which carries more.
 */

export type HeldKind = 'changed' | 'out_of_range' | 'quality' | 'removed' | 'unusual';

export interface HeldItem {
  /** Stable id within this plan, used for the user's Keep choices. */
  key: string;
  kind: HeldKind;
  reason: string;
  obs?: Observation;
  session?: SessionRecord;
  checkIn?: CheckInRecord;
  stack?: StackItem;
  /** The stored row an incoming changed value would replace. */
  existingId?: number;
  existingValue?: number;
  /** kind 'removed': the stored reading or workout the source deleted; kept means removed here too. */
  removedMarker?: MarkerLog;
  removedSession?: Session;
}

export interface ImportPlan {
  source: string;
  sourceLabel: string;
  fileName: string;
  rowsRead: number;
  add: Observation[];
  addSessions: SessionRecord[];
  /** Export workouts that take the place of the same workout stored from Health Connect. */
  replaceSessions: { session: SessionRecord; existingId: number }[];
  /** Export sleep values that take the place of the same night's values stored from Health Connect. */
  replaceValues: { obs: Observation; existingId: number }[];
  addCheckIns: CheckInRecord[];
  addSnapshots: LegacySnapshot[];
  /** Dated dose changes (stack.csv), matched to the data pack. */
  addStack: StackItem[];
  /** Workout heart-rate curves not stored yet, or longer than the stored one. */
  addWorkoutHr?: WorkoutHr[];
  /** Nights' stage timelines to store (new, or with a different number of stages than the stored one). */
  addSleepStages?: SleepStages[];
  /**
   * Stored workouts, unchanged, that now get the label of their calories (active or total), which
   * workouts stored before 1.10.0-alpha.15 lack. A label, not a value: written in place, in no batch.
   */
  /** Stored workouts that get a field they lacked, without changing a value: the calorie label, Polar's Muscle Load and physical settings. */
  labelSessions?: { id: number; kcalKind?: 'active' | 'total'; kcalTotal?: number; muscleLoad?: number; phys?: Session['phys'] }[];
  duplicates: number;
  sessionDuplicates: number;
  /** Same key twice in the file with different values: the first is used. */
  inFileConflicts: number;
  held: HeldItem[];
  /** New values per metric, for the Check step. */
  perMetric: Record<string, number>;
  skipped: ParsedImport['skipped'];
  warnings: string[];
}

/** What planning a stack.csv needs from the data pack and the Stack builder. */
export interface StackContext {
  /** The data-pack ingredient named by an id (I01) or a name, case and spacing ignored. */
  find(text: string): { id: string; name: string; nsf: StackItem['nsf']; doseG: number | null } | undefined;
  /** The data pack's first dose window for an ingredient. */
  defaultWindow(id: string): string;
  /** True when the ingredient is in the stack the builder has chosen (only those take dose changes). */
  inStack(id: string): boolean;
  packLabel: string;
  stackLabel: string;
}

function sameDose(a: StackItem, b: StackItem): boolean {
  return Math.abs(a.dose - b.dose) < 1e-9 && a.window === b.window && a.status === b.status;
}

function fmtDose(s: StackItem): string {
  if (s.status === 'stopped') return 'stopped';
  const g = s.dose;
  const text = g >= 1 ? `${Number(g.toFixed(2))} g` : g >= 0.001 ? `${Number((g * 1000).toFixed(1))} mg` : `${Number((g * 1e6).toFixed(0))} µg`;
  return `${text} (${s.window})`;
}

export function markerKey(o: { metric: string; date: string; source: string }): string {
  return `${o.metric}|${o.date}|${o.source}`;
}

/** Rows that are not replaced by another stored row; a removal's tombstone hides itself and its row. */
export function liveRows<T extends { id?: number; supersedes?: number; removed?: boolean }>(rows: T[]): T[] {
  const replaced = new Set(rows.map((r) => r.supersedes).filter((x): x is number => x !== undefined));
  return rows.filter((r) => !r.removed && (r.id === undefined || !replaced.has(r.id)));
}

/**
 * All rows but those removed at the source: a removal's tombstone, the row it removed and the rows
 * that row had replaced. Other replaced rows stay (screens that list history apply `liveRows`).
 */
export function withoutRemovals<T extends { id?: number; supersedes?: number; removed?: boolean }>(rows: T[]): T[] {
  const byId = new Map(rows.filter((r) => r.id !== undefined).map((r) => [r.id!, r]));
  const gone = new Set<number>();
  for (const r of rows) {
    if (!r.removed) continue;
    let next = r.supersedes;
    while (next !== undefined && !gone.has(next)) {
      gone.add(next);
      next = byId.get(next)?.supersedes;
    }
  }
  return rows.filter((r) => !r.removed && (r.id === undefined || !gone.has(r.id)));
}

/** Imported through Health Connect rather than from an export file. */
export function viaHealthConnect(s: { externalId?: string }): boolean {
  return s.externalId?.startsWith('hc:') ?? false;
}

/**
 * A night's values that reach the app both from Polar's export and through Health Connect. The two
 * differ by a minute or a few (Polar's own totals against the stages it writes to Health Connect), so
 * one route wins without asking: the export, as for workouts (decided 2026-12-11).
 */
const NIGHT_METRICS = new Set(['sleep_duration', 'sleep_light', 'sleep_deep', 'sleep_rem', 'sleep_wake', 'sleep_start', 'sleep_end']);

/** The same workout seen through the other route (export vs Health Connect): starts within a minute. */
const SAME_WORKOUT_MS = 60_000;

function sameWorkoutOtherRoute(stored: Session[], s: SessionRecord): Session | undefined {
  const t = Date.parse(s.start);
  if (Number.isNaN(t)) return undefined;
  return stored.find((o) => viaHealthConnect(o) !== viaHealthConnect(s) && Math.abs(Date.parse(o.start) - t) <= SAME_WORKOUT_MS);
}

function sameValue(metricId: string, a: number, b: number): boolean {
  return sameReading(metricId, a, b);
}

const SESSION_FIELDS = ['durationMin', 'load', 'kcal', 'hrAvg', 'hrMax', 'perceivedLoad', 'distanceM'] as const;

/**
 * How far a total worked out from the samples (Health Connect's export) may sit from the one Health Connect's own
 * aggregate gave (the sync) and still be the same workout: a beat, and 1% or a few units of calories and distance.
 * [absolute, relative]
 */
const TOTALS: Partial<Record<(typeof SESSION_FIELDS)[number], [number, number]>> = { hrAvg: [1, 0], hrMax: [1, 0], kcal: [2, 0.01], distanceM: [5, 0.01] };

/** The same workout but for totals worked out another way; a total only one side has is left as stored. */
function sameBesideTotals(a: SessionRecord | Session, b: SessionRecord | Session): boolean {
  if (a.kind !== b.kind) return false;
  for (const f of SESSION_FIELDS) {
    const x = a[f];
    const y = b[f];
    const tol = TOTALS[f];
    if (!tol) {
      if ((x ?? null) !== (y ?? null)) return false;
    } else if (x !== undefined && y !== undefined && Math.abs(x - y) > Math.max(tol[0], tol[1] * Math.max(Math.abs(x), Math.abs(y)))) return false;
  }
  return true;
}

/** Days from 1970 of a stored date ("YYYY-MM-DD…"). */
function dayOf(date: string): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000;
}

/** A weigh-in this far from the median of the person's others around then is held (someone else on the scale). */
const UNUSUAL_SHARE = 0.15;
const UNUSUAL_WINDOW_DAYS = 90;
const UNUSUAL_MIN_OTHERS = 3;

/**
 * New weigh-ins far from the person's own: by scan (source and time), the reason to hold that scan's readings.
 * Compared with the median of the other weigh-ins within 90 days, stored and in this import, when there are at
 * least 3. A real change of 15% in weeks is rare; another person stepping on the scale is not (seen in a real
 * Withings history, 2026-12-15).
 */
async function unusualScans(db: PersonalDB, incoming: Observation[]): Promise<Map<string, { why: string; weight: number }>> {
  const out = new Map<string, { why: string; weight: number }>();
  const fresh = incoming.filter((o) => o.metric === 'weight');
  if (!fresh.length) return out;
  const stored = liveRows(await db.markerLogs.where('metric').equals('weight').toArray());
  const keys = new Set(stored.map((r) => markerKey(r)));
  const all = [...stored.map((r) => ({ k: markerKey(r), day: dayOf(r.date), v: r.value })), ...fresh.filter((o) => !keys.has(markerKey(o))).map((o) => ({ k: markerKey(o), day: dayOf(o.date), v: o.value }))].sort((a, b) => a.day - b.day);
  /** First index with day ≥ d. */
  const from = (d: number) => {
    let lo = 0;
    let hi = all.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (all[m]!.day < d) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  for (const o of fresh) {
    const k = markerKey(o);
    if (keys.has(k) || !inRange('weight', o.value)) continue;
    const day = dayOf(o.date);
    const others: number[] = [];
    for (let i = from(day - UNUSUAL_WINDOW_DAYS); i < all.length && all[i]!.day <= day + UNUSUAL_WINDOW_DAYS; i++) if (all[i]!.k !== k) others.push(all[i]!.v);
    others.sort((a, b) => a - b);
    if (others.length < UNUSUAL_MIN_OTHERS) continue;
    const mid = others.length / 2;
    const median = others.length % 2 ? others[Math.floor(mid)]! : (others[mid - 1]! + others[mid]!) / 2;
    const share = (o.value - median) / median;
    if (Math.abs(share) <= UNUSUAL_SHARE) continue;
    out.set(`${o.source}|${o.date}`, { why: `${Math.round(Math.abs(share) * 100)}% ${share < 0 ? 'below' : 'above'} your other weigh-ins around then (${fmt('weight', median)}). Someone else on the scale, or a typo?`, weight: o.value });
  }
  return out;
}

function sameSession(a: SessionRecord | Session, b: SessionRecord | Session): boolean {
  return SESSION_FIELDS.every((f) => (a[f] ?? null) === (b[f] ?? null)) && a.kind === b.kind;
}

function fmt(metricId: string, v: number): string {
  const m = metric(metricId);
  return `${Number(v.toFixed(m.decimals))} ${m.unit}`;
}

export async function planImport(db: PersonalDB, parsed: ParsedImport, ctx: { stack?: StackContext } = {}): Promise<ImportPlan> {
  const plan: ImportPlan = {
    source: parsed.source,
    sourceLabel: parsed.sourceLabel,
    fileName: parsed.fileName,
    rowsRead: parsed.rowsRead,
    add: [],
    addSessions: [],
    replaceSessions: [],
    replaceValues: [],
    addCheckIns: [],
    addSnapshots: [],
    addStack: [],
    duplicates: 0,
    sessionDuplicates: 0,
    inFileConflicts: 0,
    held: [],
    perMetric: {},
    skipped: parsed.skipped,
    warnings: [...parsed.warnings]
  };

  // Collapse repeats inside the file first. A value whose date is not a real day goes no further, whatever the
  // source: every screen would get an impossible date (seen with a DEXA scan dated 2026-15-12, 1.10.0-alpha.24).
  const incoming = new Map<string, Observation>();
  const badDays = new Set<string>();
  let badValues = 0;
  for (const o of parsed.observations) {
    metric(o.metric); // throws on an unregistered metric: a programming error, not a data error
    if (!isUndated(o.date) && !isRealDay(o.date.slice(0, 10))) {
      badValues++;
      badDays.add(o.date.slice(0, 10));
      continue;
    }
    const k = markerKey(o);
    const prev = incoming.get(k);
    if (!prev) incoming.set(k, o);
    else if (sameValue(o.metric, prev.value, o.value)) plan.duplicates++;
    else plan.inFileConflicts++;
  }

  if (badValues) plan.skipped = [...plan.skipped, { what: `${badValues} value${badValues > 1 ? 's' : ''}`, count: badValues, why: `the date is not a real date (${[...badDays].slice(0, 3).map(quoteDay).join('; ')})` }];

  const unusual = await unusualScans(db, [...incoming.values()]);

  const byMetric = new Map<string, Observation[]>();
  for (const o of incoming.values()) {
    const list = byMetric.get(o.metric);
    if (list) list.push(o);
    else byMetric.set(o.metric, [o]);
  }

  for (const [metricId, list] of byMetric) {
    const stored = liveRows(await db.markerLogs.where('metric').equals(metricId).toArray());
    const existing = new Map<string, MarkerLog>();
    for (const r of stored) {
      const k = markerKey(r);
      const cur = existing.get(k);
      if (!cur || (r.id ?? 0) > (cur.id ?? 0)) existing.set(k, r);
    }
    for (const o of list) {
      const k = markerKey(o);
      const old = existing.get(k);
      const twoRoutes = old && NIGHT_METRICS.has(metricId) && viaHealthConnect(old) !== viaHealthConnect(o);
      if (old) {
        if (sameValue(metricId, old.value, o.value)) plan.duplicates++;
        // One night, two routes: the export's value stays.
        else if (twoRoutes && viaHealthConnect(o)) plan.duplicates++;
        else if (twoRoutes) plan.replaceValues.push({ obs: o, existingId: old.id! });
        else
          plan.held.push({
            key: `changed:${k}`,
            kind: 'changed',
            reason: `Stored ${fmt(metricId, old.value)}, file has ${fmt(metricId, o.value)}.`,
            obs: o,
            existingId: old.id,
            existingValue: old.value
          });
      } else if (!inRange(metricId, o.value)) {
        const [lo, hi] = metric(metricId).range;
        plan.held.push({ key: `range:${k}`, kind: 'out_of_range', reason: `${fmt(metricId, o.value)} is outside ${lo}–${hi} ${metric(metricId).unit}.`, obs: o });
      } else if (o.quality) {
        plan.held.push({ key: `quality:${k}`, kind: 'quality', reason: o.quality, obs: o });
      } else if (unusual.has(`${o.source}|${o.date}`)) {
        const u = unusual.get(`${o.source}|${o.date}`)!;
        plan.held.push({ key: `unusual:${k}`, kind: 'unusual', reason: metricId === 'weight' ? `${fmt(metricId, o.value)} is ${u.why}` : `From the same weigh-in as the weight of ${fmt('weight', u.weight)}.`, obs: o });
      } else {
        plan.add.push(o);
        plan.perMetric[metricId] = (plan.perMetric[metricId] ?? 0) + 1;
      }
    }
  }

  // An unusual scan reads as one, after the other held values: its weight, which says why, then its other readings.
  const unusualHeld = plan.held.filter((h) => h.kind === 'unusual');
  if (unusualHeld.length) {
    const rank = (h: HeldItem) => (h.obs?.metric === 'weight' ? 0 : 1);
    unusualHeld.sort((a, b) => (a.obs!.date < b.obs!.date ? -1 : a.obs!.date > b.obs!.date ? 1 : rank(a) - rank(b)));
    plan.held = [...plan.held.filter((h) => h.kind !== 'unusual'), ...unusualHeld];
  }

  // Workouts, by their own source (a Health Connect sync carries more than one).
  const bySource = new Map<string, SessionRecord[]>();
  for (const s of parsed.sessions) bySource.set(s.source, [...(bySource.get(s.source) ?? []), s]);
  for (const [source, list] of bySource) {
    const stored = liveRows(await db.sessions.where('source').equals(source).toArray());
    const byStart = new Map(stored.map((s) => [s.start, s]));
    const byExternal = new Map(stored.filter((s) => s.externalId).map((s) => [s.externalId!, s]));
    const seen = new Set<string>();
    for (const s of list) {
      if (seen.has(s.start)) {
        plan.sessionDuplicates++;
        continue;
      }
      seen.add(s.start);
      const exact = (s.externalId ? byExternal.get(s.externalId) : undefined) ?? byStart.get(s.start);
      const old = exact && viaHealthConnect(exact) === viaHealthConnect(s) ? exact : sameWorkoutOtherRoute(stored, s);
      if (!old) plan.addSessions.push(s);
      else if (viaHealthConnect(old) !== viaHealthConnect(s)) {
        // One workout, two routes: the export's row stays, as it carries training load and RPE.
        if (viaHealthConnect(s)) plan.sessionDuplicates++;
        else plan.replaceSessions.push({ session: s, existingId: old.id! });
      } else if (sameSession(old, s) || (parsed.totalsWorkedOut && sameBesideTotals(old, s))) {
        plan.sessionDuplicates++;
        if (old.id !== undefined) {
          const add: NonNullable<ImportPlan['labelSessions']>[number] = { id: old.id };
          if (s.kcalKind && !old.kcalKind) add.kcalKind = s.kcalKind;
          // Total calories beside the active ones (1.10.0-alpha.50) join workouts imported before.
          if (s.kcalTotal !== undefined && old.kcalTotal === undefined && (old.kcalKind ?? s.kcalKind) === 'active') add.kcalTotal = s.kcalTotal;
          // Polar's Muscle Load and physical settings (read from 1.10.0-alpha.35) join workouts imported before.
          if (s.muscleLoad !== undefined && old.muscleLoad === undefined) add.muscleLoad = s.muscleLoad;
          if (s.phys && !old.phys) add.phys = s.phys;
          if (Object.keys(add).length > 1) (plan.labelSessions ??= []).push(add);
        }
      } else plan.held.push({ key: `session:${s.source}|${s.start}`, kind: 'changed', reason: 'This workout was changed in the source since the last import.', session: s, existingId: old.id });
    }
  }

  if (parsed.workoutHr?.length) {
    const stored = new Map((await db.workoutHr.bulkGet(parsed.workoutHr.map((c) => c.key))).filter((x): x is WorkoutHrRow => !!x).map((x) => [x.key, x]));
    const filled = (b: number[]) => b.filter((v) => v > 0).length;
    plan.addWorkoutHr = parsed.workoutHr.filter((c) => { const old = stored.get(c.key); return !old || filled(c.bpm) > filled(old.bpm); });
  }
  if (parsed.sleepStages?.length) {
    const stored = new Map((await db.sleepStages.bulkGet(parsed.sleepStages.map((c) => c.key))).filter((x): x is SleepStagesRow => !!x).map((x) => [x.key, x]));
    plan.addSleepStages = parsed.sleepStages.filter((c) => stored.get(c.key)?.segs.length !== c.segs.length);
  }
  if (parsed.removals?.length) await planRemovals(db, parsed.removals, plan);
  for (const snap of parsed.snapshots ?? []) {
    const prev = await latestSnapshot(db, snap.kind);
    if (prev && snapshotFingerprint(prev) === snapshotFingerprint(snap)) plan.duplicates++;
    else plan.addSnapshots.push(snap);
  }

  for (const c of parsed.checkIns ?? []) {
    const stored = liveRows(await db.checkIns.where('date').equals(c.date).toArray()).filter((r) => r.source === c.source);
    const old = stored.sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
    // The note and, from 1.10.0-alpha.36, "Feeling unwell?" with what was ticked.
    const unwellText = (x: CheckInRecord | CheckIn) =>
      [x.unwell === undefined ? '' : x.unwell ? `unwell${x.symptoms?.length ? `: ${[...x.symptoms].sort().join(', ')}` : ''}` : 'well', x.weekly ? `weekly check ${x.weekly.score} of 100` : ''].filter(Boolean).join(', ');
    const sameWeekly = JSON.stringify(old?.weekly ?? null) === JSON.stringify(c.weekly ?? null);
    if (!old) plan.addCheckIns.push(c);
    else if ((old.note ?? '') === (c.note ?? '') && unwellText(old) === unwellText(c) && sameWeekly) plan.duplicates++;
    else plan.held.push({ key: `checkin:${c.source}|${c.date}`, kind: 'changed', reason: (old.note ?? '') !== (c.note ?? '') ? `Stored note: "${old.note ?? ''}". New note: "${c.note ?? ''}".` : `Stored: ${unwellText(old) || 'not answered'}. New: ${unwellText(c) || 'not answered'}.`, checkIn: c, existingId: old.id });
  }
  if (parsed.stack?.length) await planStack(db, parsed.stack, ctx.stack, plan);
  return plan;
}

/** Readings and workouts deleted at the source: held, so nothing is dropped without the user's word. */
async function planRemovals(db: PersonalDB, ids: string[], plan: ImportPlan): Promise<void> {
  const wanted = new Set(ids);
  const markers = liveRows(await db.markerLogs.filter((r) => r.externalId !== undefined && wanted.has(r.externalId)).toArray());
  for (const r of markers) {
    plan.held.push({
      key: `removed:marker:${r.externalId}`,
      kind: 'removed',
      reason: `${metric(r.metric).label} ${fmt(r.metric, r.value)} of ${r.date.slice(0, 10)} was deleted in ${r.source === 'withings' ? 'Withings' : r.source === 'polar' ? 'Polar Flow' : r.source}.`,
      removedMarker: r,
      existingId: r.id
    });
  }
  const sessions = liveRows(await db.sessions.filter((s) => s.externalId !== undefined && wanted.has(s.externalId)).toArray());
  for (const s of sessions) {
    plan.held.push({
      key: `removed:session:${s.externalId}`,
      kind: 'removed',
      reason: `The workout of ${s.start.slice(0, 16).replace('T', ' ')} was deleted in ${s.source === 'polar' ? 'Polar Flow' : s.source}.`,
      removedSession: s,
      existingId: s.id
    });
  }
}

async function planStack(db: PersonalDB, records: NonNullable<ParsedImport['stack']>, ctx: StackContext | undefined, plan: ImportPlan): Promise<void> {
  if (!ctx) {
    plan.skipped.push({ what: `${records.length} dose change${records.length > 1 ? 's' : ''}`, count: records.length, why: 'the data pack is not loaded yet; try again in a moment' });
    return;
  }
  const stored = new Map<string, StackItem>();
  for (const r of await db.stackConfig.toArray()) {
    const k = `${r.effectiveDate}|${r.ingredientId}`;
    const cur = stored.get(k);
    if (!cur || (r.id ?? 0) > (cur.id ?? 0)) stored.set(k, r);
  }
  const seen = new Map<string, StackItem>();
  const unknown = new Set<string>();
  const outside = new Set<string>();
  for (const r of records) {
    const ing = ctx.find(r.ingredient);
    if (!ing) {
      unknown.add(r.ingredient);
      continue;
    }
    const item: StackItem = {
      effectiveDate: r.effectiveDate,
      ingredientId: ing.id,
      product: r.product ?? ing.name,
      dose: r.doseG,
      unit: 'g',
      window: r.window ?? ctx.defaultWindow(ing.id),
      nsf: ing.nsf,
      status: r.status,
      ...(r.reason ? { reason: r.reason } : {})
    };
    const k = `${item.effectiveDate}|${item.ingredientId}`;
    const prev = seen.get(k);
    if (prev) {
      if (sameDose(prev, item)) plan.duplicates++;
      else plan.inFileConflicts++;
      continue;
    }
    seen.set(k, item);
    if (!ctx.inStack(ing.id)) outside.add(ing.name);
    const old = stored.get(k);
    if (old) {
      if (sameDose(old, item)) plan.duplicates++;
      else plan.held.push({ key: `stack:${k}`, kind: 'changed', reason: `Stored ${fmtDose(old)}, file has ${fmtDose(item)}.`, stack: item, existingId: old.id });
    } else if (item.status === 'active' && (item.dose <= 0 || (ing.doseG !== null && item.dose > 10 * ing.doseG))) {
      plan.held.push({
        key: `stackrange:${k}`,
        kind: 'out_of_range',
        reason: item.dose <= 0 ? 'A dose of 0 for an active item: write status stopped to stop it.' : `${fmtDose(item)} is more than 10 times the ${ctx.packLabel} dose of ${fmtDose({ ...item, dose: ing.doseG! })}: check the unit.`,
        stack: item
      });
    } else plan.addStack.push(item);
  }
  if (unknown.size) plan.skipped.push({ what: `${unknown.size} ingredient${unknown.size > 1 ? 's' : ''}`, count: unknown.size, why: `not in data pack ${ctx.packLabel}: ${[...unknown].slice(0, 4).join(', ')}${unknown.size > 4 ? ', …' : ''}` });
  if (outside.size) plan.warnings.push(`Not in your stack (${ctx.stackLabel}), so stored but with no effect until you add them in the builder: ${[...outside].slice(0, 4).join(', ')}${outside.size > 4 ? ', …' : ''}.`);
}

/**
 * Write a plan in one transaction. `keep` holds the keys of held items the user chose to keep;
 * every other held item is skipped. Returns the new batch id.
 */
/** Writes the fields a plan found missing on stored workouts (ImportPlan.labelSessions); the count written. */
export async function applyLabels(db: PersonalDB, plan: ImportPlan): Promise<number> {
  let n = 0;
  for (const { id, ...patch } of plan.labelSessions ?? []) n += await db.sessions.update(id, patch);
  return n;
}

export async function commitImport(
  db: PersonalDB,
  plan: ImportPlan,
  keep: ReadonlySet<string> = new Set(),
  kind: 'file' | 'form' = 'file'
): Promise<{ batchId: number; added: number; sessionsAdded: number; stackAdded: number; heldKept: number; labelled: number }> {
  return db.transaction('rw', [db.markerLogs, db.sessions, db.checkIns, db.stackConfig, db.settings, db.imports, db.workoutHr, db.sleepStages], async () => {
    const batch: ImportBatch = {
      createdAt: new Date().toISOString(),
      source: plan.source,
      fileName: plan.fileName,
      rowsRead: plan.rowsRead,
      rowsAdded: 0,
      duplicates: plan.duplicates + plan.sessionDuplicates,
      held: plan.held.length,
      ...(kind === 'form' ? { kind } : {})
    };
    const batchId = (await db.imports.add(batch)) as number;
    const strip = (o: Observation): MarkerLog => {
      const { quality: _q, ...rest } = o;
      return { ...rest, batchId };
    };
    const rows: MarkerLog[] = [...plan.add.map(strip), ...plan.replaceValues.map((r) => ({ ...strip(r.obs), supersedes: r.existingId }))];
    const sessions: Session[] = [
      ...plan.addSessions.map((s) => ({ ...s, batchId })),
      ...plan.replaceSessions.map((r) => ({ ...r.session, batchId, supersedes: r.existingId }))
    ];
    const checkIns: CheckIn[] = plan.addCheckIns.map((c) => ({ ...c, batchId }));
    const stack: StackItem[] = plan.addStack.map((x) => ({ ...x, batchId }));
    let heldKept = 0;
    for (const h of plan.held) {
      if (!keep.has(h.key)) continue;
      heldKept++;
      if (h.removedMarker) {
        const { id, batchId: _b, supersedes: _s, ...rest } = h.removedMarker;
        rows.push({ ...rest, batchId, supersedes: id, removed: true });
      } else if (h.removedSession) {
        const { id, batchId: _b, supersedes: _s, ...rest } = h.removedSession;
        sessions.push({ ...rest, batchId, supersedes: id, removed: true });
      } else if (h.obs) rows.push({ ...strip(h.obs), ...(h.kind === 'changed' ? { supersedes: h.existingId } : { note: h.reason }) });
      else if (h.session) sessions.push({ ...h.session, batchId, supersedes: h.existingId });
      else if (h.checkIn) checkIns.push({ ...h.checkIn, batchId, supersedes: h.existingId });
      else if (h.stack) stack.push({ ...h.stack, batchId }); // a later row with the same date wins
    }
    if (rows.length) await db.markerLogs.bulkAdd(rows);
    const labelled = await applyLabels(db, plan);
    if (sessions.length) await db.sessions.bulkAdd(sessions);
    if (checkIns.length) await db.checkIns.bulkAdd(checkIns);
    if (stack.length) await db.stackConfig.bulkAdd(stack);
    for (const snap of plan.addSnapshots) await db.settings.put({ key: snapshotKey(snap.kind, batchId), value: { ...snap, batchId } });
    if (plan.addWorkoutHr?.length) await db.workoutHr.bulkPut(plan.addWorkoutHr.map((c) => ({ ...c, batchId })));
    if (plan.addSleepStages?.length) await db.sleepStages.bulkPut(plan.addSleepStages.map((c) => ({ ...c, batchId })));
    await db.imports.update(batchId, { rowsAdded: rows.length + stack.length + plan.addSnapshots.length, sessionsAdded: sessions.length, heldKept });
    return { batchId, added: rows.length, sessionsAdded: sessions.length, stackAdded: stack.length, heldKept, labelled };
  });
}

/** Remove exactly the rows of one import; values it replaced become current again. */
export async function undoImport(db: PersonalDB, batchId: number): Promise<{ removed: number }> {
  return db.transaction('rw', [db.markerLogs, db.sessions, db.checkIns, db.nutritionLog, db.stackConfig, db.settings, db.imports, db.workoutHr, db.sleepStages], async () => {
    let removed = 0;
    await db.workoutHr.where('batchId').equals(batchId).delete();
    await db.sleepStages.where('batchId').equals(batchId).delete();
    removed += await db.markerLogs.where('batchId').equals(batchId).delete();
    removed += await db.sessions.where('batchId').equals(batchId).delete();
    removed += await db.checkIns.where('batchId').equals(batchId).delete();
    removed += await db.nutritionLog.where('batchId').equals(batchId).delete();
    removed += await db.stackConfig.where('batchId').equals(batchId).delete();
    removed += await db.settings
      .where('key')
      .startsWith(LEGACY_PREFIX)
      .filter((r) => (r.value as LegacySnapshot | undefined)?.batchId === batchId)
      .delete();
    await db.imports.update(batchId, { undoneAt: new Date().toISOString() });
    return { removed };
  });
}

/** Current value of a metric: the latest live row by date. */
export async function latestValue(db: PersonalDB, metricId: string): Promise<MarkerLog | undefined> {
  const rows = liveRows(await db.markerLogs.where('metric').equals(metricId).toArray());
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.id ?? 0) - (a.id ?? 0)))[0];
}
