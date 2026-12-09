import { signal } from '@preact/signals';
import { ensurePack, type PackState } from './pack-loader';
import { readPack } from './pack-read';
import type { DataPack } from './pack-types';

/** State of the data pack database (DB 1) for the whole app. */
export const packState = signal<PackState | { status: 'loading' }>({ status: 'loading' });

/** The pack itself, in memory once loaded (null until then, or if there is none). */
export const pack = signal<DataPack | null>(null);

export async function startPack(): Promise<void> {
  const state = await ensurePack(import.meta.env.MODE);
  packState.value = state;
  if (state.status === 'ready') pack.value = await readPack(state.db);
}
