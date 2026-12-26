import { Fragment } from 'preact';
import { coachOnly } from '../setup/opens';
import { hasLifestyle } from '../lifestyle/has';
import { useEffect, useState } from 'preact/hooks';
import { subroute } from '../app/router';
import { lazyPart } from '../app/lazy';
import { dataVersion, getSetting, setSetting } from '../data/settings';
import { personalDb } from '../data/personal';
import { CALM_HIDES, calmNote, focusCards, loadFocus, todayTab, TODAY_TABS, visibleCards, type FocusCard, type TodayTab } from '../today/focus';
import { layoutCards, layoutNow, LAYOUTS, loadLayout } from '../today/layouts';
import { firstWeekPrefs, loadFirstWeekPrefs } from '../today/first-week-prefs';
import { GUARD_DAY_KEY, guardShown, type GuardDay } from '../today/guard-budget';
import { MainHead, SubHead } from './MainHead';
import { calm } from '../app/prefs';
import { BioAgeCard } from './BioAgePanel';
import { FocusExplore, FocusFlags, FocusPlan } from './FocusCards';
import { saveSetup, setup, SETUP_ROUTE } from '../setup/setup';
import { setupDay, setupLine, tailorDue } from '../setup/rules';
import { localDay } from '../ui/day';
import type { DayStatus } from '../today/status';
import { levelOf, type SymptomLevel } from '../today/symptoms';
import { useEvening } from './evening-hook';
import type { Evening } from '../today/evening';
import type { Session } from '../data/db';
import { useMarkerRows } from '../markers/data';
import { ageOn, profile } from '../markers/profile';
import { BriefingCard, BodyCard, DailyLine, useTodayData, useWeeklyDue, ICON, Icon, UnwellCard, WeeklyDueCard, type TodayData } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

// The Health Score card loads on first use, with the capacities it counts; the capacities themselves are in Map.
const FocusHealth = lazyPart(() => import('./HealthScore').then((m) => m.FocusHealth));
// The insight cards and their rule engine load with the first card that needs them.
const insightChunk = () => import('./InsightCards');
const InsightFeedCard = lazyPart(() => insightChunk().then((m) => m.InsightFeedCard), { snap: 'insights' });
const InsightFocusCard = lazyPart<{ id: FocusCard }>(() => insightChunk().then((m) => m.InsightFocusCard));
// The Health card (Phase 13, 1.10.0-alpha.71): five insight cards' judgements in one, with the insight engine.
const HealthCard = lazyPart(() => insightChunk().then((m) => m.HealthCard));
const GlycationCard = lazyPart(() => import('./Glycation').then((m) => m.GlycationCard));
const BuyingStackCard = lazyPart(() => import('./Kitchen').then((m) => m.BuyingStackCard));
const CookingSpreadCard = lazyPart(() => import('./Kitchen').then((m) => m.CookingSpreadCard));
const OrganicCard = lazyPart(() => import('./Kitchen').then((m) => m.OrganicCard));
const SkinAgeCard = lazyPart(() => import('./SkinAge').then((m) => m.SkinAgeCard));
const FocusWorkout = lazyPart(() => import('./Workouts').then((m) => m.FocusWorkout), { snap: 'workout' });
const FocusCardio = lazyPart<{ status?: DayStatus; unwell?: SymptomLevel | null }>(() => import('./CardioCard').then((m) => m.FocusCardio), { snap: 'cardio' });
// Metabolism's card loads with the Metabolism screen (1.10.0-alpha.29).
const FocusMetabolism = lazyPart(() => import('./Metabolism').then((m) => m.FocusMetabolism));
// The first week after onboarding (1.10.0-alpha.31): the blueprint and the quick test, with their own styles.
const DayOneCards = lazyPart<{ day: number }>(() => import('./DayOne').then((m) => m.DayOne));
// Do Next (board 93, 1.10.0-alpha.49): your next best reading, as Map › your capacity gives it.
const DoNext = lazyPart(() => import('./DoNext').then((m) => m.DoNextCard), { snap: 'next' });
// Coach mode (board 90, 1.10.0-alpha.45): with Coach as the only pick, the feed leads to Explore; loaded on first use.
const CoachFocus = lazyPart(() => import('./Explore').then((m) => m.CoachFocus));
// Yesterday → Today (board 79, 1.10.0-alpha.47): reads 90 mornings and Plan's doses, so it loads on first use.
const PairsFocus = lazyPart(() => import('./Pairs').then((m) => m.YesterdayCard), { snap: 'pairs' });
// Today’s Priorities (board 145, 1.10.0-alpha.61): runs the Playbook, so it loads with its card
const TodayPriorities = lazyPart<{ data: TodayData }>(() => import('./PlaybookFocus').then((m) => m.TodayPriorities), { snap: 'priorities' });
// Three for Today, the guardrail, staff cards and youth mode (1.10.0-alpha.38) load with the briefing.
const ThreeForToday = lazyPart<{ data: TodayData }>(() => import('./Actions').then((m) => m.ThreeForToday), { snap: 'actions' });
// The payoff card (1.10.0-alpha.39), a day or three after a Recover morning, above the briefing.
// Today › Week and Month (1.10.0-alpha.39, boards 110 and 111).
// Calm mode (navigation build 4, 1.10.0-alpha.44): the four weeks instead of the daily scores.
const FourWeeksCard = lazyPart(() => import('./Week').then((m) => m.FourWeeksCard));
const WeekTab = lazyPart(() => import('./Week').then((m) => m.WeekTab));
const MonthTab = lazyPart(() => import('./Month').then((m) => m.MonthTab));
// Daily activity from Health Connect (Phase 7, revised in 1.10.0-alpha.51): Today in Motion (board 117), By Sport (120).
const MotionCard = lazyPart<{ slim?: boolean }>(() => import('./Motion').then((m) => m.MotionCard), { quiet: true, snap: 'motion' });
const SportScreen = lazyPart(() => import('./Motion').then((m) => m.SportScreen));
const ShareScreen = lazyPart(() => import('./Motion').then((m) => m.ShareScreen));
// Today › Cardio Load Buildup (1.10.0-alpha.54, boards 129–134), opened from the My Focus card, Week and Workouts.
const CardioBuildup = lazyPart(() => import('./CardioBuildup').then((m) => m.CardioBuildup));
// Values to Watch (1.10.0-alpha.40), at the top until every value is back in range.
const ValuesCard = lazyPart(() => import('./Watch').then((m) => m.ValuesCard), { quiet: true });

