import { openSource } from './source';
import { adapterById, recognise } from './sources';
import type { ParseMessage, ParseRequest } from './parse.worker';
import type { FileSource, ParsedImport, ParseOptions, SourceAdapter, SourceSummary } from './types';

export interface Recognised {
  file: File;
  src: FileSource;
  adapter: SourceAdapter;
  confidence: number;
  summary: SourceSummary;
}

/** Step 2: open the picked file (an archive's index only) and say what it is. */
export async function recogniseFile(file: File): Promise<Recognised | { error: string }> {
  let src: FileSource;
  try {
    src = await openSource(file, file.name);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
  const hit = recognise(src);
  if (!hit) return { error: 'Not a file this app reads. Choose the ZIP Withings or Polar emailed you, one Withings CSV, or a morning check-in CSV made from the template.' };
  return { file, src, adapter: hit.adapter, confidence: hit.confidence, summary: hit.adapter.summarise(src) };
}

/** Step 3: parse in a worker so a large archive never blocks the page; falls back to this thread without Worker. */
export function parseFile(r: Recognised, options: Omit<ParseOptions, 'onProgress'>, onProgress: (done: number, total: number) => void): Promise<ParsedImport> {
  if (typeof Worker === 'undefined') return adapterById(r.adapter.id).parse(r.src, { ...options, onProgress });
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<ParseMessage>) => {
      const m = e.data;
      if (m.type === 'progress') onProgress(m.done, m.total);
      else {
        w.terminate();
        if (m.type === 'done') resolve(m.parsed);
        else reject(new Error(m.message));
      }
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message || 'The import worker failed.'));
    };
    w.postMessage({ file: r.file, sourceId: r.adapter.id, options } satisfies ParseRequest);
  });
}
