/**
 * Loads the kitchen pack (workbook v05's cooking and buying, 1.10.0-alpha.74) into memory, checked against the
 * pointer the build carries. Every build carries it (production too) and the service worker precaches the file.
 * Read-only.
 */
import { sha256Hex } from '../data/pack-loader';
import type { KitchenPack } from './types';

export type KitchenPointer = { pack: string; file: string; sha256: string; schema: number } | null;
export const BUNDLED_KITCHEN: KitchenPointer = __KITCHEN__;

export type KitchenState = { status: 'none' } | { status: 'ready'; pack: KitchenPack } | { status: 'error'; message: string };

let cached: Promise<KitchenState> | null = null;

/** Checks a pack's text against its pointer. */
export async function checkKitchen(text: string, pointer: NonNullable<KitchenPointer>): Promise<KitchenState> {
  const sha = await sha256Hex(text);
  if (sha !== pointer.sha256) return { status: 'error', message: `The kitchen pack ${pointer.file} is damaged (its checksum does not match).` };
  const pack = JSON.parse(text) as KitchenPack;
  if (pack.schema !== pointer.schema || pack.pack !== pointer.pack) return { status: 'error', message: `The kitchen pack ${pointer.file} is not the one this app expects.` };
  return { status: 'ready', pack };
}

export function loadKitchen(pointer: KitchenPointer = BUNDLED_KITCHEN, base = import.meta.env.BASE_URL): Promise<KitchenState> {
  if (!pointer) return Promise.resolve({ status: 'none' });
  cached ??= (async () => {
    try {
      const res = await fetch(`${base}data/${pointer.file}`);
      if (!res.ok) return { status: 'error', message: `The kitchen pack could not be read (${res.status}).` } as const;
      return await checkKitchen(await res.text(), pointer);
    } catch {
      return { status: 'error', message: 'The kitchen pack could not be read.' } as const;
    }
  })();
  const p = cached;
  void p.then((s) => {
    if (s.status === 'error' && cached === p) cached = null;
  });
  return p;
}
