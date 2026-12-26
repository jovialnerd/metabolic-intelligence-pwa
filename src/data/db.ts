import type { LifestyleAnswer } from '../lifestyle/types';
import { Dexie, type EntityTable } from 'dexie';
import type { Category, GradedRow, Ingredient, LedgerEntry, Limit, Nutrient } from './pack-types';
import type { SignKey, Signs } from '../skin/signs';

/**
 * Two databases on purpose (see the Architecture board):
 * - DB 1, the data pack: read-only, one database per pack version, replaced whole.
 * - DB 2, personal: the user's own logs and stack. A data pack never touches it.
 *
 * Staging builds (vite build --mode staging) prefix every name with "mi-staging-",
 * so a staging copy uploaded to the production subdomain cannot read or migrate
 * the real personal database.
 */

export function dbPrefix(mode: string): string {
  return mode === 'staging' ? 'mi-staging-' : 'mi-';
}

export function packDbName(mode: string, packVersion: string): string {
  return `${dbPrefix(mode)}pack-${packVersion}`;
}

export function personalDbName(mode: string): string {
  return `${dbPrefix(mode)}personal`;
}

// ---------- Personal data (DB 2) ----------

/** Measurability tier: R routine lab, S specialty, F home or field device, X research only. */
export type Tier = 'R' | 'S' | 'F' | 'X';

export interface MarkerLog {
  id?: number;
  /** Metric id from the metric registry, e.g. "albumin", "weight". */
  metric: string;
  /** ISO date or date-time, local time unless an offset is given. */
  date: string;
  /** Value in the metric's SI unit. */
  value: number;
  unit: string;
  /** The value and unit as typed or imported, kept beside the normalised value. */
  originalValue?: number | string;
  originalUnit?: string;
  /** e.g. "lifelabs", "withings", "polar", "dexa", "dashboard-import", "manual". */
  source: string;
  tier: Tier;
  /** True for estimates and old defaults: never unlocks a bio-age method. */
  estimate?: boolean;
  /** The source's own id (Health Connect: "hc:" + its record id). */
  externalId?: string;
  /** A tombstone: the row it supersedes was deleted at the source, and the user agreed to remove it. */
  removed?: boolean;
  /** Lab that reported it (LifeLabs…), the report's reference range in the stored unit, and whether the draw was fasting. */
  lab?: string;
  refLow?: number;
  refHigh?: number;
  fasting?: boolean;
  /** Set when the row came from a CSV import, so Undo can remove the batch. */
  batchId?: number;
  /**
   * Id of an older row with the same key (metric, date, source) that this row replaces,
   * kept when an import brought a changed value and the user chose the new one.
   * Rows stay append-only: the old row is never edited, and Undo brings it back.
   */
  supersedes?: number;
  /** Why the user was asked before this row was kept (out of range, device error). */
  note?: string;
  /** A skin AGE reading's "before a reading" items that did not hold (1.10.0-alpha.75): kept, and marked. */
  conditions?: string;
}

/**
 * One morning check-in: records that it was done, with the note typed that morning.
 * Its numbers (HRV, sleep, readiness…) are markerLogs rows with the same date.
 */
export interface CheckIn {
  id?: number;
  /** The morning, YYYY-MM-DD (Polar's "night" date for the night before). */
  date: string;
  note?: string;
  /** "Feeling unwell?" (1.10.0-alpha.36): true for yes, false for no; absent when not answered. */
  unwell?: boolean;
  /** Symptoms ticked (src/today/symptoms.ts ids). */
  symptoms?: string[];
  /** The weekly health check (source 'weekly', 1.10.0-alpha.36; src/today/weekly.ts). */
  weekly?: { q: (number | null)[]; kind?: string; where?: string; score: number };
  source: string;
  batchId?: number;
  supersedes?: number;
}

