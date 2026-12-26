/**
 * Loads the signals pack (workbook v05: the skin AGE reading and early signals, 1.10.0-alpha.75) into memory, checked against the
 * pointer the build carries. Every build carries it (production too) and the service worker precaches the file.
 * Read-only.
 */
import { sha256Hex } from '../data/pack-loader';
import type { SignalsPack } from './types';

export type SignalsPointer = { pack: string; file: string; sha256: string; schema: number } | null;
export const BUNDLED_SIGNALS: SignalsPointer = __SIGNALS__;

export type SignalsState = { status: 'none' } | { status: 'ready'; pack: SignalsPack } | { status: 'error'; message: string };

let cached: Promise<SignalsState> | null = null;

/** Checks a pack's text against its pointer. */
export async function checkSignals(text: string, pointer: NonNullable<SignalsPointer>): Promise<SignalsState> {
  const sha = await sha256Hex(text);
  if (sha !== pointer.sha256) return { status: 'error', message: `The signals pack ${pointer.file} is damaged (its checksum does not match).` };
  const pack = JSON.parse(text) as SignalsPack;
  if (pack.schema !== pointer.schema || pack.pack !== pointer.pack) return { status: 'error', message: `The signals pack ${pointer.file} is not the one this app expects.` };
  return { status: 'ready', pack };
}

export function loadSignals(pointer: SignalsPointer = BUNDLED_SIGNALS, base = import.meta.env.BASE_URL): Promise<SignalsState> {
  if (!pointer) return Promise.resolve({ status: 'none' });
  cached ??= (async () => {
    try {
      const res = await fetch(`${base}data/${pointer.file}`);
      if (!res.ok) return { status: 'error', message: `The signals pack could not be read (${res.status}).` } as const;
      return await checkSignals(await res.text(), pointer);
    } catch {
      return { status: 'error', message: 'The signals pack could not be read.' } as const;
    }
  })();
  const p = cached;
  void p.then((s) => {
    if (s.status === 'error' && cached === p) cached = null;
  });
  return p;
}
