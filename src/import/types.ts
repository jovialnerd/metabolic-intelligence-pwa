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
  /** Set when the file itself flags the reading (e.g. the scale reported an error): held for the user. */
  quality?: string;
}

/** One workout, as it will be stored in `sessions`. */
export interface SessionRecord {
  source: string;
  start: string;
  end?: string;
  kind: string;
  durationMin?: number;
  load?: number;
  kcal?: number;
  hrAvg?: number;
  hrMax?: number;
  perceivedLoad?: number;
  rpe?: string;
  distanceM?: number;
  device?: string;
  externalId?: string;
}

/** A morning check-in record (the note; its numbers are observations). */
export interface CheckInRecord {
  date: string;
  note?: string;
  source: string;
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
  checkIns?: CheckInRecord[];
  /** Dated dose changes (stack.csv). */
  stack?: StackRecord[];
  /** Old-dashboard snapshots, kept whole on this device. */
  snapshots?: import('../legacy/snapshot').LegacySnapshot[];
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
  /** Uncompressed size in bytes, when known. */
  sizeOf(name: string): number | undefined;
}

export interface ParseOptions {
  /** Only workouts on or after this date (YYYY-MM-DD) are read. */
  sessionsSince?: string;
  onProgress?: (done: number, total: number) => void;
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
