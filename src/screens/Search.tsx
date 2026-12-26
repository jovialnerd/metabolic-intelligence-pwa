import './search.css';
import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { subroute } from '../app/router';
import { useFoods } from '../content/foods';
import { useScience } from '../content/science';
import { pack } from '../data/pack-state';
import { stackChoice } from '../data/settings';
import { useMarkerRows } from '../markers/data';
import { formatDay, isUndated } from '../markers/dates';
import { latestByMetric } from '../markers/latest';
import { readingText } from '../markers/reading';
import { METRICS } from '../metrics/registry';
import { search, type Hit, type HitGroup } from '../search/search';
import { activeStack, formatDose } from '../stack/active';
import { WINDOWS } from '../stack/windows';
import { localDay } from '../ui/day';
import { useStackRows } from './Stack';
import { Icon } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

/**
 * Search and ask (#/search/<words>; navigation build 4, 1.10.0-alpha.44, design board 98): from the search button
 * in the header of Today, Plan, Map and Library. Searches your data, the Map's categories, the Library and the
 * studies on this phone. An ingredient's answer card is put together from the data pack, never generated.
 */

type Chip = 'all' | 'me' | 'lib' | 'st';
const CHIPS: readonly [Chip, string][] = [['all', 'All'], ['me', 'Yours'], ['lib', 'Library'], ['st', 'Studies']];
const SCOPE: Record<Chip, string> = { all: 'everything, on this phone', me: 'your data and your Map', lib: 'the Library', st: 'the studies in the evidence ledger' };
const GROUPS: readonly [HitGroup, string, Chip[]][] = [
  ['me', 'Your Data', ['all', 'me']],
  ['map', 'On Your Map', ['all', 'me']],
  ['lib', 'Library', ['all', 'lib']],
  ['st', 'Studies', ['all', 'st']]
];
const TRY = ['Magnesium', 'HbA1c', 'Sleep', 'Creatine', 'Vitamin D'];
const SEARCH = 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4';
const BOOK = 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7';
const SPARK = 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z';
const BACK = 'M15 5l-7 7 7 7';

const windowLabel = (id: string | undefined) => WINDOWS.find((w) => w.id === id)?.label ?? null;

function back() {
  if (history.length > 1) history.back();
  else location.hash = '#/today';
}

