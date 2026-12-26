import { useEffect, useState } from 'preact/hooks';
import { pack } from '../data/pack-state';
import type { DataPack } from '../data/pack-types';
import { getSetting, setSetting, stackChoice, touch } from '../data/settings';
import { loadKitchen, type KitchenState } from '../kitchen/load';
import type { KitchenPack } from '../kitchen/types';
import {
  bars,
  biggestSpreads,
  choosable,
  citedSources,
  cookingOf,
  dayAmounts,
  kitchenText,
  organicHigh,
  shortCitation,
  sourcingOf,
  stackBuying,
  timesText,
  wayOf,
  WAYS_KEY,
  type Ways
} from '../kitchen/view';
import { activeStack } from '../stack/active';
import { localDay } from '../ui/day';
import { SubHead } from './MainHead';
import { useStackRows } from './Stack';
import './kitchen.css';

/**
 * Cooking and buying (Phase 15, boards 175–176; Nova, 25 December; 1.10.0-alpha.74): a food's "How you cook it", an
 * item's "Buying it", Home › Nutrition's three cards and the Organic or not page. Every build. Your way of cooking a
 * food is kept on the phone (settings, "kitchen.ways") and changes only that food's own page: foods never enter a stack.
 */

const ICON = {
  cook: 'M4 11h16M5 11v4a5 5 0 0 0 5 5h4a5 5 0 0 0 5-5v-4M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3',
  bag: 'M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8zM9 8V6a3 3 0 0 1 6 0v2',
  leaf: 'M5 19c0-8 5-13 14-14c-1 9-6 14-14 14zM5 19l6-6'
} as const;
function Icon({ d }: { d: keyof typeof ICON }) {
  return (
    <span class="ck-ico" aria-hidden="true">
      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d={ICON[d]} /></svg>
    </span>
  );
}

function useKitchenPack(): KitchenState | null {
  const [k, setK] = useState<KitchenState | null>(null);
  useEffect(() => {
    let live = true;
    void loadKitchen().then((s) => live && setK(s));
    return () => {
      live = false;
    };
  }, []);
  return k;
}

function useWays(): [Ways, (id: string, way: string) => void] {
  const [ways, setWays] = useState<Ways>({});
  useEffect(() => {
    void getSetting<Ways>(WAYS_KEY, {}).then(setWays);
  }, []);
  const pick = (id: string, way: string) => {
    const next = { ...ways, [id]: way };
    setWays(next);
    void setSetting(WAYS_KEY, next).then(touch);
  };
  return [ways, pick];
}

const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(0) : v.toFixed(1));

