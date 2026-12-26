import './library.css';
import { verdictWord } from '../content/verdicts';
import { capacityByKey, capacityLinks, yourCapacity } from '../health/capacity-links';
import { categoryGrades, gradedFor, ledgerCounts, verdictCounts } from '../content/graded';
import type { DataPack } from '../data/pack-types';
import { familyOf } from '../markers/families';
import { systemName } from '../markers/systems';
import { capShort } from '../setup/blueprint';
import { HeadIcon } from '../ui/head-icons';

/**
 * The Library for your profile (design boards 89 and 92, 1.10.0-alpha.45): the ingredients graded for your capacity,
 * the evidence behind it, and the cell systems behind it, above the full lists; and the evidence by category.
 */

function mine(p: DataPack) {
  const key = yourCapacity();
  const cap = key ? capacityByKey(key) : undefined;
  if (!cap) return null;
  const links = capacityLinks(cap).filter((l) => p.categories.some((c) => c.id === l.id));
  return { cap, short: capShort(cap.name), links };
}

const catName = (p: DataPack, id: number) => p.categories.find((c) => c.id === id)?.name ?? `Category ${id}`;

/** Ingredients › Graded for <capacity>: the top eight, strongest evidence first; the full list stays below. */
export function GradedForCard({ p }: { p: DataPack }) {
  const m = mine(p);
  if (!m) return null;
  const g = gradedFor(p, new Set(m.links.map((l) => l.id)));
  if (!g.length) return null;
  return (
    <section class="card fcard" aria-labelledby="lib-graded-h" data-testid="lib-graded">
      <h2 class="fcard__title" id="lib-graded-h"><HeadIcon f="evidence" />Graded for {m.short}</h2>
      <p class="small">Foods and supplements graded for the {m.links.length} categories behind your capacity, strongest evidence first.</p>
      <div class="rows">
        {g.slice(0, 8).map((x) => (
          <a class="row row--tall link ingrow" key={x.id} href={`#/library/ingredient/${x.id}`} data-testid={`lib-graded-${x.id}`}>
            <span class={`grade grade--${x.grade}`}>{x.grade}</span>
            <span class="label label--stack">
              <b>{x.name}</b>
              <span class="small">{verdictWord(x.verdict)} · {x.q} qualifying source{x.q === 1 ? '' : 's'} · categor{x.cats.length === 1 ? 'y' : 'ies'} {x.cats.join(', ')}</span>
            </span>
          </a>
        ))}
      </div>
      {g.length > 8 && <p class="small" data-testid="lib-graded-more">{g.length - 8} more graded for it in the full list below.</p>}
    </section>
  );
}

/** Evidence map › Evidence behind <capacity>: each of its categories with what the data pack grades for it. */
export function EvidenceBehindCard({ p }: { p: DataPack }) {
  const m = mine(p);
  if (!m) return null;
  const grades = new Map(categoryGrades(p).map((g) => [g.id, g]));
  return (
    <section class="card fcard" aria-labelledby="lib-behind-h" data-testid="lib-behind">
      <h2 class="fcard__title" id="lib-behind-h"><HeadIcon f="evidence" />Evidence Behind {m.short}</h2>
      <div class="rows">
        {m.links.map((l) => {
          const g = grades.get(l.id);
          return (
            <a class="row row--tall link ingrow" key={l.id} href={`#/markers/cat/${l.id}`} data-testid={`lib-behind-${l.id}`}>
              {g ? <span class={`grade grade--${g.best}`}>{g.best}</span> : <span class="grade" aria-label="not graded">–</span>}
              <span class="label label--stack">
                <b>{l.id} · {catName(p, l.id)}</b>
                <span class="small">{g ? `${g.n} graded · best grade ${g.best}` : 'Nothing graded yet'}</span>
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}

/** The Evidence (boards 89, 90): every verdict, and the ledger the verdicts rest on. */
export function EvidenceSummary({ p, more }: { p: DataPack; more?: boolean }) {
  const v = verdictCounts(p);
  const max = Math.max(1, ...v.map(([, n]) => n));
  const l = ledgerCounts(p);
  return (
    <section class="card fcard" aria-labelledby="lib-ev-h" data-testid="lib-evidence">
      <span class="fcard__head">
        <h2 class="fcard__title" id="lib-ev-h"><HeadIcon f="evidence" />The Evidence</h2>
        {more && <a class="fcard__more" href="#/library/categories" data-testid="lib-by-category">By category ›</a>}
      </span>
      <p class="small">{p.ingredients.length} ingredients, each with a verdict from the data pack.</p>
      <div class="vbars">
        {v.map(([k, n]) => (
          <div class="vbar" key={k} data-testid={`verdict-${k}`}>
            <span>{verdictWord(k)}</span>
            <span class="vbar__t"><i style={{ width: `${(n / max) * 100}%` }} /></span>
            <b>{n}</b>
          </div>
        ))}
      </div>
      <p class="small" data-testid="lib-ledger">{l.screened} sources screened, {l.qualify} qualify: published 2024–2026 and free of industry funding. {p.schema === 2 ? 'Every verdict but “not enough evidence” rests on at least 5.' : 'A Keep or Conditional verdict needs at least 5.'}</p>
    </section>
  );
}

/** Biology › Cell systems behind <capacity>: the systems its categories feed it through. */
export function SystemsBehindCard({ p }: { p: DataPack }) {
  const m = mine(p);
  if (!m) return null;
  const sys = [...new Set(m.links.map((l) => l.via).filter((x): x is string => !!x))];
  if (!sys.length) return null;
  return (
    <section class="card fcard" aria-labelledby="lib-sys-h" data-testid="lib-systems">
      <h2 class="fcard__title" id="lib-sys-h"><HeadIcon f="evidence" />Cell Systems Behind {m.short}</h2>
      <div class="rows">
        {sys.map((y) => (
          <a class="row row--tall link" key={y} href={`#/library/system/${y}`} data-testid={`lib-sys-${y}`}>
            <span class="label label--stack">
              <b>{systemName(y)}</b>
              <span class="small">Links {m.links.filter((l) => l.via === y).map((l) => catName(p, l.id)).join(', ')}</span>
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}

/** #/library/categories (board 92): the categories with graded foods or supplements, best grade first. */
export function EvidenceByCategory({ p }: { p: DataPack }) {
  const rows = categoryGrades(p);
  const none = p.categories.filter((c) => !rows.some((r) => r.id === c.id));
  return (
    <>
      <a class="backlink" href="#/library/evidence">‹ Evidence map</a>
      <header class="screen-head">
        <h1>Evidence by Category</h1>
        <p data-testid="bycat-count">{rows.length} of {p.categories.length} categories have graded foods or supplements</p>
      </header>
      <section class="card" data-testid="bycat">
        <div class="rows">
          {rows.map((r) => (
            <a class="row row--tall link ingrow" key={r.id} href={`#/markers/cat/${r.id}`} data-testid={`bycat-${r.id}`}>
              <span class={`grade grade--${r.best}`}>{r.best}</span>
              <span class="label label--stack">
                <b>{r.id} · {r.name}</b>
                <span class="small">{[familyOf(r.id), `${r.n} graded`, r.a ? `${r.a} at grade A` : ''].filter(Boolean).join(' · ')}</span>
              </span>
            </a>
          ))}
        </div>
      </section>
      <p class="small" data-testid="bycat-none">Grades come from the data pack’s evidence ledger. {none.length ? `Not graded: ${none.map((c) => c.name).join(', ')}.` : ''}</p>
    </>
  );
}
