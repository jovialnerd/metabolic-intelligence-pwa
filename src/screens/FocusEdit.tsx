import { useEffect, useRef, useState } from 'preact/hooks';
import { hasLifestyle } from '../lifestyle/has';
import { DOMAINS, RULES, type InsightId } from '../insights/rulepack';
import { scienceOn, setup } from '../setup/setup';
import { focusFor } from '../setup/goals';
import { andList, CALM_HIDES, cardName, FOCUS_CARDS, FOCUS_KEEP, PLAIN_SUB, FOCUS_DEFAULT, FOCUS_INSIGHTS, focusCards, loadFocus, saveFocus, withDayCards, type FocusCard } from '../today/focus';
import { chosenLayout, LAYOUT_IDS, LAYOUTS, layoutFor, layoutNow, layoutTop, loadLayout, mergeRest, saveLayout, type LayoutId } from '../today/layouts';
import { loadMorningPrefs, MORNING_DEFAULT, saveMorningPrefs, type MorningPrefs } from '../today/morning';
import { coachOnlySetup, FIRST_WEEK_DEFAULT, loadFirstWeekPrefs, saveFirstWeekPrefs, type FirstWeekPrefs } from '../today/first-week-prefs';
import { setupDay } from '../setup/rules';
import { planOf } from '../setup/polar';
import { localDay } from '../ui/day';
import { calm, setCalm } from '../app/prefs';
import { Icon } from './TodayCards';

/** A card's name and line in the picker, and its evidence level for insight cards. */
function words(id: FocusCard): [string, string, string?] {
  if (id === 'insights') return ['Insights for you', 'New · the feed: up to 3 to work on, and your best win'];
  if (id in FOCUS_CARDS) {
    const [t, sub] = FOCUS_CARDS[id as keyof typeof FOCUS_CARDS];
    return [t, (!scienceOn.value && PLAIN_SUB[id as keyof typeof FOCUS_CARDS]) || sub];
  }
  const r = RULES[id as InsightId];
  return [r.title, (!scienceOn.value && r.plainSub) || r.sub, r.evidence];
}

/** The cards you can add, grouped: the feed, the insight cards by domain, then the other cards. */
function groups(chosen: FocusCard[]): { title: string; ids: FocusCard[] }[] {
  const free = (ids: FocusCard[]) => ids.filter((id) => !chosen.includes(id));
  const insight = [...FOCUS_INSIGHTS, 'bioage'] as FocusCard[];
  return [
    { title: 'The insight feed', ids: free(['insights']) },
    ...DOMAINS.map((d) => ({ title: d.label, ids: free(insight.filter((id) => RULES[id as InsightId].domain === d.id)) })),
    { title: 'More Cards', ids: free((Object.keys(FOCUS_CARDS) as FocusCard[]).filter((id) => id !== 'bioage' && ((id !== 'priorities' && id !== 'glycation') || hasLifestyle()))) }
  ].filter((g) => g.ids.length > 0);
}

