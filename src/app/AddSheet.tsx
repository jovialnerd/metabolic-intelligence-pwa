import { useEffect, useRef } from 'preact/hooks';
import { loadScience } from '../content/science';
import { useNextBest } from '../health/use-next-best';
import { nextWhy } from '../screens/DoNext';
import { Icon, ICON, useTodayData } from '../screens/TodayCards';
import { addOpen, closeAdd, leaveTo } from './add-state';
import './AddSheet.css';

// The next best reading needs the science pack: fetched with the sheet (preloaded a few seconds after start).
void loadScience();

/**
 * Add (1.10.0-alpha.30, navigation build 1): the round button beside the bar opens one sheet with every way a
 * reading goes in. Each tile says where its reading lands. The sheet is a dialog over the current screen; Back,
 * Escape, the scrim and Close all shut it, and picking a tile goes to that screen. Since 1.10.0-alpha.49 it opens on
 * your next best reading (board 94), the same one Map › your capacity and Today's Do Next give; the morning check-in
 * follows it. A coach-only or kept setup has no next best reading, so the check-in leads as before.
 */
const I = {
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3',
  scale: 'M4 5h16v15H4zM8 9a4 4 0 0 1 8 0M12 9l1.5-2',
  file: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  pill: 'M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7zM7 10l7 7',
  close: 'M6 6l12 12M18 6 6 18',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3'
};

interface Tile {
  href: string;
  icon: string;
  title: string;
  sub: string;
  to: string;
  id: string;
}

const TILES: Tile[] = [
  { id: 'test', href: '#/train/rfd', icon: ICON.bolt, title: 'A quick test', sub: 'Jumps or chair stands, about a minute', to: 'Train › Power, your baseline' },
  { id: 'session', href: '#/train/workouts', icon: ICON.pulse, title: 'Sessions', sub: 'From your Polar export or Health Connect', to: 'Plan › Training' },
  { id: 'dose', href: '#/stack/builder', icon: I.pill, title: 'Your stack', sub: 'Change a dose or an item', to: 'Stack totals and upper limits' },
  { id: 'lab', href: '#/markers/lab', icon: I.flask, title: 'Lab results', sub: 'Type a panel in', to: 'Map › its categories' },
  { id: 'body', href: '#/markers/profile', icon: I.scale, title: 'Body and scans', sub: 'Body, DEXA, usual diet', to: 'Map › Body, Bio-age' },
  { id: 'import', href: '#/markers/import', icon: I.file, title: 'Import a file', sub: 'Withings, Polar, lab CSV, Health Connect’s export', to: 'A check step first; each import can be undone' },
  { id: 'inputs', href: '#/markers/inputs', icon: I.list, title: 'What is due', sub: 'When each source was last updated', to: 'Every source, in one list' }
];

export function AddSheet() {
  const open = addOpen.value;
  const today = useTodayData();
  const nb = useNextBest();
  const sheet = useRef<HTMLDivElement>(null);
  const n = nb && !nb.firstNode ? nb.list[0] : undefined;
  const lead = !nb ? null
    : nb.firstNode ? { href: '#/today/checkin', name: nb.test.title, line: `${nb.test.text}`, to: `Lights your first node on Map › ${nb.short}`, key: 'first-node' }
    : n ? { href: n.href, name: n.name, line: nextWhy(n, nb), to: `${n.cat} · ${n.catName} → ${nb.short}`, key: n.metric }
    : null;

  useEffect(() => {
    if (!open) return;
    const app = document.getElementById('screen');
    app?.setAttribute('inert', '');
    sheet.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAdd();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      app?.removeAttribute('inert');
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // the next best reading can arrive a moment after the sheet opens (the science pack): it takes the focus then
  useEffect(() => {
    if (open && lead) sheet.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [open, lead?.key]);

  if (!open) return null;
  const done = today.m.exists;
  return (
    <>
      <div class="sheet-scrim" onClick={closeAdd} data-testid="add-scrim" />
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="add-h" ref={sheet} data-testid="add-sheet">
        <span class="sheet__grab" aria-hidden="true" />
        <div class="sheet__head">
          <h2 id="add-h">Add</h2>
          <span class="pill pill--grey sheet__lock"><Icon d={I.lock} size={14} /> Stays on this phone</span>
          <button type="button" class="iconbtn" aria-label="Close" onClick={closeAdd} data-testid="add-close">
            <Icon d={I.close} size={20} />
          </button>
        </div>
        {lead && (
          <a class="addlead addlead--next" href={lead.href} onClick={(e) => { e.preventDefault(); leaveTo(lead.href); }} data-autofocus data-testid="add-next" data-next={lead.key}>
            <span class="eyebrow eyebrow--accent">Next best reading</span>
            <b data-testid="add-next-name">{lead.name}</b>
            <span class="small">{lead.line}</span>
            <span class="addto">{lead.to}</span>
            <span class="addlead__go">Start ›</span>
          </a>
        )}
        <a class={`addlead${done ? ' addlead--done' : ''}`} href="#/today/checkin" onClick={(e) => { e.preventDefault(); leaveTo('#/today/checkin'); }} data-autofocus={lead ? undefined : true} data-testid="add-checkin">
          <span class="eyebrow eyebrow--accent">{done ? 'Done this morning' : 'This morning'}</span>
          <b>Morning check-in</b>
          <span class="small">{done ? 'Update it any time today.' : 'Sleep, energy, soreness: about two minutes.'}</span>
          <span class="addto">Readiness, the day plan, day pairs</span>
        </a>
        <div class="addgrid">
          {TILES.map((t) => (
            <a key={t.id} class="addtile" href={t.href} onClick={(e) => { e.preventDefault(); leaveTo(t.href); }} data-testid={`add-${t.id}`}>
              <Icon d={t.icon} size={22} />
              <b>{t.title}</b>
              <span class="small">{t.sub}</span>
              <span class="addto">{t.to}</span>
            </a>
          ))}
        </div>
        <p class="small sheet__note">Every reading becomes a dated row with its source. Repeats are skipped, changed values wait for your choice, and each import can be undone.</p>
      </div>
    </>
  );
}
