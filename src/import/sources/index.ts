import type { FileSource, SourceAdapter } from '../types';
import { dashboard } from './dashboard';
import { labs } from './labs';
import { dexa, nutrition } from './wide';
import { hcExport } from './hc-export-source';
import { morning } from './morning';
import { polar } from './polar';
import { stack } from './stack';
import { withings } from './withings';

export const SOURCES: readonly SourceAdapter[] = [withings, polar, hcExport, morning, dashboard, labs, dexa, nutrition, stack];

/** Best matching source for an opened file, or null when nothing recognises it with confidence ≥ 0.5. */
export function recognise(src: Pick<FileSource, 'kind' | 'names' | 'firstLines' | 'head'>): { adapter: SourceAdapter; confidence: number } | null {
  let best: { adapter: SourceAdapter; confidence: number } | null = null;
  for (const adapter of SOURCES) {
    const confidence = adapter.recognise(src);
    if (confidence >= 0.5 && (!best || confidence > best.confidence)) best = { adapter, confidence };
  }
  return best;
}

export function adapterById(id: string): SourceAdapter {
  const a = SOURCES.find((s) => s.id === id);
  if (!a) throw new Error(`Unknown source: ${id}`);
  return a;
}