export interface Session {
  id?: number;
  /** Local start time, with the UTC offset when the source gives one. */
  start: string;
  end?: string;
  /** Sport or session type, e.g. "polar:49" until sports are named. */
  kind: string;
  durationMin?: number;
  /** Training load on the source's own scale (Polar cardio load). */
  load?: number;
  /**
   * Not stored: set when sessions are read (src/train/cardio.ts). 'polar' is Polar's own Cardio Load from its export;
   * 'hr' is the same formula worked out here from the stored heart-rate curve.
   */
  loadFrom?: 'polar' | 'hr';
  /** Polar's Muscle Load, kJ of mechanical work from running or cycling power (export only). */
  muscleLoad?: number;
  /**
   * Polar's physical settings when the session was recorded (export only): maximum and resting heart rate and the
   * Banister weighting curve Polar used (A or B), so Cardio Load here matches Polar's.
   */
  phys?: { max?: number; rest?: number; curve?: 'a' | 'b' };
  kcal?: number;
  /** Which calories Health Connect passed on: Polar's active calories, or its total when there is no active figure. */
  kcalKind?: 'active' | 'total';
  /** The workout's total calories when Health Connect also has its active ones (1.10.0-alpha.50): `kcal` is then the active figure. */
  kcalTotal?: number;
  hrAvg?: number;
  hrMax?: number;
  /** Polar perceived load (RPE × minutes) and the RPE given. */
  perceivedLoad?: number;
  rpe?: string;
  distanceM?: number;
  device?: string;
  /** The source's own id for the session (Health Connect: "hc:" + its record id). */
  externalId?: string;
  /** A tombstone: the session it supersedes was deleted at the source, and the user agreed to remove it. */
  removed?: boolean;
  source: string;
  batchId?: number;
  supersedes?: number;
}

/** A workout's heart-rate curve (src/import/types.ts WorkoutHr), kept by the workout's Health Connect id. */
export interface WorkoutHrRow {
  key: string;
  start: string;
  step: number;
  bpm: number[];
  batchId?: number;
}

/**
 * A night's sleep stages in time order (1.10.0-alpha.50), for the day strip on Today: Health Connect's stages, as
 * seconds from the night's start. The night's totals stay in markerLogs; this only says when each stage was.
 */
export interface SleepStagesRow {
  /** The night's externalId ("hc:" + Health Connect's record id). */
  key: string;
  /** The night's date: the local date it ended. */
  date: string;
  /** Local start time with its offset, as sessions store it. */
  start: string;
  /** [from, to, stage] triples, seconds from `start`; stage 'l' light, 'd' deep, 'r' REM, 's' asleep (no stage), 'w' awake. */
  segs: [number, number, SleepStage][];
  batchId?: number;
}

export type SleepStage = 'l' | 'd' | 'r' | 's' | 'w';

export interface NutritionDay {
  id?: number;
  date: string;
  source: string;
  kcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  fibreG?: number;
  epaDhaG?: number;
  mgMg?: number;
  znMg?: number;
  vitcMg?: number;
  seUg?: number;
  batchId?: number;
}

export interface StackItem {
  id?: number;
  /** Date the dose takes effect; history is kept by adding rows, never editing them. */
  effectiveDate: string;
  ingredientId: string;
  product: string;
  dose: number;
  unit: string;
  window: string;
  nsf: 'Y' | 'N' | 'food';
  status: 'active' | 'stopped';
  reason?: string;
  batchId?: number;
}

export interface DoseTaken {
  id?: number;
  date: string;
  ingredientId: string;
  window: string;
  taken: boolean;
}

export interface ImportBatch {
  id?: number;
  createdAt: string;
  source: string;
  fileName: string;
  rowsRead: number;
  rowsAdded: number;
  duplicates: number;
  held: number;
  /** Held rows the user chose to keep, and workouts added. */
  heldKept?: number;
  sessionsAdded?: number;
  /** "form" for a typed check-in; file imports leave it unset. */
  kind?: 'file' | 'form';
  undoneAt?: string;
}

export interface Setting {
  key: string;
  value: unknown;
}

/** One accepted skin check (Skin, Phase 1): when, how it passed the gates, and its face crop. */
/** Skin, Phase 2: the week's three taps. Sun hours as a band; SPF days out of 7; any of dry, oily, irritated. */
export type SunBand = '0' | 'lt1' | '1-3' | '3-6' | 'gt6';
export interface SkinDrivers { sun?: SunBand; spfDays?: number; symptoms: string[] }

/** Skin, Phase 2: a repeat-capture session (10 photos minutes apart) that sets each sign's noise. No photos kept. */
export interface SkinSession {
  id?: number;
  startedAt: string;
  endedAt: string;
  /** SIGN_RULES the values were read under; a session only sets the noise for checks under the same rules. */
  rules: string;
  values: Record<SignKey, number>[];
  app: string;
}

export interface SkinCheck {
  id?: number;
  /** Local date-time, YYYY-MM-DDTHH:MM:SS. */
  date: string;
  /** The gate values at the shutter: eye span, head turn (°), cheek light ratio, sharpness. */
  gates: { eyeSpan: number; turn: number; lightRatio: number; sharpness: number };
  /** The frame size the camera gave, and the detector that ran. */
  frame: { w: number; h: number };
  detector: string;
  /** The aligned face crop in skinPhotos; photos stay out of the backup unless chosen. */
  photoId?: number;
  /** App version that took it, so later measures know which pipeline cut the crop. */
  app: string;
  /** Phase 2: the four signs, read from the stored crop under signs.rules. */
  signs?: Signs;
  /** Phase 2: the week's three taps, if answered. */
  drivers?: SkinDrivers;
}

