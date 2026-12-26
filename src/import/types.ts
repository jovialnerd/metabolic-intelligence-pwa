import type { Tier } from '../data/db';

/** One dated value of one metric, already in the metric's canonical unit. */
export interface Observation {
  metric: string;
  /** Local date (YYYY-MM-DD) or date-time (YYYY-MM-DDTHH:MM:SS), with an offset only when the file gives one. */
  date: string;
  value: number;
  unit: string;
  originalValue?: number | string;
  originalUnit?: string;
  source: string;
  tier: Tier;
  estimate?: boolean;
  lab?: string;
  refLow?: number;
  refHigh?: number;
  fasting?: boolean;
  /** A skin AGE reading's "before a reading" items that did not hold (1.10.0-alpha.75). */
  conditions?: string;
  /** Set when the file itself flags the reading (e.g. the scale reported an error): held for the user. */
  quality?: string;
  /** The source's own id for the reading (Health Connect: "hc:" + its record id), to apply its edits and deletions. */
  externalId?: string;
}

/** One workout, as it will be stored in `sessions`. */
/**
 * A workout's heart-rate curve: the mean beats per minute in each `step`-second slot from `start`, 0 where the watch
 * sent nothing. Kept beside the workout (by its Health Connect id), not in it, so a curve never makes a stored workout
 * look changed.
 */
export interface WorkoutHr {
  key: string;
  start: string;
  step: number;
  bpm: number[];
}

/** A night's stages in time order (Health Connect): see SleepStagesRow in src/data/db.ts. */
export interface SleepStages {
  key: string;
  date: string;
  start: string;
  segs: [number, number, import('../data/db').SleepStage][];
}

export interface SessionRecord {
  source: string;
  start: string;
  end?: string;
  kind: string;
  durationMin?: number;
  load?: number;
  kcal?: number;
  kcalKind?: 'active' | 'total';
  /** Total calories beside the active ones in `kcal` (Health Connect, 1.10.0-alpha.50). */
  kcalTotal?: number;
  hrAvg?: number;
  hrMax?: number;
  perceivedLoad?: number;
  rpe?: string;
  distanceM?: number;
  device?: string;
  externalId?: string;
  /** Polar's Muscle Load, kJ (export only). */
  muscleLoad?: number;
  /** Polar's physical settings for the session's Cardio Load (export only): see Session.phys. */
  phys?: { max?: number; rest?: number; curve?: 'a' | 'b' };
}

/** A morning check-in record (the note; its numbers are observations). */
export interface CheckInRecord {
  date: string;
  note?: string;
  source: string;
  /** "Feeling unwell?" answered (1.10.0-alpha.36): true for yes, false for no; absent when not answered. */
  unwell?: boolean;
  /** What was ticked (src/today/symptoms.ts ids). */
  symptoms?: string[];
  /** The weekly health check's answers and total (source 'weekly'; src/today/weekly.ts). */
  weekly?: { q: (number | null)[]; kind?: string; where?: string; score: number };
}

export interface SkippedPart {
  what: string;
  count: number;
  why: string;
}

/** One dated dose from stack.csv, as written; matched to a data-pack ingredient when the import is planned. */
export interface StackRecord {
  effectiveDate: string;
  /** Ingredient id (I01) or name, as written in the file. */
  ingredient: string;
  /** Dose in grams (0 for a stopped item). */
  doseG: number;
  /** Dose window id; blank means the data pack's window. */
  window?: string;
  status: 'active' | 'stopped';
  product?: string;
  reason?: string;
}

/** What an adapter read from a file, before it is compared with the database. */
export interface ParsedImport {
  source: string;
  sourceLabel: string;
  fileName: string;
  /** Records read from the parts of the file that are imported (rows, nights, tests, workouts). */
  rowsRead: number;
  observations: Observation[];
  sessions: SessionRecord[];
  /** External ids of readings and workouts the source has deleted since the last sync (Health Connect). */
  removals?: string[];
  checkIns?: CheckInRecord[];
  /** Dated dose changes (stack.csv). */
  stack?: StackRecord[];
  /** Heart-rate curves of the workouts in this import (Health Connect). */
  workoutHr?: WorkoutHr[];
  /** Each night's stages in time order (Health Connect, 1.10.0-alpha.50). */
  sleepStages?: SleepStages[];
  /** Old-dashboard snapshots, kept whole on this device. */
  snapshots?: import('../legacy/snapshot').LegacySnapshot[];
  /**
   * The workouts' heart-rate, calorie and distance totals were worked out here from the samples (Health Connect's
   * export), not by Health Connect: for a workout already stored, a difference only within rounding is no change.
   */
  totalsWorkedOut?: boolean;
  /** Health Connect's export: the source choice and tally to store once the import is saved. */
  hc?: HcState;
  skipped: SkippedPart[];
  warnings: string[];
}

/** A file opened for import: a ZIP archive or a single CSV. */
export interface FileSource {
  kind: 'zip' | 'csv';
  fileName: string;
  /** Entry names (for a CSV, just its own name). */
  names: string[];
  /** First line of a single CSV, for recognising it by its header. Empty for archives. */
  firstLines: Record<string, string>;
  /** First 8 KB of a single text file (for recognising an HTML page by its title). Empty for archives. */
  head?: string;
  readText(name: string): Promise<string>;
  /** An archive entry's bytes, unpacked as they stream (archives only): for entries too large to read as text. */
  openStream?(name: string): Promise<ReadableStream<Uint8Array>>;
  /** Uncompressed size in bytes, when known. */
  sizeOf(name: string): number | undefined;
}

export interface ParseOptions {
  /** Only workouts on or after this date (YYYY-MM-DD) are read. */
  sessionsSince?: string;
  /** What is being counted ("files" when not given): "MB unpacked", "kinds of data read". */
  onProgress?: (done: number, total: number, unit?: string) => void;
  /** Health Connect's export: where each kind of data comes from, as stored on this phone (src/app/hcsync.ts). */
  hc?: HcState;
}

/** The source choice and the records seen per app, as a Health Connect import reads and leaves them. */
export interface HcState {
  sources: import('./sources/hc-choice').HcSources;
  tally: import('./sources/hc-choice').Tally;
}

/** Shown on the Recognised step, before anything is unpacked. */
export interface SourceSummary {
  /** What the file is, when more specific than the adapter's label (e.g. "BioAge dashboard"). */
  title?: string;
  lines: string[];
  /** For sources with workouts: how many, and their date range from the file names. */
  sessions?: { count: number; first: string; last: string };
}

export interface SourceAdapter {
  id: string;
  label: string;
  /** 0 (not this source) to 1 (certain), from entry names or a CSV header. */
  recognise(src: Pick<FileSource, 'kind' | 'names' | 'firstLines' | 'head'>): number;
  summarise(src: Pick<FileSource, 'kind' | 'names' | 'sizeOf' | 'firstLines' | 'head'>): SourceSummary;
  parse(src: FileSource, opts?: ParseOptions): Promise<ParsedImport>;
}

export function basename(name: string): string {
  const i = name.lastIndexOf('/');
  return i < 0 ? name : name.slice(i + 1);
}
