import { useMemo } from 'preact/hooks';
import type { MarkerLog } from '../data/db';
import { liveRows } from '../import/pipeline';
import { formatDay } from '../markers/dates';
import { vascular, type Est } from '../markers/vascular';
import { localDay } from '../ui/day';

const n = (e: Est) => Math.round(e.age);

/**
 * My Focus › Biological age: vascular age as one more tile beside PhenoAge, KDM and DEXA. The same model as the
 * Vascular age card (src/markers/vascular.ts), so both show the same number. An estimate with its range, never a
 * difference from calendar age, and it never changes the card's headline. Loaded on first use, outside the shell.
 */
export function VascularTile({ rows }: { rows: MarkerLog[] }) {
  const v = useMemo(() => vascular(liveRows(rows), localDay()), [rows]);
  if (v.kind !== 'ok') return null;
  const r = v.r;
  return (
    <a class={`btile btile--vascular${r.stale ? ' btile--stale' : ''}`} href="#/markers/bioage/vascular" data-testid="bio-vascular">
      <span class="btile__name">Vascular</span>
      <span class="btile__age"><small>{r.est.clamp < 0 ? 'under' : r.est.clamp > 0 ? 'over' : 'about'} </small>{n(r.est)}<small> y</small></span>
      <span class="btile__note">estimate · could be {n(r.lo)}–{n(r.hi)}</span>
      <span class="btile__note">{formatDay(r.last)}</span>
    </a>
  );
}
