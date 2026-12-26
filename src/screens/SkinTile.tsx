import { useMemo } from 'preact/hooks';
import { STATE_WORD } from '../insights/words';
import { formatDay } from '../markers/dates';
import { useSkin } from '../skin/data';
import { skinState } from '../skin/state';
import { localDay } from '../ui/day';

/**
 * My Focus › Biological age (staging): Skin as one more tile, with the state word and the date of the last check.
 * The same state as the Skin card and its detail (src/skin/state.ts). No age before Phase 4 passes its gate, and it
 * never changes the card's headline. Nothing shows before your first check. Loaded on first use, outside the shell.
 */
export function SkinTile() {
  const d = useSkin();
  const s = useMemo(() => (d ? skinState(d.checks, d.session, d.profile, localDay()) : null), [d]);
  if (!s?.latest) return null;
  // 1.10.0-alpha.58: a word too long for one tile ("Accomplishment") takes two columns instead of being cut
  const wide = STATE_WORD[s.card].split(' ').some((w) => w.length > 10);
  return (
    <a class={`btile btile--skin${wide ? ' btile--wide' : ''}${s.stale ? ' btile--stale' : ''}`} href="#/markers/bioage/skin" data-testid="bio-skin">
      <span class="btile__name">Skin</span>
      <span class="btile__word">{STATE_WORD[s.card]}</span>
      {s.moved && <span class="btile__note">{s.headline}</span>}
      <span class="btile__note">{formatDay(s.latest.date.slice(0, 10))}</span>
    </a>
  );
}
