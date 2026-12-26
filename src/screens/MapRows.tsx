import type { MarkerLog } from '../data/db';
import type { Category, Tier } from '../data/pack-types';
import { measuredCount, slots } from '../markers/categories';
import { isUndated } from '../markers/dates';
import { easiestTier, TIER_WORD } from '../markers/families';
import { freshness, whenText } from '../markers/provenance';
import { StatusDot } from './FocusCards';

/**
 * One category as a row of a Map list (navigation build 3, 1.10.0-alpha.43; boards 88 and 95): its number and name,
 * whether it is measured and how fresh that is, or the easiest way to measure it, and how it links to the capacity.
 */

export interface CatState {
  measured: number;
  listed: number;
  /** The newest measured reading of any of its markers (dated before undated). */
  last: MarkerLog | null;
  easiest: Tier;
}

export function catState(c: Category, latest: Map<string, MarkerLog>): CatState {
  const { measured, listed } = measuredCount(c, latest);
  let last: MarkerLog | null = null;
  for (const s of slots(c))
    for (const m of s.metrics) {
      const r = latest.get(m);
      if (!r || r.estimate) continue;
      const older = !last || (isUndated(last.date) && !isUndated(r.date)) || (isUndated(last.date) === isUndated(r.date) && r.date > last.date);
      if (older) last = r;
    }
  return { measured, listed, last, easiest: easiestTier(c.markers) };
}

/**
 * "Measured today · 2 of 5 markers", with "due now" or "overdue" when a new reading is due; "Not measured yet", with the
 * easiest way to measure it unless a tier chip beside the row already says so.
 */
export function freshLine(st: CatState, today: string, easiest = true): { text: string; due: boolean } {
  if (!st.measured || !st.last) return { text: easiest ? `Not measured yet · easiest: ${TIER_WORD[st.easiest]}` : 'Not measured yet', due: false };
  const when = whenText(st.last.date, today);
  const f = freshness(st.last, today);
  const due = f.status === 'due' || f.status === 'overdue';
  return { text: `Measured${when === 'undated' ? ', undated' : ` ${when}`}${due ? ` · ${f.text}` : ''} · ${st.measured} of ${st.listed} markers`, due };
}

export function CatRow({ c, st, today, href, note, noteId, chip, testid }: { c: Category; st: CatState; today: string; href: string; note?: string; noteId?: string; chip?: boolean; testid: string }) {
  const f = freshLine(st, today, !chip);
  return (
    <a class="sysrow maprow" href={href} data-testid={testid} data-measured={st.measured ? 'yes' : 'no'}>
      <span class={`maprow__n${st.measured ? ' maprow__n--on' : ''}`} aria-hidden="true">{c.id}</span>
      <span class="sysrow__name">
        <b>{c.name}</b>
        <span class={`sysrow__sig${st.measured ? '' : ' sysrow__sig--muted'}${f.due ? ' maprow__due' : ''}`} data-testid={`${testid}-fresh`}>
          <StatusDot tone={st.measured ? (f.due ? 'watch' : 'good') : 'none'} />
          {f.text}
        </span>
        {note && <span class="small" data-testid={noteId}>{note}</span>}
      </span>
      {chip && <span class={`maptier maptier--${st.easiest}`}>{TIER_WORD[st.easiest]}</span>}
    </a>
  );
}
