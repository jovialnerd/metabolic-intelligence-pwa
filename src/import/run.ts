import { CLOUD_HINT, isUnreadable } from './cloud';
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

const NOT_READ = 'Not a file this app reads. Choose the ZIP Withings or Polar emailed you, Health Connect’s export ZIP, one Withings CSV, a CSV made from one of the templates (morning check-ins, labs, DEXA, nutrition), or one of your old dashboard pages (.html).';

/** Pages re-saved by a browser wrap the HTML in another format and may have run the page's scripts first. */
const BROWSER_SAVED = /\.(mhtml|mht|webarchive)$/i;

/** Step 2: open the picked file (an archive's index only) and say what it is. */
export async function recogniseFile(file: File): Promise<Recognised | { error: string }> {
  if (/\.icloud$/i.test(file.name)) return { error: `${file.name} is a placeholder for a file in iCloud, not the file itself. ${CLOUD_HINT}` };
  if (BROWSER_SAVED.test(file.name)) return { error: `${file.name} is a page re-saved by a browser, which this app can't read. Copy the dashboard's original .html file to the phone and choose that.` };
  if (file.size === 0) return { error: `${file.name} arrived empty: the phone did not hand over its content, which happens when a file is still only in the cloud. ${CLOUD_HINT}` };
  let src: FileSource;
  try {
    src = await openSource(file, file.name);
  } catch (err) {
    if (isUnreadable(err)) return { error: `The phone could not read ${file.name}. ${CLOUD_HINT}` };
    return { error: err instanceof Error ? err.message : String(err) };
  }
  const hit = recognise(src);
  if (!hit) {
    if (/\.zip$/i.test(file.name) && src.kind !== 'zip') return { error: `${file.name} is named like a ZIP, but what the phone handed over is not a ZIP archive. ${CLOUD_HINT}` };
    return { error: NOT_READ };
  }
  return { file, src, adapter: hit.adapter, confidence: hit.confidence, summary: hit.adapter.summarise(src) };
}

/** Step 3: parse in a worker so a large archive never blocks the page; falls back to this thread without Worker. */
export function parseFile(r: Recognised, options: Omit<ParseOptions, 'onProgress'>, onProgress: (done: number, total: number, unit?: string) => void): Promise<ParsedImport> {
  if (typeof Worker === 'undefined') return adapterById(r.adapter.id).parse(r.src, { ...options, onProgress });
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<ParseMessage>) => {
      const m = e.data;
      if (m.type === 'progress') onProgress(m.done, m.total, m.unit);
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
