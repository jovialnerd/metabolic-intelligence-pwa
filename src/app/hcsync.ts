import { signal } from '@preact/signals';
import { metric } from '../metrics/registry';
import { personalDb } from '../data/personal';
import { getSetting, setSetting, touch } from '../data/settings';
import { applyLabels, commitImport, liveRows, planImport, undoImport, viaHealthConnect, type HeldItem, type ImportPlan } from '../import/pipeline';
import type { HcState } from '../import/types';
import { parseHealthConnect, HC_SOURCE, type HcRecord } from '../import/sources/healthconnect';
import { addToTally, appName, LEGACY, MOST, pinMost, resolve, sourceId, type HcChoice, type HcKind, type HcSources, type Offered, type Tally } from '../import/sources/hc-choice';
import { onboardingPending, setup, setupSettled } from '../setup/setup';
import { abortShellRequests, ackSync, askShellForAccess, requestSync, shell, ShellError } from './shell';

/**
 * The Health Connect sync, on this side (Phase 1 plan, "How the sync works"). Loaded only inside
 * the Android app, when it says it can sync. One sync = one import batch: new readings and workouts
 * go in at once; changed values and deletions wait here for Keep or Skip (decision 2). The app moves
 * its change token on only after the batch is stored and acknowledged.
 */

export interface SyncSummary {
  /** When the sync finished (ISO). */
  at: string;
  trigger: 'open' | 'button';
  /** The import batch, or null when nothing new came. */
  batchId: number | null;
  readings: number;
  workouts: number;
  alreadyStored: number;
  held: number;
  /** What the rules skipped, as "3 workouts from Withings: workouts come from Polar Flow only". */
  skipped: string[];
  undone?: boolean;
}

/** Where a running sync is, for the card. */
export type SyncStep = 'asking' | 'receiving' | 'storing' | 'confirming';

export interface SyncState {
  running: boolean;
  step: SyncStep | null;
  /** Records received so far in the running sync. */
  received: number;
  /** When the running sync started (ms since 1970). */
  startedAt: number | null;
  error: string | null;
  /** The app's error code (noAccess, hcUnavailable, readFailed, sendFailed…), when it gave one. */
  errorCode: string | null;
  last: SyncSummary | null;
  /** Changed values and deletions waiting for Keep or Skip. */
  pending: HeldItem[];
}

const LAST = 'hc.lastSync';
const PENDING = 'hc.pending';
/** After an Undo the app has moved its token past those records: the next sync asks for everything again. */
const FULL_NEXT = 'hc.fullNext';
const HR_CURVES = 'hc.hrCurves';
/** Set once a sync has run with the calorie-label check (1.10.0-alpha.17). */
const KCAL_LABELS = 'hc.kcalLabels';

/** One source for each kind of data (1.10.0-alpha.21): the choice, the records seen per app, and the apps offered. */
export const SOURCES = 'hc.sources';
const TALLY = 'hc.tally';
const OFFERED = 'hc.offered';

export interface SourcesData {
  src: HcSources | null;
  tally: Tally;
  offered: Offered;
  /** The choice in force: the stored one, else what the next sync would start with. */
  choice: HcChoice;
}

/** A phone set up through onboarding that has not synced yet starts on "most data"; any other keeps the checked rule. */
function startsFresh(synced: boolean): boolean {
  const s = setup.peek();
  return !synced && !!s && !s.kept;
}

export async function loadSources(): Promise<SourcesData> {
  const [src, tally, offered, last] = await Promise.all([getSetting<HcSources | null>(SOURCES, null), getSetting<Tally>(TALLY, {}), getSetting<Offered>(OFFERED, {}), getSetting<SyncSummary | null>(LAST, null)]);
  return { src, tally, offered, choice: src?.choice ?? (startsFresh(last !== null) ? MOST : LEGACY) };
}

/**
 * Where each kind comes from for an import of Health Connect's export (Markers › Inputs › Import a file), and the
 * records seen so far: the same start as a sync's, so both routes keep to one choice.
 */
export async function exportState(): Promise<HcState> {
  const [kept, tally, last] = await Promise.all([getSetting<HcSources | null>(SOURCES, null), getSetting<Tally>(TALLY, {}), getSetting<SyncSummary | null>(LAST, null)]);
  const fresh = startsFresh(last !== null);
  return { sources: kept ?? { choice: fresh ? MOST : LEGACY, from: fresh ? 'new' : 'legacy' }, tally };
}

