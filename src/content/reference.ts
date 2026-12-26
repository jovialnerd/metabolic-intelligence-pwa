import type { JsValue } from '../legacy/js-literal';
import type { LegacyKind, LegacySnapshot } from '../legacy/snapshot';

/**
 * The app's built-in reference content (src/content/reference-v1.json, made by
 * scripts/reference-pack.mts): the Library's biology tables (AGING_DATA, TIMELINE_DATA,
 * VICIOUS_CYCLES) and the RFD protocols, taken from the old dashboards with nothing personal in
 * them. It loads only when a screen that shows it opens, and is cached for offline use like the
 * rest of the app.
 *
 * An imported dashboard still wins: on a phone that imported one, its own tables are shown, as
 * before. The day plans, Health Score and the stack audit read the imported dashboard only: they
 * hold personal values (doses, meals, form inputs) that are never built in.
 */
export interface Reference {
  version: number;
  date: string;
  bioage: Record<string, JsValue>;
  metabolic: Record<string, JsValue>;
}

export const REFERENCE_KEYS: Record<LegacyKind, readonly string[]> = {
  bioage: ['AGING_DATA', 'TIMELINE_DATA', 'VICIOUS_CYCLES'],
  metabolic: ['RFD_PROTOCOLS']
};

let loading: Promise<Reference> | null = null;

export function loadReference(): Promise<Reference> {
  return (loading ??= import('./reference-v1.json').then((m) => (m.default ?? m) as unknown as Reference));
}

/** The tables a screen shows, and where they came from. */
export interface ReferenceTables {
  consts: Record<string, JsValue>;
  from: 'import' | 'built-in';
  /** The imported file's name, for "Text from your dashboard (…)". */
  fileName?: string;
  version?: number;
}

/** Your imported dashboard's tables when there is one; otherwise the built-in reference. */
export async function referenceTables(snap: LegacySnapshot | null, kind: LegacyKind): Promise<ReferenceTables> {
  if (snap) return { consts: snap.consts, from: 'import', fileName: snap.fileName };
  const r = await loadReference();
  return { consts: r[kind], from: 'built-in', version: r.version };
}
