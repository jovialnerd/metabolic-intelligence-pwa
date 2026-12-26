import { signal } from '@preact/signals';
import { ensurePack, type PackState } from './pack-loader';
import { readPack } from './pack-read';
import type { DataPack } from './pack-types';
import { noteSwap } from '../stack/keep';
import { appPack } from '../content/app-text';

/** State of the data pack database (DB 1) for the whole app. */
export const packState = signal<PackState | { status: 'loading' }>({ status: 'loading' });

/** The pack itself, in memory once loaded (null until then, or if there is none). */
export const pack = signal<DataPack | null>(null);

let settle!: () => void;
/** Settles once the pack has loaded or failed to load: for work that needs it right after start. */
export const packSettled = new Promise<void>((r) => (settle = r));

export async function startPack(): Promise<void> {
  try {
    const state = await ensurePack(import.meta.env.MODE);
    packState.value = state;
    if (state.status === 'ready') {
      const p = appPack(await readPack(state.db));
      pack.value = p;
      if (state.replaced?.length) await noteSwap(p, state.replaced);
    }
  } finally {
    settle();
  }
}