export interface SkinPhoto {
  id?: number;
  blob: Blob;
}

export type PersonalDB = Dexie & {
  markerLogs: EntityTable<MarkerLog, 'id'>;
  checkIns: EntityTable<CheckIn, 'id'>;
  sessions: EntityTable<Session, 'id'>;
  nutritionLog: EntityTable<NutritionDay, 'id'>;
  stackConfig: EntityTable<StackItem, 'id'>;
  doseLog: EntityTable<DoseTaken, 'id'>;
  imports: EntityTable<ImportBatch, 'id'>;
  settings: EntityTable<Setting, 'key'>;
  skinChecks: EntityTable<SkinCheck, 'id'>;
  skinPhotos: EntityTable<SkinPhoto, 'id'>;
  skinSessions: EntityTable<SkinSession, 'id'>;
  workoutHr: EntityTable<WorkoutHrRow, 'key'>;
  sleepStages: EntityTable<SleepStagesRow, 'key'>;
  lifestyleAnswers: EntityTable<LifestyleAnswer, 'id'>;
};

export function openPersonalDb(mode: string): PersonalDB {
  const db = new Dexie(personalDbName(mode)) as PersonalDB;
  // Schema changes add a new version(n) block; never edit an old one.
  db.version(1).stores({
    markerLogs: '++id, [metric+date], metric, date, source, batchId',
    checkIns: '++id, date, source, batchId',
    sessions: '++id, start, source, batchId',
    nutritionLog: '++id, [date+source], date, batchId',
    stackConfig: '++id, [ingredientId+effectiveDate], effectiveDate, batchId',
    doseLog: '++id, [date+ingredientId+window], date',
    imports: '++id, createdAt, source',
    settings: 'key'
  });
  // 1.10: skin checks and their face crops (photos kept apart so the backup can leave them out).
  db.version(2).stores({ skinChecks: '++id, date', skinPhotos: '++id' });
  db.version(3).stores({ skinSessions: '++id, startedAt' });
  db.version(4).stores({ workoutHr: '&key, batchId' });
  // 1.10.0-alpha.50: each night's stages in time order, for the day strip (board 117).
  db.version(5).stores({ sleepStages: '&key, date, batchId' });
  // 1.10.0-alpha.59: answers to the habits, safety and monthly check-in questions (lifestyle phase 1).
  db.version(6).stores({ lifestyleAnswers: '++id, key, date' });
  return db;
}

// ---------- Data pack (DB 1) ----------


export interface PackMeta {
  key: string;
  value: unknown;
}

export interface CompositionRow {
  ingredientId: string;
  nutrientId: string;
  perGram: number;
}

export type PackDB = Dexie & {
  meta: EntityTable<PackMeta, 'key'>;
  ingredients: EntityTable<Ingredient, 'id'>;
  nutrients: EntityTable<Nutrient, 'id'>;
  composition: EntityTable<CompositionRow, 'ingredientId'>;
  categories: EntityTable<Category, 'id'>;
  rows: EntityTable<GradedRow & { id?: number }, 'id'>;
  ledger: EntityTable<LedgerEntry & { id?: number }, 'id'>;
  limits: EntityTable<Limit, 'nutrientId'>;
  watchlist: EntityTable<Record<string, unknown> & { id?: number }, 'id'>;
  sources: EntityTable<Record<string, unknown> & { id: string }, 'id'>;
  notes: EntityTable<{ id: string; area: string | null; change: string | null; before: string | null; after: string | null; source: string | null }, 'id'>;
};

export function openPackDb(mode: string, packVersion: string): PackDB {
  const db = new Dexie(packDbName(mode, packVersion)) as PackDB;
  // One database per pack version, filled once and then only read.
  db.version(1).stores({
    meta: 'key',
    ingredients: 'id, verdict, grade, nsf',
    nutrients: 'id',
    composition: '[ingredientId+nutrientId], ingredientId, nutrientId',
    categories: 'id, panel, status',
    rows: '++id, categoryId, ingredientId',
    ledger: '++id, ingredientId, qualifies',
    limits: 'nutrientId',
    watchlist: '++id, ingredientId, categoryId',
    sources: 'id',
    notes: 'id'
  });
  return db;
}