/** After an export is saved: the tally it saw, and the choice once "most data" has settled on an app. */
export async function saveExportState(h: HcState): Promise<void> {
  const kept = await getSetting<HcSources | null>(SOURCES, null);
  await setSetting(TALLY, h.tally);
  if (!kept || JSON.stringify(kept.choice) !== JSON.stringify(h.sources.choice)) await setSetting(SOURCES, h.sources);
}

/** The metrics each kind stores (workouts also keep their sessions and heart-rate curves). */
const KIND_METRICS: Record<HcKind, readonly string[]> = {
  workouts: ['vo2max_fitness_test'],
  sleep: ['sleep_duration', 'sleep_light', 'sleep_deep', 'sleep_rem', 'sleep_wake', 'sleep_start', 'sleep_end'],
  heart: ['hr_scale'],
  body: ['weight', 'bone_mass', 'body_water', 'fat_free_mass', 'fat_pct', 'bmr'],
  bp: ['bp_systolic', 'bp_diastolic']
};

/** What an app sent through Health Connect for one kind: its rows, sessions, and the records they came from. */
async function rowsFrom(kind: HcKind, origin: string) {
  const db = personalDb();
  const src = sourceId(origin);
  const viaHc = (r: { source: string; externalId?: string }) => r.source === src && !!r.externalId?.startsWith('hc:');
  const logs = (await db.markerLogs.where('metric').anyOf([...KIND_METRICS[kind]]).toArray()).filter(viaHc);
  const sessions = kind === 'workouts' ? (await db.sessions.toArray()).filter(viaHc) : [];
  const records = new Set([...logs, ...sessions].map((r) => r.externalId!));
  return { logs, sessions, records: records.size };
}

/** How many records an app sent through Health Connect for a kind (the chooser says what a change would take out). */
export async function storedFrom(kind: HcKind, origin: string): Promise<number> {
  return (await rowsFrom(kind, origin)).records;
}

/**
 * Saves a choice made in the chooser. A kind moved to another app (or to none) takes out what the old app sent
 * through Health Connect for that kind, so nothing is counted twice; it stays in Health Connect and comes back if
 * that app is chosen again. A changed source makes the next sync ask for everything again, so the new app's older
 * records come in.
 */
export async function saveSources(choice: HcChoice): Promise<{ removed: number }> {
  const before = await loadSources();
  const db = personalDb();
  let removed = 0;
  for (const k of Object.keys(choice) as HcKind[]) {
    const old = before.choice[k];
    if (choice[k] === old || old === 'most' || old === 'none') continue;
    const r = await rowsFrom(k, old);
    removed += r.records;
    await db.markerLogs.bulkDelete(r.logs.map((x) => x.id!));
    await db.sessions.bulkDelete(r.sessions.map((x) => x.id!));
    await db.workoutHr.bulkDelete(r.sessions.map((x) => x.externalId!));
    if (k === 'sleep') await db.sleepStages.bulkDelete(r.logs.filter((x) => x.metric === 'sleep_duration').map((x) => x.externalId!));
  }
  await setSetting(SOURCES, { choice, from: 'chosen' } satisfies HcSources);
  const changed = (Object.keys(choice) as HcKind[]).some((k) => choice[k] !== before.choice[k]);
  if (changed) await setSetting(FULL_NEXT, true);
  touch();
  return { removed };
}

/** An app that started writing a kind later, offered once: use it from now on, or keep the current one. */
export async function answerOffer(kind: HcKind, origin: string, use: boolean): Promise<void> {
  const d = await loadSources();
  const offered: Offered = { ...d.offered, [kind]: [...(d.offered[kind] ?? []), origin] };
  await setSetting(OFFERED, offered);
  if (use) await saveSources({ ...d.choice, [kind]: origin });
  else touch();
}

