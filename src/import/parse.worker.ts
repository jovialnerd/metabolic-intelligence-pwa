/// <reference lib="webworker" />
import { openSource } from './source';
import { adapterById } from './sources';
import { CLOUD_HINT, isUnreadable } from './cloud';
import type { ParseOptions } from './types';

/** Parses an import file off the main thread; progress and the result are posted back. */
export interface ParseRequest {
  file: File;
  sourceId: string;
  options: Omit<ParseOptions, 'onProgress'>;
}

export type ParseMessage =
  | { type: 'progress'; done: number; total: number; unit?: string }
  | { type: 'done'; parsed: import('./types').ParsedImport }
  | { type: 'error'; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = async (e: MessageEvent<ParseRequest>) => {
  const { file, sourceId, options } = e.data;
  try {
    const src = await openSource(file, file.name);
    const parsed = await adapterById(sourceId).parse(src, {
      ...options,
      onProgress: (done, total, unit) => ctx.postMessage({ type: 'progress', done, total, unit } satisfies ParseMessage)
    });
    ctx.postMessage({ type: 'done', parsed } satisfies ParseMessage);
  } catch (err) {
    const message = isUnreadable(err) ? `The phone stopped handing over ${file.name} part-way. ${CLOUD_HINT}` : err instanceof Error ? err.message : String(err);
    ctx.postMessage({ type: 'error', message } satisfies ParseMessage);
  }
};
