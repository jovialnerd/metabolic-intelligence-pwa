import { capacityByKey } from '../health/capacity-links';
import { capShort } from '../setup/blueprint';
import { GOALS } from '../setup/goals';
import { CATS_WORD, STACK_WORD, TRAIN_WORD } from '../setup/opens';
import { opensOf } from '../setup/opens-of';
import { planOf } from '../setup/polar';
import type { Setup } from '../setup/rules';
import { scienceOn, setup } from '../setup/setup';

export interface OpensRow { place: string; opens: string; href: string; also: [string, string][]; id: string }

/** Where each place opens for a setup (yours, or a sample profile's in See It As). */
export function opensRows(st: Setup | null, your = 'your'): OpensRow[] {
  const o = opensOf(st);
  const cap = o.map === 'cap' && st ? capacityByKey(planOf(st).rule.cap) : undefined;
  const short = cap ? capShort(cap.name) : '';
  return [
    {
      id: 'map', place: 'Map',
      opens: cap ? `${your} capacity, ${short}, with ${your} next best reading` : 'All 8 capacities',
      href: '#/markers',
      also: cap ? [['All 8 capacities', '#/markers/caps']] : []
    },
    {
      id: 'cats', place: 'Map › Categories',
      opens: cap ? CATS_WORD[o.cats].replace('your', your) : CATS_WORD.all,
      href: '#/markers/cats',
      also: cap ? [['All 32', '#/markers/cats/all']] : []
    },
    {
      id: 'library', place: 'Library',
      opens: o.library === 'evidence' ? 'The evidence map' : cap ? `The ingredients, graded for ${short} first` : 'The ingredients',
      href: '#/library',
      also: o.library === 'evidence' ? [['Ingredients', '#/library/ingredients'], ['Biology', '#/library/biology']] : [['Evidence map', '#/library/evidence'], ['Biology', '#/library/biology']]
    },
    { id: 'train', place: 'Plan › Training', opens: o.train === 'rfd' && scienceOn.value ? 'RFD' : TRAIN_WORD[o.train], href: '#/train', also: o.train ? [['Week', '#/train/week']] : [] },
    { id: 'stack', place: 'Plan › Stack', opens: STACK_WORD[o.stack], href: '#/stack', also: o.stack ? [['Builder', '#/stack/builder']] : [] }
  ];
}

/** The rows, with links to each place when they are yours. */
export function OpensList({ rows, links, prefix = 'opens' }: { rows: OpensRow[]; links: boolean; prefix?: string }) {
  return (
    <div class="rows">
      {rows.map((r) => (
        <div class="row row--tall" key={r.id} data-testid={`${prefix}-${r.id}`}>
          <span class="label label--stack">
            <b>{r.place}</b>
            <span class="small">Opens on {lower(r.opens)}.{links && r.also.length > 0 && <> Also: {r.also.map(([t, h], i) => <>{i > 0 && ' · '}<a key={h} href={h}>{t}</a></>)}</>}</span>
          </span>
          {links && <a class="btn btn--small btn--soft" href={r.href} data-testid={`${prefix}-go-${r.id}`}>Open</a>}
        </div>
      ))}
    </div>
  );
}

/**
 * You › Where each screen opens (design Phase 4, board 86's table; 1.10.0-alpha.45): the first view of each place,
 * for your profile, with the address of every other view one tap away. Nothing here changes a setting.
 */
export function Opens() {
  const st = setup.value;
  const o = opensOf(st);
  const rows = opensRows(st);
  const who = o.main ? GOALS[o.main].title : null;
  return (
    <main class="screen" data-testid="opens">
      <a class="backlink" href="#/you">‹ You</a>
      <header class="screen-head">
        <h1>Where Each Screen Opens</h1>
        <p data-testid="opens-who">
          {who ? <>For your main goal, “{who}”. Only the first view changes: every tab stays, in the same place, one tap away.</> : 'As the app came: no profile yet, or a setup kept simple. Every place opens on its first tab.'}
        </p>
      </header>
      <section class="card">
        <OpensList rows={rows} links />
      </section>
      <p class="small">An address that names a tab, such as a link from a card, always opens that tab. To change your profile, use <a href="#/today/setup">Your setup</a>.</p>
    </main>
  );
}

const lower = (s: string) => (/^(All|The)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