const same = (a: FocusCard[], b: FocusCard[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** What the morning card shows (board 159), in Edit Today's words. */
const MORNING_ROWS: [keyof MorningPrefs, string, string][] = [
  ['session', 'Day type and your session', 'From your usual week in Train'],
  ['numbers', 'Last night’s numbers', 'Sleep, HRV and resting pulse against your usual; Calm mode hides them'],
  ['week', 'This week', 'Days on plan so far, from Monday'],
  ['next', 'Next on your day', 'The next timed step from Plan › Day'],
  ['name', 'Your first name in the greeting', 'As typed in You › Profile']
];

/** The safety cards: always first, only on the days they apply, not movable (board 159). */
const ALWAYS: [string, string][] = [
  ['Feeling unwell', 'From your check-in'],
  ['Values to watch', 'A lab or reading outside its range'],
  ['This morning’s guardrail', 'At most one a morning, in Three for Today, which then comes first']
];

/** Today › My Focus › Edit: tick the cards to show, drag ≡ (or use the arrow keys on it) to order them, Confirm to keep. */
export function FocusEdit() {
  const [order, setOrder] = useState<FocusCard[]>(focusCards.value);
  const [start, setStart] = useState<FocusCard[]>(focusCards.value);
  const [dragging, setDragging] = useState<FocusCard | null>(null);
  const [said, setSaid] = useState('');
  const [prefs, setPrefs] = useState<MorningPrefs>(MORNING_DEFAULT);
  const [prefsStart, setPrefsStart] = useState<MorningPrefs>(MORNING_DEFAULT);
  const [layout, setLayout] = useState<LayoutId>(layoutNow(setup.value));
  const [layoutStart, setLayoutStart] = useState<LayoutId>(layoutNow(setup.value));
  const list = useRef<HTMLUListElement>(null);
  const touched = useRef(false);
  const prefsTouched = useRef(false);
  // Your First Week (1.10.0-alpha.66): only during the seven days after setup
  const [fw, setFw] = useState<FirstWeekPrefs>(FIRST_WEEK_DEFAULT);
  const [fwStart, setFwStart] = useState<FirstWeekPrefs>(FIRST_WEEK_DEFAULT);
  const fwTouched = useRef(false);
  const weekDay = setupDay(setup.value, localDay());
  const coachOnly = coachOnlySetup(setup.value);
  useEffect(() => {
    void loadFirstWeekPrefs().then((p) => {
      if (!fwTouched.current) setFw(p);
      setFwStart(p);
    });
  }, []);
  useEffect(() => {
    // The stored choice wins over this device's copy, unless you have already changed something here.
    void loadFocus().then((v) => {
      if (touched.current) return;
      setOrder(v);
      setStart(v);
    });
    void loadMorningPrefs().then((p) => {
      // a switch already tapped here is not undone by the stored value arriving late
      if (!prefsTouched.current) setPrefs(p);
      setPrefsStart(p);
    });
    void loadLayout().then(() => {
      const l = layoutNow(setup.value);
      if (!touched.current) setLayout(l);
      setLayoutStart(l);
    });
  }, []);
  // Option B (board 160): the layout's top stays as it is; the cards under it are yours to hide or move down
  const top = layoutTop(layout, hasLifestyle());
  const noRest = LAYOUTS[layout].rest === 'none';
  const rest = order.filter((x) => !top.includes(x));
  const change = (next: FocusCard[]) => {
    touched.current = true;
    setOrder(next);
  };
  const add = noRest ? [] : groups([...order, ...top]);
  const prefsChanged = (Object.keys(prefs) as (keyof MorningPrefs)[]).some((k) => prefs[k] !== prefsStart[k]);
  const fwChanged = fw.steps !== fwStart.steps || fw.test !== fwStart.test;
  const fwRows: [keyof FirstWeekPrefs, string, string][] = weekDay === null
    ? []
    : coachOnly
      ? [['steps', 'Your Blueprint', 'Your plan in one card, for the first week']]
      : [
          ['steps', 'Your First Week', `Today’s small step, day ${weekDay} of 7; on day one, your blueprint`],
          ['test', planOf(setup.value).test.title, 'The first week’s daily test; you can still log it in the check-in']
        ];
  const changed = !same(order, start) || prefsChanged || fwChanged || layout !== layoutStart || (chosenLayout.value === null && layout !== layoutFor(setup.value));
  const label = (id: FocusCard) => words(id)[0];

  const move = (id: FocusCard, to: number) => {
    const others = rest.filter((x) => x !== id);
    const at = Math.max(0, Math.min(others.length, to));
    const nextRest = [...others.slice(0, at), id, ...others.slice(at)];
    if (!same(nextRest, rest)) {
      change(mergeRest(order, top, nextRest));
      setSaid(`${label(id)} moved to place ${at + 1} of ${nextRest.length} under the layout’s top.`);
    }
  };
  const pickLayout = (l: LayoutId) => {
    touched.current = true;
    setLayout(l);
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging || !list.current) return;
    const rows = [...list.current.querySelectorAll<HTMLElement>('li[data-id]')].filter((r) => r.dataset.id !== dragging);
    move(dragging, rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 < e.clientY; }).length);
  };
  const confirm = async () => {
    if (prefsChanged) await saveMorningPrefs(prefs);
    if (fwChanged) await saveFirstWeekPrefs(fw);
    if (layout !== layoutStart || chosenLayout.value === null) await saveLayout(layout);
    if (!same(order, start)) await saveFocus(order);
    window.location.hash = '#/today';
  };

  return (
    <main class="screen pickscreen" data-testid="focus-edit">
      <header class="subhead">
        <a class="iconbtn" href="#/today" aria-label="Back to Home without saving"><Icon d="M15 5l-7 7 7 7" size={22} /></a>
      </header>
      <h1 class="picktitle">Edit My Focus</h1>
      <p class="small" style={{ margin: '-8px 4px 0' }}>What you see first when you open the app, top to bottom.</p>
      <section class="card" data-testid="edit-always">
        <h2>Always First, When They Apply</h2>
        <ul class="pick">
          {ALWAYS.map(([t, s]) => (
            <li key={t}>
              <span class="pick__item">
                <Icon d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z" size={20} />
                <span><b>{t}</b><span class="small">{s}</span></span>
              </span>
            </li>
          ))}
        </ul>
        <p class="small">Safety stays on top. These show only on the days they apply.</p>
      </section>
      <section class="card" data-testid="edit-morning">
        <h2>Your Morning Card</h2>
        <p class="small">On top until you check in, then your morning briefing.</p>
        <ul class="pick">
          {MORNING_ROWS.map(([k, t, s]) => (
            <li key={k}>
              <span class="pick__item">
                <span><b>{t}</b><span class="small">{s}</span></span>
              </span>
              <button type="button" class="switch" role="switch" aria-checked={prefs[k]} aria-label={t} onClick={() => { prefsTouched.current = true; setPrefs({ ...prefs, [k]: !prefs[k] }); }} data-testid={`morning-${k}`}>
                <span />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {fwRows.length > 0 && (
        <section class="card" data-testid="edit-first-week">
          <h2>Your First Week</h2>
          <p class="small">Under the morning card for the seven days after setup. After that this goes, and the week stays in You › Your First Week.</p>
          <ul class="pick">
            {fwRows.map(([k, t, s]) => (
              <li key={k}>
                <span class="pick__item">
                  <span><b>{t}</b><span class="small">{s}</span></span>
                </span>
                <button type="button" class="switch" role="switch" aria-checked={fw[k]} aria-label={t} onClick={() => { fwTouched.current = true; setFw({ ...fw, [k]: !fw[k] }); }} data-testid={`first-week-${k}`}>
                  <span />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section class="card" data-testid="edit-layout">
        <h2>Top of Your Layout: {LAYOUTS[layout].name}</h2>
        <p class="small">{LAYOUTS[layout].sub}. Right under the morning card; the top stays as it is. A layout changes it.</p>
        <ol class="pick">
          {top.map((id, i) => (
            <li key={id} data-testid={`top-${id}`}>
              <span class="pick__item">
                <Icon d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z" size={20} />
                <span><b>{i + 1}. {label(id)}</b><span class="small">{words(id)[1]}</span></span>
              </span>
            </li>
          ))}
        </ol>
        <h3 class="pickgroup__title">Start From a Layout</h3>
        <div role="group" aria-label="Start from a layout" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {LAYOUT_IDS.map((l) => (
            <button key={l} type="button" class={`btn btn--small ${l === layout ? 'btn--primary' : 'btn--outline'}`} aria-pressed={l === layout} onClick={() => pickLayout(l)} data-testid={`layout-${l}`}>{LAYOUTS[l].name}</button>
          ))}
        </div>
        <p class="small">Picked from your answers at the start{setup.value ? `: ${LAYOUTS[layoutFor(setup.value)].name}` : ''}. Your changes below stay yours. <a href="#/you/layout">Today’s Layout ›</a></p>
      </section>
      <div class="tabhead tabhead--sub">
        <h2>Then, Your Cards</h2>
        <button type="button" class="btn btn--small btn--primary" onClick={() => change(setup.value && !setup.value.kept ? focusFor(setup.value) : withDayCards(FOCUS_DEFAULT))} data-testid="focus-reset">Reset to default</button>
      </div>
      <p class="small">{noRest ? 'The Coach layout shows no other cards on Home: no personal scores. Pick another layout to show yours.' : 'Under the layout’s top, in this order. Untick a card to hide it; drag ≡ to move it.'}</p>
      {calm.value && (
        <div class="card card--info pickinfo" data-testid="focus-calm-note">
          <Icon d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 11v6M12 7.5v.5" size={20} />
          <span>
            <b>Calm mode is on.</b> {andList(CALM_HIDES.filter((id) => id !== 'priorities' || hasLifestyle()).map(cardName))} stay off Home even when ticked.{' '}
            <button type="button" class="linkbtn" onClick={() => setCalm(false)} data-testid="focus-calm-off">Turn Calm mode off</button>
          </span>
        </div>
      )}
      {noRest ? null : rest.length === 0 ? (
        <p class="card small">No cards under the layout’s top: Home shows the top only. Tick a card below to add it.</p>
      ) : (
        <ul class="card pick" ref={list} onPointerMove={onMove} onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}>
          {rest.map((id, i) => (
            <li key={id} data-id={id} class={dragging === id ? 'is-dragging' : ''}>
              <label class="pick__item">
                <input type="checkbox" checked disabled={FOCUS_KEEP.includes(id)} onChange={() => change(order.filter((x) => x !== id))} data-testid={`pick-${id}`} />
                <span><b>{label(id)}</b><span class="small">{FOCUS_KEEP.includes(id) ? 'Stays on: the morning’s guardrail shows in it' : words(id)[1]}</span>{calm.value && CALM_HIDES.includes(id) && <span class="pick__calm" data-testid={`calm-tag-${id}`}>Hidden while Calm mode is on</span>}</span>
              </label>
              <button
                type="button"
                class="pick__handle"
                aria-label={`Reorder ${label(id)}, place ${i + 1} of ${rest.length} under the layout’s top. Use the up and down arrows.`}
                data-testid={`order-${id}`}
                onPointerDown={(e) => {
                  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                  setDragging(id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    move(id, i + (e.key === 'ArrowUp' ? -1 : 1));
                  }
                }}
              >
                <Icon d="M4 7h16M4 12h16M4 17h16" size={24} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p class="small">Drag ≡ to change the order. With a keyboard, focus ≡ and press the up or down arrow.</p>
      <p class="visually-hidden" aria-live="polite">{said}</p>
      {add.length > 0 && (
        <>
          <h2 class="pickhead">Add a Card</h2>
          <div class="card card--info pickinfo" data-testid="focus-insight-note">
            <Icon d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 11v6M12 7.5v.5" size={20} />
            <span><b>New: every insight card can go in My Focus.</b> Tick one to add it; it then stays in My Focus in every state: a win, something to work on, or a note for your doctor. With nothing to report it shows one quiet line. Cards you leave out still reach you through Insights for you.</span>
          </div>
          {add.map((g) => (
            <section key={g.title} class="pickgroup" data-testid={`pickgroup-${g.title}`}>
              <h3 class="pickgroup__title">{g.title}</h3>
              {g.title === 'More Cards' && <p class="small">Cards you leave out stay in their group: the tiles at the top of Home (Readiness, Health, Body, Nutrition, Capabilities{hasLifestyle() ? ', Playbook' : ''}).</p>}
              <ul class="card pick">
                {g.ids.map((id) => {
                  const [name, sub, tier] = words(id);
                  return (
                    <li key={id}>
                      <label class="pick__item">
                        <input type="checkbox" checked={false} onChange={() => change([...order, id])} data-testid={`pick-${id}`} />
                        <span><b>{name}{tier && <span class="pick__tier">{tier} evidence</span>}</b><span class="small">{sub}</span>{calm.value && CALM_HIDES.includes(id) && <span class="pick__calm" data-testid={`calm-tag-${id}`}>Hidden while Calm mode is on</span>}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
      <p class="small">Warnings and notifications (a backup due, a new version, flags) are in Inbox, behind the bell, whatever you choose here.</p>
      <div class="pickbar">
        <button type="button" class="btn btn--block pickbar__go" disabled={!changed} onClick={() => void confirm()} data-testid="focus-confirm">Confirm</button>
      </div>
    </main>
  );
}
