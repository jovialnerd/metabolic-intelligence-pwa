import { useEffect, useState } from 'preact/hooks';
import { loadScience, type Science } from '../content/science';
import { liveRows } from '../import/pipeline';
import { useMarkerRows } from '../markers/data';
import { formatDay } from '../markers/dates';
import { ageOn, profile } from '../markers/profile';
import { needsRanges, watchList, type WatchItem, type WatchResult } from '../today/watch';
import { localDay } from '../ui/day';
import './phase6d.css';
import { HeadIcon } from '../ui/head-icons';

/** Values to Watch (1.10.0-alpha.40): the card on Today and its screen, Today › Values to Watch. */
export function useWatch(): WatchResult | null {
  const rows = useMarkerRows();
  const [s, setS] = useState<Science | null>(null);
  // the science pack (sourced ranges) loads only once a lab or scan is stored
  const need = !!rows && needsRanges(rows);
  useEffect(() => { if (need) void loadScience().then(setS); }, [need]);
  if (!rows || (need && !s)) return null;
  const today = localDay();
  const age = ageOn(profile.value, today);
  return watchList({ rows: liveRows(rows), ranges: s?.ranges ?? [], today, age, ...(profile.value.sex ? { sex: profile.value.sex } : {}), lang: navigator.language });
}

const HEAD: Record<WatchItem['level'], string> = { now: 'Talk to your doctor today', staff: 'Talk to your staff or doctor', watch: 'Keep an eye on it' };

function Row({ x, full }: { x: WatchItem; full?: boolean }) {
  return (
    <li class={`watch__row watch__row--${x.level}`} data-testid={`watch-${x.id}`} data-level={x.level}>
      <span class="watch__k">{HEAD[x.level]}</span>
      <b>{x.label}{x.value ? ` ${x.value}` : ''}</b>
      <span class="small">{x.date !== x.since ? `Outside the range since ${formatDay(x.since)}; latest ${formatDay(x.date)}.` : `On ${formatDay(x.date)}.`} Range: {x.range}.</span>
      <span class="small">{x.text}</span>
      {x.retest && <span class="small" data-testid={`watch-retest-${x.id}`}>{x.retest}</span>}
      {full && <a class="small" href={x.href}>See the readings ›</a>}
    </li>
  );
}

/** At the top of Today until every value is back in range. It cannot be dismissed. */
export function ValuesCard() {
  const w = useWatch();
  if (!w || (!w.items.length && !w.back.length)) return null;
  if (!w.items.length) {
    return (
      <section class="card fcard" data-testid="values-back">
        <span class="fcard__title"><HeadIcon f="blood" />Back in Range</span>
        <span class="small">{w.back.map((b) => `${b.label} ${b.value} on ${formatDay(b.date)}`).join(' · ')}. Nothing else to watch.</span>
      </section>
    );
  }
  const now = w.items.some((x) => x.level === 'now');
  return (
    <section class={`card fcard watch${now ? ' watch--now' : ''}`} data-testid="values" role={now ? 'alert' : undefined} aria-labelledby="values-h">
      <span class="fcard__head">
        <h2 class="fcard__title" id="values-h"><HeadIcon f="blood" />Values to Watch</h2>
        <span class={`pill ${now ? 'pill--alert' : 'pill--warn'}`} data-testid="values-count">{w.items.length}</span>
      </span>
      <ul class="watch__list">{w.items.slice(0, 3).map((x) => <Row key={x.id} x={x} />)}</ul>
      {w.items.length > 3 && <span class="small">And {w.items.length - 3} more.</span>}
      <span class="small">These stay here until a newer reading is back in range.</span>
      <div class="btnrow">
        <a class="btn btn--small btn--soft" href="#/today/watch" data-testid="values-all">See All ›</a>
        <a class="btn btn--small btn--outline" href="#/you/share/medical" data-testid="values-share">Share With My Staff ›</a>
      </div>
    </section>
  );
}

export function WatchScreen() {
  const w = useWatch();
  return (
    <main class="screen" data-testid="watch">
      <a class="backlink" href="#/today">‹ Today</a>
      <header class="screen-head">
        <h1>Values to Watch</h1>
        <p>Each stays here, on Today and on the bell until a newer reading is back inside its range.</p>
      </header>
      {!w ? <div class="card fcard fcard--wait" aria-hidden="true" /> : (
        <>
          <section class="card" aria-labelledby="w-now">
            <h2 id="w-now">Now</h2>
            {w.items.length ? <ul class="watch__list">{w.items.map((x) => <Row key={x.id} x={x} full />)}</ul> : <p class="small" data-testid="watch-none">Nothing to watch: every value with a range is inside it.</p>}
          </section>
          {w.back.length > 0 && (
            <section class="card" data-testid="watch-back">
              <h2>Back in Range</h2>
              <ul class="plain small">{w.back.map((b) => <li key={b.id}><b>{b.label}</b> {b.value} on {formatDay(b.date)}</li>)}</ul>
              <p class="small">Shown for a week after the reading that brought it back.</p>
            </section>
          )}
          <section class="card">
            <h2>How Ranges Are Chosen</h2>
            <p class="small">First the range the lab printed with your result. Where it printed none, the sourced range the app shows elsewhere, named beside it. DEXA, blood pressure and resting pulse use the published references named on each item; a few lines are design defaults, marked so, for your staff to confirm.</p>
            <p class="small">The app shows the value, the range and where the range comes from. It never names a cause and never starts a supplement from a value. A professional may help.</p>
            <div class="btnrow">
              <a class="btn btn--small btn--soft" href="#/you/share/medical">Share With My Staff ›</a>
              <a class="btn btn--small btn--outline" href="#/markers/lab">Add a Lab Panel ›</a>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