export function Search() {
  const [q, setQ] = useState(() => decodeURIComponent(subroute.value || ''));
  const [chip, setChip] = useState<Chip>('all');
  const [allStudies, setAllStudies] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const rows = useMarkerRows();
  const stackRows = useStackRows();
  const s = useScience();
  const foodsContent = useFoods();
  const p = pack.value;
  useEffect(() => { input.current?.focus(); }, []);
  // a link to other words (#/search/creatine) while the screen is open; typing changes the address without a hashchange
  useEffect(() => {
    const words = decodeURIComponent(subroute.value || '');
    setQ((cur) => (cur === words ? cur : words));
  }, [subroute.value]);
  const res = useMemo(() => {
    if (!p) return null;
    const latest = latestByMetric(rows ?? []);
    const stack = activeStack(p, stackChoice.value, stackRows, localDay()).map((a) => ({
      id: a.ingredient.id,
      dose: formatDose(a.doseG),
      window: a.windows.map((w) => windowLabel(w.window)).filter(Boolean).join(' and ') || null
    }));
    const foods = foodsContent
      ? Object.entries(foodsContent.foods).map(([key, f]) => ({ key, name: f.name, cats: [...new Set(foodsContent.rows.filter((r) => r.food === key).map((r) => r.cat))] }))
      : [];
    return search(q, {
      pack: p,
      metrics: Object.values(METRICS),
      latest,
      stack,
      systems: (s?.systems ?? []).map((y) => ({ id: y.id, name: y.name, simply: y.simply })),
      foods,
      reading: (id, r) => `${readingText(id, r.value)} · ${isUndated(r.date) ? 'undated' : formatDay(r.date)}${r.estimate ? ' · estimate' : ''}`
    });
  }, [q, p, rows, stackRows, s, foodsContent, stackChoice.value]);

  const set = (v: string) => {
    setQ(v);
    setAllStudies(false);
    history.replaceState(history.state, '', `#/search${v ? `/${encodeURIComponent(v)}` : ''}`);
  };
  const shown = (g: HitGroup) => (res?.hits ?? []).filter((h) => h.group === g);
  const a = res?.answer;
  const any = !!a || !!res?.hits.length;
  const showAnswer = !!a && (chip === 'all' || chip === 'lib');

  return (
    <main class="screen" data-testid="search">
      <div class="srch">
        <button type="button" class="iconbtn" onClick={back} aria-label="Back" data-testid="search-back"><Icon d={BACK} size={22} /></button>
        <label class="srch__f">
          <Icon d={SEARCH} size={18} />
          <input ref={input} type="search" value={q} placeholder="Markers, foods, supplements, studies" aria-label="Search markers, foods, supplements and studies"
            onInput={(e) => set((e.currentTarget as HTMLInputElement).value)} data-testid="search-input" enterKeyHint="search" autocomplete="off" />
        </label>
      </div>
      <p class="srch__scope" data-testid="search-scope">Searching <b>{SCOPE[chip]}</b></p>
      <div class="srch__chips" role="group" aria-label="Filter">
        {CHIPS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={chip === id} onClick={() => setChip(id)} data-testid={`search-chip-${id}`}>{label}</button>
        ))}
      </div>

      {!q.trim() && (
        <section class="card fcard" aria-labelledby="srch-try" data-testid="search-try">
          <h2 class="fcard__title" id="srch-try"><HeadIcon f="insight" />Try</h2>
          <span class="btnrow">
            {TRY.map((t) => <button key={t} type="button" class="btn btn--small btn--soft" onClick={() => set(t)}>{t}</button>)}
          </span>
          <p class="small">Your own values, the 32 marker categories, every ingredient and food in data pack {p?.pack ?? ''}, the cell systems and the studies behind the grades.</p>
        </section>
      )}

      {showAnswer && a && p && (
        <section class="card fcard srch__ans" aria-labelledby="srch-ans" data-testid="search-answer">
          <span class="fcard__head">
            <h2 class="fcard__title" id="srch-ans"><Icon d={BOOK} size={20} class="icon--accent" />{a.ingredient.name}</h2>
            {a.best && <span class={`srch__grade srch__grade--${a.best}`} aria-label={`Best grade ${a.best}`}>{a.best}</span>}
          </span>
          <p class="small">From data pack {p.pack}: written by the workbook’s rules, not generated.</p>
          <dl data-testid="search-answer-facts">
            <dt>Verdict</dt><dd>{a.ingredient.verdict}</dd>
            <dt>Studies</dt><dd>{a.qualifying} of {a.screened} screened qualify (2024–2026)</dd>
            {a.best && a.bestFor.length > 0 && <><dt>Grade {a.best} for</dt><dd>{a.bestFor.map((c) => c.name).join(', ')}</dd></>}
            {a.effect && <><dt>Why</dt><dd>{a.effect}</dd></>}
            {a.limits.map((l) => <Fragment key={l.label}><dt>Upper limit</dt><dd>{l.label}: {l.text}</dd></Fragment>)}
            {a.ingredient.timing && <><dt>Timing</dt><dd>{a.ingredient.timing}</dd></>}
            {a.ingredient.monitor && <><dt>Check with</dt><dd>{a.ingredient.monitor}</dd></>}
          </dl>
          {a.also.length > 0 && <p class="small" data-testid="search-answer-also">{a.also.map((g) => `Grade ${g.grade}: ${g.cats.map((c) => c.name).join(', ')}`).join('. ')}.</p>}
          <span class="btnrow">
            <a class="btn btn--small btn--soft" href={`#/library/ingredient/${a.ingredient.id}`} data-testid="search-answer-library">Open in Library ›</a>
            {a.mapCat !== null && <a class="btn btn--small btn--outline" href={`#/markers/cat/${a.mapCat}`} data-testid="search-answer-map">On My Map ›</a>}
          </span>
        </section>
      )}

      {GROUPS.filter(([g, , chips]) => chips.includes(chip) && shown(g).length).map(([g, title]) => {
        const hits = shown(g);
        const list = g === 'st' && !allStudies ? hits.slice(0, 8) : hits.slice(0, 40);
        return (
          <section key={g} class="card fcard" aria-labelledby={`srch-${g}`} data-testid={`search-group-${g}`}>
            <span class="fcard__head">
              <h2 class="fcard__title" id={`srch-${g}`}><HeadIcon f="insight" />{title}</h2>
              <span class="small">{hits.length}</span>
            </span>
            <div class="srch__rows">{list.map((h) => <Row key={`${h.kind}-${h.id}`} h={h} />)}</div>
            {g === 'st' && hits.length > list.length && (
              <button type="button" class="linkbtn" onClick={() => setAllStudies(true)} data-testid="search-more-studies">Show all {hits.length} studies</button>
            )}
          </section>
        );
      })}

      {q.trim() && res && !any && (
        <p class="small srch__none" data-testid="search-none">Nothing on this phone matches “{q.trim()}”. Try a marker, a food, a supplement or a cell system.</p>
      )}

      <section class="card fcard srch__later" aria-labelledby="srch-later" data-testid="search-later">
        <span class="fcard__head">
          <h2 class="fcard__title" id="srch-later"><Icon d={SPARK} size={20} class="icon--accent" />Ask in Your Own Words</h2>
          <span class="pill pill--grey">Later</span>
        </span>
        <p class="small">Answers only from the data pack and your own data, each naming its source, worked out on this phone and labelled as generated. It comes first through the Android app.</p>
      </section>
    </main>
  );
}

function Row({ h }: { h: Hit }) {
  return (
    <div class="srch__row" data-testid={`hit-${h.kind}-${h.id}`}>
      <a href={h.href}>
        <b>{h.title}</b>
        <span class="small">{h.sub}</span>
      </a>
      {h.add && <a class="btn btn--small btn--soft" href={h.add} aria-label={`Add ${h.title}`}>Add</a>}
    </div>
  );
}
