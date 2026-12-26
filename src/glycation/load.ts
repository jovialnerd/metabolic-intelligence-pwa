/**
 * Loads the glycation pack (workbook v05's AGE layer, 1.10.0-alpha.72) into memory. Staging builds carry its pointer
 * and precache the file; production builds carry none, so this returns "none" there. No screen reads it yet: the
 * glycation map (step 2), cooking and sourcing (step 3) and the skin reading (step 4) come next. Read-only.
 */
import { sha256Hex } from '../data/pack-loader';
import type { GlycationPack } from './types';

export type GlycationPointer = { pack: string; file: string; sha256: string; schema: number } | null;
export const BUNDLED_GLYCATION: GlycationPointer = __GLYCATION__;

export type GlycationState = { status: 'none' } | { status: 'ready'; pack: GlycationPack } | { status: 'error'; message: string };

let cached: Promise<GlycationState> | null = null;

/** Checks a pack's text against its pointer. */
export async function checkGlycation(text: string, pointer: NonNullable<GlycationPointer>): Promise<GlycationState> {
  const sha = await sha256Hex(text);
  if (sha !== pointer.sha256) return { status: 'error', message: `The glycation pack ${pointer.file} is damaged (its checksum does not match).` };
  const pack = JSON.parse(text) as GlycationPack;
  if (pack.schema !== pointer.schema || pack.pack !== pointer.pack) return { status: 'error', message: `The glycation pack ${pointer.file} is not the one this app expects.` };
  return { status: 'ready', pack };
}

export function loadGlycation(pointer: GlycationPointer = BUNDLED_GLYCATION, base = import.meta.env.BASE_URL): Promise<GlycationState> {
  if (!pointer) return Promise.resolve({ status: 'none' });
  cached ??= (async () => {
    try {
      const res = await fetch(`${base}data/${pointer.file}`);
      if (!res.ok) return { status: 'error', message: `The glycation pack could not be read (${res.status}).` } as const;
      return await checkGlycation(await res.text(), pointer);
    } catch {
      return { status: 'error', message: 'The glycation pack could not be read.' } as const;
    }
  })();
  const p = cached;
  void p.then((s) => {
    if (s.status === 'error' && cached === p) cached = null;
  });
  return p;
}
