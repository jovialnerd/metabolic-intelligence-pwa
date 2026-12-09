import { signal } from '@preact/signals';
import { ensurePack, type PackState } from './pack-loader';

/** State of the data pack database (DB 1) for the whole app. */
export const packState = signal<PackState | { status: 'loading' }>({ status: 'loading' });

export async function startPack(): Promise<void> {
  packState.value = await ensurePack(import.meta.env.MODE);
}
