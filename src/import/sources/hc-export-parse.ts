import { SqliteFile } from '../sqlite';
import { unpackToFile } from '../unpack';
import type { FileSource, ParsedImport, ParseOptions } from '../types';
import { HC_EXPORT_SOURCE, LEGACY, pinMost, resolve, snapshotTally } from './hc-choice';
import { HC_EXPORT_DB, readHcExport } from './hc-export';
import { parseHealthConnect } from './healthconnect';

/**
 * Reading Health Connect's export (loaded only when one is imported, in the import worker): unpack the database,
 * read its tables into Health Connect records, and run them through the same rules as the sync.
 */

const MB = 1024 * 1024;
/** A newest record older than this says the export has not run lately. */
const STALE_DAYS = 7;

export async function parseHcExport(src: FileSource, opts: ParseOptions = {}): Promise<ParsedImport> {
  const size = src.sizeOf(HC_EXPORT_DB);
  if (!src.openStream || size === undefined) throw new Error(`${HC_EXPORT_DB} is not in this ZIP.`);
  const stream = await src.openStream(HC_EXPORT_DB);
  const totalMb = Math.max(1, Math.round(size / MB));
  const file = await unpackToFile(stream, size, (done) => opts.onProgress?.(Math.round(done / MB), totalMb, 'MB unpacked'));
  try {
    const db = new SqliteFile(file);
    const { records } = readHcExport(db, { sessionsSince: opts.sessionsSince, onStep: (d, t) => opts.onProgress?.(d, t, 'kinds of data read') });
    const state = opts.hc ?? { sources: { choice: LEGACY, from: 'legacy' as const }, tally: {} };
    const tally = snapshotTally(state.tally, records);
    const choice = pinMost(state.sources.choice, tally);
    const from = resolve(choice);
    const parsed = parseHealthConnect({ records, deletedIds: [] }, src.fileName, from);
    const warnings = [...parsed.warnings];
    if (!records.length) warnings.push('This export holds no workouts, sleep or body readings. Health Connect’s first export can be empty: wait for the next one, then import that.');
    else {
      const newest = records.reduce((m, r) => {
        const t = Date.parse('end' in r ? r.end : r.time);
        return Number.isFinite(t) && t > m ? t : m;
      }, 0);
      const days = Math.floor((Date.now() - newest) / 86_400_000);
      if (newest && days > STALE_DAYS) warnings.push(`The newest record in this export is ${days} days old: check that Health Connect’s scheduled export is still on.`);
    }
    return {
      ...parsed,
      source: HC_EXPORT_SOURCE,
      sourceLabel: 'Health Connect export',
      removals: [],
      warnings,
      totalsWorkedOut: true,
      hc: { sources: { ...state.sources, choice }, tally }
    };
  } finally {
    file.close();
  }
}
