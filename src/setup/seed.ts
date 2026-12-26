import { personalDb } from '../data/personal';
import { getSetting, setSetting, touch } from '../data/settings';
import { commitImport, planImport } from '../import/pipeline';
import type { ParsedImport } from '../import/types';

/**
 * The staging baseline (1.10.0-alpha.23): a staging install that starts with no data brings in the two old
 * dashboard pages, as read on Nova's computer, so the first open already has them. Staging builds only: the
 * production build does not contain this file (src/setup/setup.ts loads it behind the build mode).
 *
 * The seed is not in the app's code or the repository. scripts/staging-seed.ts writes it on the computer from the
 * pages in local-data/, and it is added to the staging release ZIP there, as seed/staging-baseline.json. Each page
 * goes through the same import pipeline as a phone import: one batch each, listed in Past imports, undoable.
 * It is applied once: the mark stays even if the batches are undone.
 */

export const SEED_FILE = 'seed/staging-baseline.json';
export const SEED_KIND = 'mi-staging-seed';
const APPLIED = 'seed.applied';

export interface StagingSeed {
  kind: typeof SEED_KIND;
  version: 1;
  /** When the seed was made (ISO). */
  created: string;
  /** The pages as the dashboard adapter read them, in import order. */
  imports: ParsedImport[];
}

export interface SeedApplied {
  created: string;
  at: string;
  batches: number[];
}

export function isSeed(x: unknown): x is StagingSeed {
  if (!x || typeof x !== 'object') return false;
  const s = x as Partial<StagingSeed>;
  return (
    s.kind === SEED_KIND &&
    s.version === 1 &&
    typeof s.created === 'string' &&
    Array.isArray(s.imports) &&
    s.imports.length > 0 &&
    s.imports.every((p) => !!p && typeof p.source === 'string' && typeof p.fileName === 'string' && Array.isArray(p.observations) && Array.isArray(p.sessions) && Array.isArray(p.skipped) && Array.isArray(p.warnings))
  );
}

export const seedApplied = (): Promise<SeedApplied | null> => getSetting<SeedApplied | null>(APPLIED, null);

/**
 * Brings the seed in, unless it was applied before. The caller checks first that the install has no data.
 * No seed on the server, a page served in its place, or a file of another shape: nothing happens.
 */
export async function applySeed(url: string, fetcher: typeof fetch = fetch): Promise<SeedApplied | null> {
  if (await seedApplied()) return null;
  let seed: unknown;
  try {
    const res = await fetcher(url, { cache: 'no-store' });
    if (!res.ok) return null;
    seed = JSON.parse(await res.text());
  } catch {
    return null;
  }
  if (!isSeed(seed)) return null;
  const db = personalDb();
  const batches: number[] = [];
  for (const parsed of seed.imports) {
    // As a phone import with nothing ticked: values held for a decision are left out.
    const plan = await planImport(db, parsed);
    batches.push((await commitImport(db, plan)).batchId);
  }
  const applied: SeedApplied = { created: seed.created, at: new Date().toISOString(), batches };
  await setSetting(APPLIED, applied);
  touch();
  return applied;
}