/** "Workouts and sleep from Polar Flow, body scans from Withings": where each kind comes from, in words. */
export function sourcesLine(choice: HcChoice): string {
  if ((Object.keys(LEGACY) as HcKind[]).every((k) => choice[k] === LEGACY[k])) return 'Workouts and sleep from Polar Flow, body scans from Withings';
  const words: Record<HcKind, string> = { workouts: 'workouts', sleep: 'sleep', heart: 'scale heart rate', body: 'body readings', bp: 'blood pressure' };
  const by = new Map<string, string[]>();
  for (const k of Object.keys(words) as HcKind[]) {
    const v = choice[k];
    const key = v === 'most' ? 'the first app to share them' : v === 'none' ? '' : appName(v);
    if (key) by.set(key, [...(by.get(key) ?? []), words[k]]);
  }
  const groups = [...by].sort((a, b) => Number(a[0] === 'the first app to share them') - Number(b[0] === 'the first app to share them'));
  const parts = groups.map(([app, ks]) => `${ks.length > 1 ? `${ks.slice(0, -1).join(', ')} and ${ks.at(-1)}` : ks[0]} from ${app}`);
  const line = parts.join('; ');
  return line ? line[0]!.toUpperCase() + line.slice(1) : 'Nothing is brought in';
}

const IDLE = { running: false, step: null, received: 0, startedAt: null } as const;
export const syncState = signal<SyncState>({ ...IDLE, error: null, errorCode: null, last: null, pending: [] });

/** A sync ends within this time by the wall clock, even when the page was in the background meanwhile. */
export const SYNC_LIMIT_MS = 180_000;
/** How long a stopped sync gets to wind down by itself before the card lets it go. */
export const LET_GO_MS = 2_000;

/**
 * Each sync's number. A sync that was let go (it hung somewhere Stop cannot reach, such as the
 * database) may still finish later: it then stores what it read, but no longer changes the card's
 * running state, which belongs to the newest sync.
 */
let current = 0;

const STEP_WORDS: Record<SyncStep, string> = {
  asking: 'waiting for the Android app to read Health Connect',
  receiving: 'receiving records',
  storing: 'storing the records on this phone',
  confirming: 'waiting for the Android app to confirm'
};

/** Where the sync was when it stopped, for the message. */
function where(): string {
  const s = syncState.value;
  if (!s.step) return '';
  const n = s.received;
  const count = s.step === 'receiving' || s.step === 'storing' ? ` (${n} record${n === 1 ? '' : 's'})` : '';
  return ` It was ${STEP_WORDS[s.step]}${count}.`;
}

let loaded: Promise<void> | null = null;

/** Reads what the last sync left (once per page). */
export function loadSyncState(): Promise<void> {
  loaded ??= (async () => {
    const [last, pending] = await Promise.all([getSetting<SyncSummary | null>(LAST, null), getSetting<HeldItem[]>(PENDING, [])]);
    syncState.value = { ...syncState.value, last, pending };
  })();
  return loaded;
}

function set(patch: Partial<SyncState>): void {
  syncState.value = { ...syncState.value, ...patch };
}

const APP: Record<string, string> = { polar: 'Polar Flow', withings: 'Withings' };

/** The held item's sentence, worded for a sync rather than a file. */
function describe(h: HeldItem): HeldItem {
  const src = h.obs?.source ?? h.session?.source ?? '';
  const app = APP[src] ?? (src ? appName(src) : 'the source');
  if (h.kind === 'changed' && h.obs) {
    const m = metric(h.obs.metric);
    const f = (v: number) => `${Number(v.toFixed(m.decimals))} ${m.unit}`;
    const was = h.existingValue !== undefined ? f(h.existingValue) : 'another value';
    return { ...h, reason: `${m.label} of ${h.obs.date.slice(0, 10)}: stored ${was}, ${app} now has ${f(h.obs.value)}.` };
  }
  if (h.kind === 'changed' && h.session) return { ...h, reason: `The workout of ${h.session.start.slice(0, 16).replace('T', ' ')} was changed in ${app}.` };
  if ((h.kind === 'out_of_range' || h.kind === 'unusual') && h.obs) return { ...h, reason: `${metric(h.obs.metric).label} from ${app}: ${h.reason}` };
  return h;
}

/** Held items of this sync replace any waiting under the same key; the rest stay. */
function mergePending(old: HeldItem[], fresh: HeldItem[]): HeldItem[] {
  const keys = new Set(fresh.map((h) => h.key));
  return [...old.filter((h) => !keys.has(h.key)), ...fresh];
}

