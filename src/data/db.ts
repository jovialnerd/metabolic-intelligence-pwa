import { Dexie, type EntityTable } from 'dexie';
import type { Category, GradedRow, Ingredient, LedgerEntry, Limit, Nutrient } from './pack-types';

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
  /** Set when the row came from a CSV import, so Undo can remove the batch. */
  batchId?: number;
}

export interface CheckIn {
  id?: number;
  date: string;
  hrvRmssdMs?: number;
  rhrBpm?: number;
  sleepScore?: number;
  sleepH?: number;
  readiness1to5?: number;
  source: string;
  batchId?: number;
}

export interface Session {
  id?: number;
  start: string;
  kind: string;
  durationMin?: number;
  load?: number;
  source: string;
  batchId?: number;
}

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
  undoneAt?: string;
}

export interface Setting {
  key: string;
  value: unknown;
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