/** Values to Watch loads once something could be out of range: a stored reading, or under 18 (height each quarter). */
function Values() {
  const rows = useMarkerRows();
  const age = ageOn(profile.value, localDay());
  if (!rows || (!rows.length && !(age !== null && age >= 0 && age < 18))) return null;
  return <ValuesCard />;
}
// The Body card (1.10.0-alpha.40), with weight kept off for under-18s.
const FocusBody = lazyPart<{ tab?: boolean }>(() => import('./FocusBody').then((m) => m.FocusBody));
// This Week's Momentum (its own chunk since 1.10.0-alpha.40).
const WeekCard = lazyPart<{ focus?: boolean }>(() => import('./WeekCard').then((m) => m.WeekCard), { snap: 'week' });
// Today So Far (board 116, 1.10.0-alpha.41): the top card once the day's main workout has ended, or from 18:00.
// Home's group tiles and the head over My Focus (Phase 13, 1.10.0-alpha.70): their own chunk and styles (the start-up
// stylesheet is full); the space they take is kept while they load, so nothing below them moves.
const GroupTiles = lazyPart(() => import('./Groups').then((m) => m.GroupTiles), { hold: 100 });
const FocusHead = lazyPart(() => import('./Groups').then((m) => m.FocusHead), { hold: 42 });
const TodaySoFar = lazyPart<{ data: TodayData; ev: Evening<Session> }>(() => import('./TodaySoFar').then((m) => m.TodaySoFar));

/** The top of My Focus: the morning briefing, then Today So Far; a paused morning stays paused all day. */
function TopCard({ data }: { data: TodayData }) {
  const ev = useEvening();
  return ev && !data.b.pause ? <TodaySoFar data={data} ev={ev} /> : <BriefingCard data={data} />;
}

const PayoffCard = lazyPart<{ data: TodayData }>(() => import('./Payoff').then((m) => m.PayoffCard), { quiet: true });
// Your Numbers and Night Signals (1.10.0-alpha.37) load with the first of them.
const nightChunk = () => import('./NightCards');
const FocusNumbers = lazyPart<{ data: TodayData }>(() => nightChunk().then((m) => m.FocusNumbers), { snap: 'numbers' });
const FocusSignals = lazyPart<{ data: TodayData }>(() => nightChunk().then((m) => m.FocusSignals), { snap: 'signals' });
// Why this status (design board 104, 1.10.0-alpha.37) loads with the Briefing tab.
// Why this status (board 104) and the guardrail (board 112): screens one level down since 1.10.0-alpha.42.
const WhyScreen = lazyPart<{ data: TodayData }>(() => import('./Why').then((m) => m.WhyScreen));
const GuardrailScreen = lazyPart<{ data: TodayData }>(() => import('./Actions').then((m) => m.GuardrailScreen));