/**
 * Ends a sync that has run past the limit. A timer alone is not enough: Android pauses a page's
 * timers while it is in the background, so the wall clock is checked again when the page comes back.
 */
function watchdog(run: number, startedAt: number): () => void {
  const check = () => {
    if (run === current && syncState.value.running && Date.now() - startedAt > SYNC_LIMIT_MS) {
      end(run, `The sync took longer than 3 minutes and was stopped.${where()} Tap Sync now to try again.`, 'timeLimit');
    }
  };
  const timer = setInterval(check, 5_000);
  const doc = typeof document === 'undefined' ? null : document;
  doc?.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    doc?.removeEventListener('visibilitychange', check);
  };
}

/**
 * Ends a running sync: a pending request to the app fails at once; if the sync is stuck elsewhere,
 * the card lets it go after a moment, so it never stays at SYNCING.
 */
function end(run: number, message: string, code: string): void {
  const storing = syncState.value.step === 'storing';
  abortShellRequests(message, code);
  if (storing) return void letGo(run, message, code);
  setTimeout(() => letGo(run, message, code), LET_GO_MS);
}

function letGo(run: number, message: string, code: string): void {
  if (run !== current || !syncState.value.running) return;
  current += 1;
  set({ ...IDLE, error: message, errorCode: code });
}

/** Stops the running sync; the app keeps its place, so the next sync sends the same records again. */
export function stopSync(): void {
  if (syncState.value.running) end(current, `Stopped.${where()} Nothing new from this sync is kept unless it was already being stored.`, 'stopped');
}

/** Opens Health Connect's permission screen, then syncs. */
export async function allowAccessAndSync(): Promise<void> {
  try {
    const granted = await askShellForAccess();
    if (!granted.length) {
      set({ error: 'No access was allowed.', errorCode: 'noAccess' });
      return;
    }
  } catch (e) {
    set({ error: e instanceof Error ? e.message : 'The permission screen did not open.', errorCode: null });
    return;
  }
  await runSync('button');
}

