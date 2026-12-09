import type { PersonalDB, Setting } from '../data/db';
import type { JsValue } from './js-literal';

export type LegacyKind = 'bioage' | 'metabolic';

export interface ProtocolItem {
  inputId: string;
  name: string;
  category: string;
  dose: number;
  unit: string;
}

/** What one old-dashboard import keeps, on this device only. */
export interface LegacySnapshot {
  kind: LegacyKind;
  title: string;
  fileName: string;
  importedAt: string;
  batchId?: number;
  /** Form inputs as saved in the file: value, and the default where the field had one. */
  inputs: Record<string, { value: string; default?: string }>;
  /** BioAge dashboard only: the supplement doses (SUPP_MAP inputs). */
  protocol: ProtocolItem[];
  /** Reference data read from the file's scripts (never run), by constant name. */
  consts: Record<string, JsValue>;
}

export const LEGACY_PREFIX = 'legacy:';

export function snapshotKey(kind: LegacyKind, batchId: number): string {
  return `${LEGACY_PREFIX}${kind}:${batchId}`;
}

/** The latest stored snapshot of a dashboard, or null if none was imported (or all were undone). */
export async function latestSnapshot(db: PersonalDB, kind: LegacyKind): Promise<LegacySnapshot | null> {
  const rows = await db.settings.where('key').startsWith(`${LEGACY_PREFIX}${kind}:`).toArray();
  const snaps = rows.map((r: Setting) => r.value as LegacySnapshot).filter((s) => s && s.kind === kind);
  snaps.sort((a, b) => (b.batchId ?? 0) - (a.batchId ?? 0));
  return snaps[0] ?? null;
}

/** A stable fingerprint of a snapshot's content (not its file name or import time). */
export function snapshotFingerprint(s: Pick<LegacySnapshot, 'kind' | 'inputs' | 'protocol' | 'consts'>): string {
  const text = JSON.stringify([s.kind, s.inputs, s.protocol, s.consts]);
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) {
    h ^= text.charCodeAt(k);
    h = Math.imul(h, 16777619);
  }
  return `${text.length}-${(h >>> 0).toString(16)}`;
}