function DayOne() {
  const day = setupDay(setup.value, localDay());
  const fw = firstWeekPrefs.value;
  return day === null || (!fw.steps && !fw.test) ? null : <DayOneCards day={day} />;
}

/** Today | Week | Month (boards 93 and 103): one switch under the header, links so each has its own address. */
function TodaySwitch({ current }: { current: TodayTab }) {
  return (
    <nav class="segmented segmented--links todayswitch" aria-label="Today sections" data-testid="today-switch">
      {TODAY_TABS.map((t) => (
        <a key={t.id} href={t.id ? `#/today/${t.id}` : '#/today'} aria-current={t.id === current ? 'page' : undefined} data-testid={`tab-${t.id || 'focus'}`}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}

/** One card of My Focus; a group's page (Home › Health…) draws its cards with it too. */
export function FocusCardView({ id, data }: { id: FocusCard; data: TodayData }) {
  switch (id) {
    case 'actions': return <ThreeForToday data={data} />;
    case 'motion': return <MotionCard slim />;
    case 'readiness': return <FocusNumbers data={data} />;
    case 'plan': return <FocusPlan />;
    case 'signals': return <FocusSignals data={data} />;
    case 'feel': return <BodyCard data={data} focus />;
    case 'bioage': return <BioAgeCard empty compact />;
    case 'week': return <WeekCard focus />;
    case 'workout': return <FocusWorkout />;
    case 'cardio': return <FocusCardio {...(data.b.status ? { status: data.b.status } : {})} unwell={levelOf(data.m.unwell, data.m.symptoms)} />;
    case 'health': return <FocusHealth />;
    case 'metabolism': return <FocusMetabolism />;
    case 'healthsum': return <HealthCard />;
    case 'glycation': return hasLifestyle() ? <GlycationCard /> : null;
    case 'buying': return <BuyingStackCard />;
    case 'cooking': return <CookingSpreadCard />;
    case 'organic': return <OrganicCard />;
    case 'skinage': return <SkinAgeCard />;
    case 'body': return <FocusBody />;
    case 'line': return <DailyLine status={data.b.status ?? undefined} />;
    case 'flags': return <FocusFlags />;
    case 'explore': return coachOnly(setup.value) ? <CoachFocus /> : <FocusExplore />;
    case 'pairs': return <PairsFocus />;
    case 'next': return <DoNext />;
    case 'priorities': return hasLifestyle() ? <TodayPriorities data={data} /> : null;
    case 'insights': return <InsightFeedCard />;
    default: return <InsightFocusCard id={id} />;
  }
}

/** "Set up for: athlete (main), with longevity. Change": what onboarding set My Focus up for (board 57); dismissible. */
function SetupLine() {
  const s = setup.value;
  if (!s || s.kept || s.lineHidden) return null;
  return (
    <p class="small setupline" data-testid="setup-line">
      <span>{setupLine(s)} <a href={SETUP_ROUTE} data-testid="setup-change">Change</a></span>
      <button type="button" class="linkbtn" aria-label="Hide this line" onClick={() => void saveSetup({ ...s, lineHidden: true })} data-testid="setup-hide">×</button>
    </p>
  );
}

const MOVES: [string, string][] = [
  // Home and its six groups (Phase 13, 1.10.0-alpha.70)
  ['Today', 'Home, in the bar: the same feed, with six group tiles at the top.'],
  ['Stack', 'Home › Nutrition › Your Stack.'],
  ...(hasLifestyle() ? [['Playbook', 'Home › Playbook › Your Playbook.'] as [string, string]] : []),
  ['Health Score', 'Capabilities: Home › Capabilities, and Map.'],
  ['Train', 'Plan, in the bar. Today’s plan is Plan › Day.'],
  ['Markers', 'Map, in the bar.'],
  ['Settings', 'You: tap your picture at the top.'],
  ['Warnings and notifications', 'Inbox: the bell at the top.'],
  ['Morning check-in, imports, lab results', 'Add: the round button beside the bar.'],
  ['Today’s row of tiles', 'One feed, with Today, Week and Month at the top.'],
  ['Briefing details', 'Why this status, on the briefing.'],
  ['Body, Bio-age', 'Home › Body and Home › Health, and Map: Body and Bio-age, beside Categories.'],
  ['Systems, Metabolism, Network', 'Map: the overview graph, Categories and each category’s page.'],
  ['Weekly review', 'Today › Week.']
];

/**
 * Navigation build 1 (1.10.0-alpha.30): a one-time card for a phone that already holds data, saying where each
 * place went. Old links still open the right screen. Hidden for good once dismissed.
 */
function useMovedDue(): [boolean, () => void] {
  const [show, setShow] = useState(false);
  useEffect(() => {
    void (async () => {
      // Navigation builds 2 and 3 (1.10.0-alpha.42 and 43) moved Today's tiles, then Health Score, Body and Bio-age
      // to Map; Home and its groups (1.10.0-alpha.70) moved them again, so the card shows once more, with every move.
      if (await getSetting('nav.movedSeen4', false)) return;
      const db = personalDb();
      const [a, b] = await Promise.all([db.markerLogs.count(), db.checkIns.count()]);
      setShow(a + b > 0);
    })();
  }, []);
  return [show, () => setShow(false)];
}

function MovedCard({ onDone }: { onDone: () => void }) {
  return (
    <section class="card fcard moved" data-testid="moved-card" aria-labelledby="moved-h">
      <span class="fcard__title" id="moved-h"><Icon d={ICON.compass} size={20} class="icon--accent" />The App Has a New Layout</span>
      <span class="small">Home leads the bar, with six group tiles over My Focus; Plan, Map, Library and Add stay. Nothing was removed, and your data stays as it is.</span>
      <ul class="moved__list">
        {MOVES.map(([from, to]) => (
          <li key={from}><b>{from}</b> → {to}</li>
        ))}
      </ul>
      <span class="btnrow">
        <button type="button" class="btn btn--small btn--soft" onClick={() => void setSetting('nav.movedSeen4', true).then(onDone)} data-testid="moved-ok">Got it</button>
      </span>
    </section>
  );
}

/** Not sure yet, a week on: one card asks whether to tailor My Focus. */
function TailorCard() {
  const s = setup.value;
  if (!s || !tailorDue(s, localDay())) return null;
  return (
    <section class="card fcard" data-testid="tailor">
      <span class="fcard__title"><HeadIcon f="setup" />Want to Tailor This?</span>
      <span class="small">You kept it simple a week ago. Pick what describes you, and My Focus starts from that; Edit still changes it.</span>
      <span class="btnrow">
        <a class="btn btn--small btn--primary" href={SETUP_ROUTE} data-testid="tailor-yes">Tailor it</a>
        <button type="button" class="btn btn--small btn--outline" onClick={() => void saveSetup({ ...s, tailorAnswered: true })} data-testid="tailor-no">Keep it simple</button>
      </span>
    </section>
  );
}

/**
 * The one-time and weekly cards in one line (Opening Today, board 157; 1.10.0-alpha.64): what moved in the app, the
 * weekly health check, what My Focus was set up for, and whether to tailor it. Opened in place.
 */
function ForYou() {
  const [moved, movedDone] = useMovedDue();
  const weekly = useWeeklyDue();
  const s = setup.value;
  const items = [
    moved ? 'what moved in the app' : null,
    weekly ? 'this week’s health check' : null,
    s && !s.kept && !s.lineHidden ? 'what Today is set up for' : null,
    s && tailorDue(s, localDay()) ? 'tailoring My Focus' : null
  ].filter((x): x is string => !!x);
  if (!items.length) return null;
  return (
    <details class="foryou" data-testid="for-you">
      <summary class="suggest" data-testid="for-you-open">
        <Icon d={ICON.compass} size={20} />
        <span class="suggest__text">
          <b>{items.length === 1 ? '1 thing for you' : `${items.length} things for you`}</b>
          <span class="small">{items.join(', ').replace(/^./, (c) => c.toUpperCase())}</span>
        </span>
      </summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '12px' }}>
        {moved && <MovedCard onDone={movedDone} />}
        <WeeklyDueCard />
        <SetupLine />
        <TailorCard />
      </div>
    </details>
  );
}

/** Whether this morning's guardrail shows (Three for Today then leads Your Top Three, board 159). */
function useGuardToday(): boolean {
  const [saved, setSaved] = useState<GuardDay | null>(null);
  useEffect(() => {
    void getSetting<GuardDay | null>(GUARD_DAY_KEY, null).then(setSaved);
  }, []);
  const g = guardShown.value ?? saved;
  return !!g && g.day === localDay() && !!g.id;
}

/**
 * Today, one feed (Opening Today, Option A, boards 157–159; 1.10.0-alpha.64): what needs you first (feeling unwell,
 * values to watch), the morning card (the briefing after the check-in), the payoff and the first week when they
 * apply, Your Top Three, the one-time cards in one line, the rest of your cards, and Your Cards with Edit at the
 * bottom (Nova, 23 December).
 */
function TodayFeed({ data }: { data: TodayData }) {
  useEffect(() => {
    void loadFocus();
    void loadLayout();
    void loadFirstWeekPrefs();
  }, [dataVersion.value]);
  // Calm mode hides the cards that are daily scores (CALM_HIDES); guardrails, values to watch and staff cards always show
  const { shown: cards, hidden } = visibleCards(focusCards.value, calm.value);
  // Option B (board 160): the layout fixes the top; your other cards follow in your order
  const layout = layoutNow(setup.value);
  const { top, rest } = layoutCards(layout, cards, { guardToday: useGuardToday(), lifestyle: hasLifestyle(), calmHidden: calm.value ? CALM_HIDES : [] });
  return (
    <>
      <FocusHead />
      <UnwellCard m={data.m} />
      <Values />
      <TopCard data={data} />
      <PayoffCard data={data} />
      <DayOne />
      {/* one keyed list: a card that crosses from the top three to the rest, as the stored order or this
          morning's guardrail arrives, moves without being drawn again (it keeps what it holds open) */}
      {[
        ...(top.length > 0
          ? [
              <div key="h-top" class="tabhead" data-testid="top-three">
                <h2 class="eyebrow"><HeadIcon f="top" />{top.length === 3 ? 'Your Top Three' : top.length === 1 ? 'Your Top Card' : 'Your Top Cards'}</h2>
                <a class="fcard__more" href="#/you/layout" data-testid="top-edit">Layout ›</a>
              </div>
            ]
          : []),
        ...top.map((id) => <FocusCardView key={id} id={id} data={data} />),
        <ForYou key="for-you" />,
        ...(calm.value ? [<Fragment key="four-weeks"><FourWeeksCard /></Fragment>] : []),
        ...(rest.length > 0 ? [<h2 key="h-more" class="eyebrow tabhead" data-testid="more-today"><HeadIcon f="more" />More for Today</h2>] : []),
        ...rest.map((id) => <FocusCardView key={id} id={id} data={data} />)
      ]}
      <section class="card fcard" data-testid="your-cards" aria-labelledby="yc-h">
        <span class="fcard__head">
          <h2 class="fcard__title" id="yc-h"><HeadIcon f="setup" />Your Cards</h2>
          <a class="fcard__more" href="#/today/focus" data-testid="focus-edit-link">Edit ›</a>
        </span>
        <span class="small" data-testid="your-cards-layout">
          Your layout, {LAYOUTS[layout].name}, sets the top of Today. {LAYOUTS[layout].rest === 'none' ? 'It shows no other cards.' : cards.length ? 'Edit hides or moves the cards under it, and sets what the morning card shows.' : 'No other cards chosen. Tap Edit to pick some.'}{' '}
          <a href="#/you/layout" data-testid="layout-link">Today’s Layout ›</a>
        </span>
        {calm.value && <span class="small" data-testid="calm-note">{calmNote(hidden)} <a href="#/you">Turn it off in You</a>.</span>}
      </section>
    </>
  );
}

function TabBody({ tab, data }: { tab: TodayTab; data: TodayData }) {
  switch (tab) {
    case '': return <TodayFeed data={data} />;
    case 'readiness':
      return (
        <>
          <SubHead back="#/today" crumb="Home › Briefing" />
          <WhyScreen data={data} />
        </>
      );
    case 'guardrail':
      return (
        <>
          <SubHead back="#/today" crumb="Home › Briefing › Guardrail" />
          <GuardrailScreen data={data} />
        </>
      );
    case 'week':
      return (
        <>
          <WeekTab />
          <WeekCard />
        </>
      );
    case 'month': return <MonthTab />;
    case 'sport': return <SportScreen />;
    case 'share': return <ShareScreen />;
    case 'cardio':
      return (
        <>
          <SubHead back="#/today" crumb="Home › Cardio Load" />
          <h1 class="cl-h1">Cardio Load Buildup</h1>
          <CardioBuildup />
        </>
      );
  }
}

export function Today() {
  const today = useTodayData();
  const tab = todayTab(subroute.value) ?? '';
  const top = tab === '' || tab === 'week' || tab === 'month';
  return (
    <main class="screen screen--today">
      {top && (
        <>
          <MainHead title="Home" date />
          {!coachOnly(setup.value) && <GroupTiles />}
          <TodaySwitch current={tab} />
        </>
      )}
      <TabBody tab={tab} data={today} />
    </main>
  );
}