/** A food's Library page: How you cook it (board 175, screen 1). Nothing when the food has no cooking rows. */
export function CookingCard({ id }: { id: string }) {
  const k = useKitchenPack();
  const [ways, pick] = useWays();
  const p = pack.value;
  if (!p || k?.status !== 'ready') return null;
  const rows = cookingOf(k.pack, id);
  if (!rows.length) return null;
  const options = choosable(k.pack, id);
  const way = wayOf(k.pack, p, id, ways);
  const mine = rows.find((r) => r.preparation === way) ?? rows[0]!;
  const day = dayAmounts(k.pack, p, id, way);
  const i = p.ingredients.find((x) => x.id === id);
  const bs = bars(rows);
  const measured = bs.filter((b) => b.share !== null).length;
  const nutrients = kitchenText(mine.nutrients?.split('. Not comparable')[0]);
  const src = citedSources(p, ...rows.map((r) => r.grill));
  return (
    <section class="card fcard ck-card" data-testid="cooking" aria-labelledby="ck-h">
      <span class="fcard__head">
        <h2 class="fcard__title" id="ck-h"><Icon d="cook" />How you cook it</h2>
        {options.length > 1 && <span class="small">Your way</span>}
      </span>
      {options.length > 1 && (
        <div class="ck-chips" role="radiogroup" aria-label="Your way of cooking it" data-testid="cooking-ways">
          {options.map((o) => (
            <button key={o} type="button" role="radio" aria-checked={o === way} class={`ck-chip${o === way ? ' ck-chip--on' : ''}`} onClick={() => pick(id, o)}>
              {o}
            </button>
          ))}
        </div>
      )}
      {rows.length > 1 && measured > 0 && (
        <>
          <span class="ck-sub">AGEs by method, times the lowest for this food (2010 CML test)</span>
          <div data-testid="cooking-bars">
            {bs.map(({ row, share }) => (
              <span key={row.preparation} class={`ck-row${row.preparation === mine.preparation ? ' ck-row--on' : ''}`} data-testid="cooking-bar">
                <span>{row.preparation === mine.preparation ? <b>{row.preparation}</b> : row.preparation}</span>
                {share === null ? (
                  <span class="ck-none">not measured</span>
                ) : (
                  <span class="ck-bar" role="img" aria-label={`${timesText(row.times!)} the lowest`}><i class={row.times === 1 ? 'lo' : ''} style={{ width: `${Math.max(4, share * 100)}%` }} /></span>
                )}
                <span class="ck-x">{row.times === null ? '' : timesText(row.times)}</span>
              </span>
            ))}
          </div>
        </>
      )}
      {rows.length === 1 && <span class="ck-sub" data-testid="cooking-one">{mine.preparation}</span>}
      <dl class="ck-kv" data-testid="cooking-way">
        {mine.heat && <><dt>Heat by-products</dt><dd>{kitchenText(mine.heat)}</dd></>}
        {mine.grill && <><dt>Grill and smoke</dt><dd>{kitchenText(mine.grill)}</dd></>}
        {mine.acrylamide !== null && <><dt>Acrylamide</dt><dd>{mine.acrylamide} µg/kg{mine.acrylTested ? ` · ${kitchenText(mine.acrylTested)}` : ''}</dd></>}
        {nutrients && nutrients !== '—' && <><dt>Nutrients vs raw</dt><dd>{nutrients}</dd></>}
        {mine.how && <><dt>Do it well</dt><dd>{kitchenText(mine.how)}</dd></>}
      </dl>
      {day && i?.doseG && (
        <>
          <span class="ck-sub ck-dayh">A day’s {fmt(i.doseG)} g, {mine.preparation.toLowerCase()}</span>
          <span class="ck-day" data-testid="cooking-day">
            {day.map((n) => (
              <span key={n.id} data-testid={`day-${n.id}`}><b>{n.value === null ? '—' : fmt(n.value)}</b>{n.unit} {n.label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</span>
            ))}
          </span>
        </>
      )}
      <span class="ck-note">Compare these methods within this food only. No value here changes the food’s grade.</span>
      {src.length > 0 && <Sources list={src} />}
    </section>
  );
}

function Sources({ list }: { list: ReturnType<typeof citedSources> }) {
  return (
    <p class="ck-src">
      Sources:{' '}
      {list.map((s, n) => (
        <span key={s.id}>
          {n > 0 && '; '}
          {s.link ? <a href={s.link} target="_blank" rel="noopener noreferrer">{shortCitation(s)}</a> : shortCitation(s)}
        </span>
      ))}
    </p>
  );
}

const PRI_WORD = (p: string) => (p === '—' ? 'No' : p);

/** An item's Buying it (board 175, screens 2 and 3): the Library page and a stack item's page. */
export function BuyingCard({ id, organicLink = false }: { id: string; organicLink?: boolean }) {
  const k = useKitchenPack();
  const p = pack.value;
  if (!p || k?.status !== 'ready') return null;
  const r = sourcingOf(k.pack, id);
  if (!r) return null;
  const src = citedSources(p, r.sources);
  const organic = r.organic !== 'Not relevant' && r.organic !== '—';
  return (
    <>
    <section class="card fcard ck-card" data-testid="buying" aria-labelledby="buy-h">
      <span class="fcard__head">
        <h2 class="fcard__title" id="buy-h"><Icon d="bag" />Buying it</h2>
        <span class={`ck-pri ck-pri--${r.priority === '—' ? 'Low' : r.priority}`} data-testid="buying-priority">{PRI_WORD(r.priority)} priority</span>
      </span>
      <dl class="ck-kv">
        <dt>Main risk</dt><dd>{kitchenText(r.risk)}</dd>
        {r.found && <><dt>What tests found</dt><dd>{kitchenText(r.found)}</dd></>}
        {r.buy && <><dt>What to buy</dt><dd data-testid="buying-buy">{kitchenText(r.buy)}</dd></>}
        {r.cut && <><dt>Cut exposure</dt><dd>{kitchenText(r.cut)}</dd></>}
        {r.test && r.test !== 'None needed' && <><dt>Body test</dt><dd>{kitchenText(r.test)}</dd></>}
        {organic && <><dt>Organic</dt><dd><span class={`ck-pri ck-pri--${r.organic}`}>{r.organic}</span> {kitchenText(r.why)}</dd></>}
        {r.limit && <><dt>Limit</dt><dd>{kitchenText(r.limit)}</dd></>}
      </dl>
      {src.length > 0 && <Sources list={src} />}
    </section>
    {organicLink && organic && <OrganicLink />}
    </>
  );
}

/** The link to Organic or not, under a food's Buying it (board 175, screen 2). */
export function OrganicLink() {
  return (
    <a class="card fcard ck-card ck-link" href="#/today/organic" data-testid="organic-link">
      <span class="fcard__head"><span class="fcard__title"><Icon d="leaf" />Organic or not</span><span aria-hidden="true">›</span></span>
      <span class="ck-sub">Where organic is worth it, and where batch tests matter more</span>
    </a>
  );
}

function useStackIds(p: DataPack | null): string[] {
  const rows = useStackRows();
  return p ? activeStack(p, stackChoice.value, rows, localDay()).map((i) => i.ingredient.id) : [];
}

const nameOf = (p: DataPack, id: string) => (p.ingredients.find((i) => i.id === id)?.name ?? id).replace(/\s*\(.*\)$/, '');

/** Home › Nutrition: Buying your stack (board 176, screen 4). */
export function BuyingStackCard() {
  const k = useKitchenPack();
  const p = pack.value;
  const ids = useStackIds(p);
  if (!p || k?.status !== 'ready') return <div class="card fcard fcard--wait" aria-busy="true" />;
  const b = stackBuying(k.pack, ids);
  return (
    <section class="card fcard ck-card" data-testid="buying-stack" aria-labelledby="bs-h">
      <span class="fcard__head"><h2 class="fcard__title" id="bs-h"><Icon d="bag" />Buying your stack</h2><a class="fcard__more" href="#/stack/builder" aria-label="Open your stack">›</a></span>
      <span class="ck-sub" data-testid="buying-stack-sum">{b.high.length} of your {b.rows} items have a high sourcing priority, {b.medium} medium</span>
      <div class="ck-list">
        {b.high.map((r) => (
          <a key={r.id} class="ck-li" href={`#/library/ingredient/${r.id}`} data-testid={`buying-stack-${r.id}`}>
            <span>{nameOf(p, r.id)}<small>{kitchenText((r.buy ?? '').split(';')[0])}</small></span>
            <span class="ck-pri ck-pri--High">High</span>
          </a>
        ))}
      </div>
    </section>
  );
}

/** Home › Nutrition: Cooking (board 176, screen 4). */
export function CookingSpreadCard() {
  const k = useKitchenPack();
  const p = pack.value;
  if (!p || k?.status !== 'ready') return <div class="card fcard fcard--wait" aria-busy="true" />;
  const top = biggestSpreads(k.pack);
  return (
    <section class="card fcard ck-card" data-testid="cooking-spread" aria-labelledby="cs-h">
      <span class="fcard__head"><h2 class="fcard__title" id="cs-h"><Icon d="cook" />Cooking</h2></span>
      <span class="ck-sub">Where the method changes AGEs most, within each food</span>
      <div class="ck-list">
        {top.map((t) => (
          <a key={t.id} class="ck-li" href={`#/library/ingredient/${t.id}`} data-testid={`cooking-spread-${t.id}`}>
            <span>{p.ingredients.find((i) => i.id === t.id)?.name}<small>{t.lowest} is lowest</small></span>
            <span class="ck-x">up to {t.top.toFixed(0)}×</span>
          </a>
        ))}
      </div>
    </section>
  );
}

/** Home › Nutrition: Organic or not (board 176, screen 4). */
export function OrganicCard() {
  const k = useKitchenPack();
  if (k?.status !== 'ready') return <div class="card fcard fcard--wait" aria-busy="true" />;
  const worth = k.pack.organic.find((x) => x.label === 'Where it is worth the money');
  return (
    <a class="card fcard ck-card ck-link" href="#/today/organic" data-testid="organic-card">
      <span class="fcard__head"><span class="fcard__title"><Icon d="leaf" />Organic or not</span><span aria-hidden="true">›</span></span>
      {worth && <span class="ck-sub">{worth.label}: {kitchenText(worth.text.split(';')[0]!.replace(/^Foods with the most residues and an edible skin: /, ''))}{worth.text.includes('oats') ? ', oats' : ''}</span>}
    </a>
  );
}

/** Organic or not (#/today/organic; board 176, screen 5). */
export function OrganicPage() {
  const k = useKitchenPack();
  const p = pack.value;
  if (!p || k?.status !== 'ready') {
    return (
      <main class="screen screen--today group" aria-busy={k?.status !== 'error'}>
        <SubHead back="#/today/group/nutrition" crumb="Home › Nutrition" />
        {k?.status === 'error' && <p class="small" role="alert">{k.message}</p>}
      </main>
    );
  }
  return <Organic k={k.pack} p={p} />;
}

function Organic({ k, p }: { k: KitchenPack; p: DataPack }) {
  const top = organicHigh(k);
  return (
    <main class="screen screen--today group" data-testid="organic-page">
      <SubHead back="#/today/group/nutrition" crumb="Home › Nutrition" label="Nutrition" />
      <h1 class="group__t">Organic or not</h1>
      <section class="card fcard ck-card ck-shown" aria-labelledby="org-h" data-testid="organic-summary">
        <span class="fcard__head"><h2 class="fcard__title" id="org-h"><Icon d="leaf" />What the studies say</h2></span>
        {k.organic.map((x) => (
          <div key={x.label}>
            <h3>{x.label}</h3>
            <p>{kitchenText(x.text)}</p>
          </div>
        ))}
      </section>
      <section class="card fcard ck-card" aria-labelledby="orgt-h" data-testid="organic-top">
        <span class="fcard__head"><h2 class="fcard__title" id="orgt-h"><Icon d="bag" />Where it matters most</h2><span class="small">{top.length} items</span></span>
        <div class="ck-list">
          {top.map((r) => (
            <a key={r.id} class="ck-li" href={`#/library/ingredient/${r.id}`}>
              <span>{p.ingredients.find((i) => i.id === r.id)?.name}<small>{kitchenText(r.why)}</small></span>
              <span class="ck-pri ck-pri--High">High</span>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