export async function runSync(trigger: SyncSummary['trigger']): Promise<SyncSummary | null> {
  if (syncState.value.running) return null;
  // On a fresh install the sync waits for onboarding, which sets where each kind of data comes from.
  if (trigger === 'open') {
    await setupSettled();
    if (onboardingPending()) return null;
  }
  const run = ++current;
  const startedAt = Date.now();
  set({ running: true, step: 'asking', received: 0, startedAt, error: null, errorCode: null });
  const stopWatching = watchdog(run, startedAt);
  /** The card's progress fields belong to the newest sync only. */
  const progress = (patch: Partial<SyncState>) => {
    if (run === current) set(patch);
  };
  let syncId: string | null = null;
  let stored = false;
  try {
    await loadSyncState();
    // 1.10: workouts keep their heart-rate curve. One full sync fills in the curves of workouts already stored.
    const curves = await getSetting<boolean>(HR_CURVES, false);
    const synced = (await getSetting<SyncSummary | null>(LAST, null)) !== null;
    // Only an Android app that sends curves (1.0.3 on lists "hrCurve" among its features) is asked for everything again.
    const sendsCurves = shell.peek()?.status?.features.includes('hrCurve') ?? false;
    // alpha.17: workouts stored before their calories were labelled (active or total) get the label only when
    // Health Connect sends them again, which only a full sync does. Asked for once, when such workouts exist.
    const labelsChecked = await getSetting<boolean>(KCAL_LABELS, false);
    const needLabels = !labelsChecked && synced && (await unlabelledWorkouts()) > 0;
    const full = (await getSetting<boolean>(FULL_NEXT, false)) || (!curves && synced && sendsCurves) || needLabels;
    const got = await requestSync(full, SYNC_LIMIT_MS, (received) => progress({ step: 'receiving', received }));
    syncId = got.id;
    progress({ step: 'storing', received: got.records.length });
    // Each kind from one app: a phone that synced before keeps its rule; a new one takes the app with the most data.
    const tally = addToTally(await getSetting<Tally>(TALLY, {}), got.records as HcRecord[]);
    const kept = await getSetting<HcSources | null>(SOURCES, null);
    const fresh = startsFresh(synced);
    const src: HcSources = kept ?? { choice: fresh ? MOST : LEGACY, from: fresh ? 'new' : 'legacy' };
    const choice = pinMost(src.choice, tally);
    const parsed = parseHealthConnect({ records: got.records as HcRecord[], deletedIds: got.deletedIds }, undefined, resolve(choice));
    const db = personalDb();
    const plan = await planImport(db, parsed);
    const news = plan.add.length + plan.addSessions.length + plan.replaceSessions.length + plan.replaceValues.length + (plan.addWorkoutHr?.length ?? 0);
    // A sync that brings nothing new leaves no empty batch behind.
    const result = news ? await commitImport(db, plan) : null;
    // Workouts stored before their calories were labelled get the label, with or without a batch.
    const labelled = news ? 0 : await applyLabels(db, plan);
    const summary: SyncSummary = {
      at: new Date().toISOString(),
      trigger,
      batchId: result ? result.batchId : null,
      readings: plan.add.length,
      workouts: plan.addSessions.length + plan.replaceSessions.length,
      alreadyStored: plan.duplicates + plan.sessionDuplicates,
      held: plan.held.length,
      skipped: plan.skipped.map((s) => `${s.what}: ${s.why}`)
    };
    const pending = mergePending(syncState.value.pending, plan.held.map(describe));
    await setSetting(PENDING, pending);
    await setSetting(TALLY, tally);
    if (!kept || JSON.stringify(choice) !== JSON.stringify(kept.choice)) await setSetting(SOURCES, { ...src, choice } satisfies HcSources);
    await setSetting(LAST, summary);
    if (full) await setSetting(FULL_NEXT, false);
    if (!curves && sendsCurves) await setSetting(HR_CURVES, true);
    if (!labelsChecked) await setSetting(KCAL_LABELS, true);
    if (news || labelled) touch();
    // What is stored is shown even by a sync that was let go.
    set({ last: summary, pending });
    progress({ step: 'confirming' });
    stored = true;
    await ackSync(syncId, true, { batchId: summary.batchId, stored: news });
    return summary;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'The sync failed.';
    syncId ??= (e as { syncId?: string }).syncId ?? null;
    if (stored) {
      // Stored, but the app did not hear so: it keeps its place, and the next sync's repeats are skipped.
      progress({ error: `The records are stored, but the Android app did not confirm: ${message}`, errorCode: 'notConfirmed' });
      return null;
    }
    if (syncId) await ackSync(syncId, false, { error: message }).catch(() => undefined);
    progress({ error: message, errorCode: e instanceof ShellError ? e.code : null });
    return null;
  } finally {
    stopWatching();
    progress({ ...IDLE });
  }
}

/** Keeps some waiting items and drops the rest of those decided; kept ones go in as one batch. */
export async function decidePending(keep: ReadonlySet<string>, decided: ReadonlySet<string>): Promise<void> {
  await loadSyncState();
  const items = syncState.value.pending.filter((h) => keep.has(h.key));
  if (items.length) {
    const plan: ImportPlan = {
      source: HC_SOURCE,
      sourceLabel: 'Health Connect',
      fileName: 'Health Connect: changes you kept',
      rowsRead: items.length,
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
      held: items,
      perMetric: {},
      skipped: [],
      warnings: []
    };
    await commitImport(personalDb(), plan, new Set(items.map((h) => h.key)));
    touch();
  }
  const pending = syncState.value.pending.filter((h) => !decided.has(h.key));
  await setSetting(PENDING, pending);
  set({ pending });
}

/** Workouts from Health Connect with calories but no label of what kind they are. */
async function unlabelledWorkouts(): Promise<number> {
  const rows = liveRows(await personalDb().sessions.toArray());
  return rows.filter((s) => !s.removed && viaHealthConnect(s) && s.kcal !== undefined && !s.kcalKind).length;
}

/** Undoes the last sync's batch; the next sync then asks the app for everything again. */
export async function undoLastSync(): Promise<void> {
  const last = syncState.value.last;
  if (!last?.batchId || last.undone) return;
  await undoImport(personalDb(), last.batchId);
  const next = { ...last, undone: true };
  await setSetting(LAST, next);
  await setSetting(FULL_NEXT, true);
  touch();
  set({ last: next });
}

/** Tests only. */
export function resetSyncForTests(): void {
  loaded = null;
  current = 0;
  syncState.value = { ...IDLE, error: null, errorCode: null, last: null, pending: [] };
}
