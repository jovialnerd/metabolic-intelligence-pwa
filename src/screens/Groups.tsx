import { subparam } from '../app/router';
import { hasLifestyle } from '../lifestyle/has';
import { groupById, groupsFor, type Group } from '../today/groups';
import { SubHead } from './MainHead';
import { FocusCardView } from './Today';
import { useTodayData } from './TodayCards';
import './groups.css';

/** The tiles' icons: the head-icon families (src/ui/head-icons.tsx), the person for Body, a gauge for Capabilities. */
const TILE_ICON: Record<Group['icon'], string> = {
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM7.5 12h2l1.5-2.5 2 4 1.5-1.5h2',
  blood: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 21a8 8 0 0 1 16 0',
  food: 'M3 11h18a9 9 0 0 1-18 0zM8 7c0-1 1-2 1-3M12 7c0-1 1-2 1-3M16 7c0-1 1-2 1-3',
  gauge: 'M4 17a8 8 0 1 1 16 0M12 17l4-6M3 21h18',
  evidence: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7'
} as Record<Group['icon'], string>;

function TileIcon({ g, size }: { g: Group; size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d={TILE_ICON[g.icon]} />
    </svg>
  );
}

/**
 * Home's row of group tiles (Phase 13, boards 171–172; 1.10.0-alpha.70): an icon and the name, the name right under
 * the icon (Nova, 24 December); the row scrolls sideways, about three and a half tiles in view on a phone.
 */
export function GroupTiles() {
  return (
    <nav class="gtiles" aria-label="Groups" data-testid="group-tiles">
      {groupsFor(hasLifestyle()).map((g) => (
        <a key={g.id} class="gtile" href={`#/today/group/${g.id}`} data-testid={`tile-${g.id}`}>
          <span class={`gtile__i ${g.tone}`}><TileIcon g={g} size={22} /></span>
          <b>{g.name}</b>
        </a>
      ))}
    </nav>
  );
}

/** A group's page (#/today/group/<id>): back to Home, what the group holds, its cards in full, its own screens. */
export function GroupPage() {
  const data = useTodayData();
  const g = groupById(subparam.value, hasLifestyle());
  if (!g) {
    return (
      <main class="screen screen--today">
        <SubHead back="#/today" crumb="Home" label="Home" />
        <p class="small">This group is not in this build.</p>
      </main>
    );
  }
  return (
    <main class="screen screen--today group" data-testid={`group-${g.id}`}>
      <SubHead back="#/today" crumb={`Home › ${g.name}`} label="Home" />
      <h1 class="group__t">{g.name}</h1>
      <p class="small group__note">{(hasLifestyle() && g.lifestyleNote) || g.note}</p>
      {g.cards.map((id) => <FocusCardView key={id} id={id} data={data} />)}
      {g.links?.map((l) => (
        <a key={l.href} class="card fcard group__link" href={l.href} data-testid={l.testid}>
          <span class={`gtile__i ${g.tone}`}><TileIcon g={g} size={20} /></span>
          <span class="group__lt"><b>{l.label}</b><span class="small">{l.sub}</span></span>
          <span aria-hidden="true" class="group__go">›</span>
        </a>
      ))}
    </main>
  );
}

/** The head over My Focus with Edit (board 171, as in the reference Nova sent): Edit opens Edit My Focus. */
export function FocusHead() {
  return (
    <div class="focushead" data-testid="myfocus-head">
      <h2>My Focus</h2>
      <a href="#/today/focus" data-testid="myfocus-edit">Edit</a>
    </div>
  );
}
