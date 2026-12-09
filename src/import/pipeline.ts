import type { CheckIn, ImportBatch, MarkerLog, PersonalDB, Session, StackItem } from '../data/db';
import { inRange, metric, sameReading } from '../metrics/registry';
import type { CheckInRecord, Observation, ParsedImport, SessionRecord } from './types';
import { LEGACY_PREFIX, latestSnapshot, snapshotFingerprint, snapshotKey, type LegacySnapshot } from '../legacy/snapshot';

/**
 * The shared import pipeline (Sources board, "Import rules"):
 * 1. append only: every value is a dated row with its source;
 * 2. a row with the same key and the same value as a stored row is a duplicate and is skipped;
 * 3. same key, different value: held, and the user keeps the new value or the old one;
 * 4. values arrive already in the metric's canonical unit, the original kept beside it;
 * 5. out-of-range values, and readings the file itself flags, are held for Keep or Skip;
 * 6. each import is one `imports` row, and Undo removes exactly that batch.
 * Keys: markers metric + date + source; workouts source + start; check-in notes date + source;
 * dose changes effective date + ingredient.
 */

export type HeldKind = 'changed' | 'out_of_range' | 'quality';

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
}

export interface ImportPlan {
  source: string;
  sourceLabel: string;
  fileName: string;
  rowsRead: number;
  add: Observation[];
  addSessions: SessionRecord[];
  addCheckIns: CheckInRecord[];
  addSnapshots: LegacySnapshot[];
  /** Dated dose changes (stack.csv), matched to the data pack. */
  addStack: StackItem[];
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

/** Rows that are not replaced by another stored row. */
export function liveRows<T extends { id?: number; supersedes?: number }>(rows: T[]): T[] {
  const replaced = new Set(rows.map((r) => r.supersedes).filter((x): x is number => x !== undefined));
  return rows.filter((r) => r.id === undefined || !replaced.has(r.id));
}

function sameValue(metricId: string, a: number, b: number): boolean {
  return sameReading(metricId, a, b);
}

const SESSION_FIELDS = ['durationMin', 'load', 'kcal', 'hrAvg', 'hrMax', 'perceivedLoad', 'distanceM'] as const;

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

  // Collapse repeats inside the file first.
  const incoming = new Map<string, Observation>();
  for (const o of parsed.observations) {
    metric(o.metric); // throws on an unregistered metric: a programming error, not a data error
    const k = markerKey(o);
    const prev = incoming.get(k);
    if (!prev) incoming.set(k, o);
    else if (sameValue(o.metric, prev.value, o.value)) plan.duplicates++;
    else plan.inFileConflicts++;
  }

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
      if (old) {
        if (sameValue(metricId, old.value, o.value)) plan.duplicates++;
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
      } else {
        plan.add.push(o);
        plan.perMetric[metricId] = (plan.perMetric[metricId] ?? 0) + 1;
      }
    }
  }

  if (parsed.sessions.length) {
    const stored = liveRows(await db.sessions.where('source').equals(parsed.source).toArray());
    const byStart = new Map(stored.map((s) => [s.start, s]));
    const seen = new Set<string>();
    for (const s of parsed.sessions) {
      if (seen.has(s.start)) {
        plan.sessionDuplicates++;
        continue;
      }
      seen.add(s.start);
      const old = byStart.get(s.start);
      if (!old) plan.addSessions.push(s);
      else if (sameSession(old, s)) plan.sessionDuplicates++;
      else plan.held.push({ key: `session:${s.source}|${s.start}`, kind: 'changed', reason: 'This workout was changed in the source since the last import.', session: s, existingId: old.id });
    }
  }
  for (const snap of parsed.snapshots ?? []) {
    const prev = await latestSnapshot(db, snap.kind);
    if (prev && snapshotFingerprint(prev) === snapshotFingerprint(snap)) plan.duplicates++;
    else plan.addSnapshots.push(snap);
  }

  for (const c of parsed.checkIns ?? []) {
    const stored = liveRows(await db.checkIns.where('date').equals(c.date).toArray()).filter((r) => r.source === c.source);
    const old = stored.sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
    if (!old) plan.addCheckIns.push(c);
    else if ((old.note ?? '') === (c.note ?? '')) plan.duplicates++;
    else plan.held.push({ key: `checkin:${c.source}|${c.date}`, kind: 'changed', reason: `Stored note: "${old.note ?? ''}". New note: "${c.note ?? ''}".`, checkIn: c, existingId: old.id });
  }
  if (parsed.stack?.length) await planStack(db, parsed.stack, ctx.stack, plan);
  return plan;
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
export async function commitImport(
  db: PersonalDB,
  plan: ImportPlan,
  keep: ReadonlySet<string> = new Set(),
  kind: 'file' | 'form' = 'file'
): Promise<{ batchId: number; added: number; sessionsAdded: number; stackAdded: number; heldKept: number }> {
  return db.transaction('rw', [db.markerLogs, db.sessions, db.checkIns, db.stackConfig, db.settings, db.imports], async () => {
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
    const rows: MarkerLog[] = plan.add.map(strip);
    const sessions: Session[] = plan.addSessions.map((s) => ({ ...s, batchId }));
    const checkIns: CheckIn[] = plan.addCheckIns.map((c) => ({ ...c, batchId }));
    const stack: StackItem[] = plan.addStack.map((x) => ({ ...x, batchId }));
    let heldKept = 0;
    for (const h of plan.held) {
      if (!keep.has(h.key)) continue;
      heldKept++;
      if (h.obs) rows.push({ ...strip(h.obs), ...(h.kind === 'changed' ? { supersedes: h.existingId } : { note: h.reason }) });
      else if (h.session) sessions.push({ ...h.session, batchId, supersedes: h.existingId });
      else if (h.checkIn) checkIns.push({ ...h.checkIn, batchId, supersedes: h.existingId });
      else if (h.stack) stack.push({ ...h.stack, batchId }); // a later row with the same date wins
    }
    if (rows.length) await db.markerLogs.bulkAdd(rows);
    if (sessions.length) await db.sessions.bulkAdd(sessions);
    if (checkIns.length) await db.checkIns.bulkAdd(checkIns);
    if (stack.length) await db.stackConfig.bulkAdd(stack);
    for (const snap of plan.addSnapshots) await db.settings.put({ key: snapshotKey(snap.kind, batchId), value: { ...snap, batchId } });
    await db.imports.update(batchId, { rowsAdded: rows.length + stack.length + plan.addSnapshots.length, sessionsAdded: sessions.length, heldKept });
    return { batchId, added: rows.length, sessionsAdded: sessions.length, stackAdded: stack.length, heldKept };
  });
}

/** Remove exactly the rows of one import; values it replaced become current again. */
export async function undoImport(db: PersonalDB, batchId: number): Promise<{ removed: number }> {
  return db.transaction('rw', [db.markerLogs, db.sessions, db.checkIns, db.nutritionLog, db.stackConfig, db.settings, db.imports], async () => {
    let removed = 0;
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
