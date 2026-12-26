/**
 * Loads the lifestyle pack into memory (lifestyle phase 1). Staging builds carry its pointer and precache the file;
 * production builds carry none, so this returns "none" there. No screen uses it yet: phase 2 builds the Playbook.
 * The pack is read-only and never written to a database.
 */
import { sha256Hex } from '../data/pack-loader';
import { PORTED_FINGERPRINT, PORTED_FROM } from './engine';
import type { LifestylePack } from './types';

export type LifestylePointer = { pack: string; file: string; sha256: string; schema: number } | null;
export const BUNDLED_LIFESTYLE: LifestylePointer = __LIFESTYLE__;

export type LifestyleState = { status: 'none' } | { status: 'ready'; pack: LifestylePack } | { status: 'error'; message: string };

let cached: Promise<LifestyleState> | null = null;

/** Checks a pack's text against its pointer and against the formulas the engine was ported from. */
export async function checkLifestyle(text: string, pointer: NonNullable<LifestylePointer>): Promise<LifestyleState> {
  const sha = await sha256Hex(text);
  if (sha !== pointer.sha256) return { status: 'error', message: `The lifestyle pack ${pointer.file} is damaged (its checksum does not match).` };
  const pack = JSON.parse(text) as LifestylePack;
  if (pack.schema !== pointer.schema || pack.pack !== pointer.pack) return { status: 'error', message: `The lifestyle pack ${pointer.file} is not the one this app expects.` };
  // A pack built from a workbook whose formulas changed needs the engine ported again before it is used.
  const changed = Object.entries(PORTED_FINGERPRINT).filter(([k, v]) => pack.fingerprint[k as keyof typeof PORTED_FINGERPRINT] !== v);
  if (changed.length) return { status: 'error', message: `The lifestyle pack's formulas differ from workbook ${PORTED_FROM} in: ${changed.map(([k]) => k).join(', ')}.` };
  return { status: 'ready', pack };
}

export function loadLifestyle(pointer: LifestylePointer = BUNDLED_LIFESTYLE, base = import.meta.env.BASE_URL): Promise<LifestyleState> {
  if (!pointer) return Promise.resolve({ status: 'none' });
  cached ??= (async () => {
    try {
      const res = await fetch(`${base}data/${pointer.file}`);
      if (!res.ok) return { status: 'error', message: `The lifestyle pack could not be read (${res.status}).` } as const;
      return await checkLifestyle(await res.text(), pointer);
    } catch {
      return { status: 'error', message: 'The lifestyle pack could not be read.' } as const;
    }
  })();
  const p = cached;
  // A failed load is tried again next time.
  void p.then((s) => {
    if (s.status === 'error' && cached === p) cached = null;
  });
  return p;
}
