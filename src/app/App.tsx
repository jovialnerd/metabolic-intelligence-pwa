import { BAR, barItemFor, route, subparam, subroute, type Route } from './router';
import { Train } from '../screens/Train';
import { Today } from '../screens/Today';
import { Markers } from '../screens/Markers';
import { Stack } from '../screens/Stack';
import { Splash } from '../screens/Splash';
import { lazyScreen } from './lazy';
import { hasLifestyle } from '../lifestyle/has';
import { addOpen, openAdd } from './add-state';
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { recordMapOpen } from './usage-log';
import { requestPersistence } from '../data/storage';
import { setup } from '../setup/setup';

// Wide-screen review and reading: loaded on first visit.
const Insights = lazyScreen(() => import('../screens/Insights').then((m) => m.Insights));
// 1.10.0-alpha.36: the morning check-in, the talk-to-someone screen and the weekly health check load on first use.
const CheckIn = lazyScreen(() => import('../screens/CheckIn').then((m) => m.CheckIn));
const Talk = lazyScreen(() => import('../screens/Talk').then((m) => m.Talk));
const WeeklyCheck = lazyScreen(() => import('../screens/WeeklyCheck').then((m) => m.WeeklyCheck));
// Today › Values to Watch (1.10.0-alpha.40): every value outside its range, until it is back.
const WatchScreen = lazyScreen(() => import('../screens/Watch').then((m) => m.WatchScreen));
const Library = lazyScreen(() => import('../screens/Library').then((m) => m.Library));
// Data & backup, opened from You: loaded on first visit since 1.10.0-alpha.44, to keep the start-up bundle small.
const Data = lazyScreen(() => import('../screens/Data').then((m) => m.Data));
// Search and ask (navigation build 4, 1.10.0-alpha.44): the header's search button, loaded on first use.
const Search = lazyScreen(() => import('../screens/Search').then((m) => m.Search));
// Coach mode (design boards 90 and 91, 1.10.0-alpha.45): Explore, See It As and a sample profile's preview.
const Explore = lazyScreen(() => import('../screens/Explore').then((m) => m.Explore));
const SeeItAs = lazyScreen(() => import('../screens/Explore').then((m) => m.SeeItAs));
const SamplePreview = lazyScreen(() => import('../screens/Explore').then((m) => m.SamplePreview));
// Day pairs and what came before your best days (design Phase 2, boards 80 and 81; 1.10.0-alpha.47).
const DayPairs = lazyScreen(() => import('../screens/Pairs').then((m) => m.DayPairs));
const CameBefore = lazyScreen(() => import('../screens/Pairs').then((m) => m.CameBefore));
// The guided first week's screens (design Phase 3, boards 82–85; 1.10.0-alpha.49).
const FirstWeek = lazyScreen(() => import('../screens/FirstWeek').then((m) => m.FirstWeekScreen));
// Home's group pages (Phase 13, 1.10.0-alpha.70), with the tiles' chunk.
const GroupPage = lazyScreen(() => import('../screens/Groups').then((m) => m.GroupPage));
// The Glycation Map in Home › Health (Phase 14, boards 173–174; 1.10.0-alpha.73): staging only, with the lifestyle layer.
const GlycationMap = lazyScreen(() => import('../screens/Glycation').then((m) => m.GlycationMap));
const GlycationStage = lazyScreen(() => import('../screens/Glycation').then((m) => m.GlycationStage));
// Organic or not (Phase 15, board 176; 1.10.0-alpha.74), from Home › Nutrition and a food's Buying it.
const OrganicPage = lazyScreen(() => import('../screens/Kitchen').then((m) => m.OrganicPage));
// The skin AGE reading (Phase 16, boards 177–178; 1.10.0-alpha.75), from Home › Body.
const SkinAgePage = lazyScreen(() => import('../screens/SkinAge').then((m) => m.SkinAgePage));
// Today's card picker: loaded on first use.
const FocusEdit = lazyScreen(() => import('../screens/FocusEdit').then((m) => m.FocusEdit));
// Insight cards: the whole feed and one card's detail.
const InsightsList = lazyScreen(() => import('../screens/InsightCards').then((m) => m.InsightsList));
const InsightDetail = lazyScreen(() => import('../screens/InsightCards').then((m) => m.InsightDetail));
// Navigation build 1 (1.10.0-alpha.30): Plan › Day, and the screens Today's avatar and bell open.
const Plan = lazyScreen(() => import('../screens/Plan').then((m) => m.Plan));
const PlaybookScreen = lazyScreen(() => import('../screens/Playbook').then((m) => m.Playbook));
const PlayAction = lazyScreen(() => import('../screens/Playbook').then((m) => m.PlayAction));
const SafetyCheck = lazyScreen(() => import('../screens/Playbook').then((m) => m.SafetyCheck));
const GoalsScreen = lazyScreen(() => import('../screens/Playbook').then((m) => m.Goals));
const HabitsCheck = lazyScreen(() => import('../screens/Playbook').then((m) => m.HabitsCheck));
const CheckInMonthly = lazyScreen(() => import('../screens/Playbook').then((m) => m.CheckInMonthly));
const You = lazyScreen(() => import('../screens/You').then((m) => m.You));
const Inbox = lazyScreen(() => import('../screens/You').then((m) => m.Inbox));
// You › Share a summary (1.10.0-alpha.39): the PDF for a coach or medical staff, made on the phone.
const Share = lazyScreen(() => import('../screens/Share').then((m) => m.Share));
// You › Where each screen opens (1.10.0-alpha.45): the first view of each place, for your profile.
const Opens = lazyScreen(() => import('../screens/Opens').then((m) => m.Opens));
const TodayLayout = lazyScreen(() => import('../screens/TodayLayout').then((m) => m.TodayLayout));
// Onboarding: a fresh install, or Change in My Focus and You.
const Onboarding = lazyScreen(() => import('../screens/Onboarding').then((m) => m.Onboarding));
// You › Your setup › Replay the welcome (1.10.0-alpha.31): the four screens again; nothing is written, and it ends at Today.
const Replay = lazyScreen(() => import('../screens/Welcome').then((m) => () => <m.Welcome onDone={() => location.replace('#/today')} />));

const BAR_ICON: Record<(typeof BAR)[number]['id'], string> = {
  today: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  plan: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4',
  map: 'M12 3.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM5 15.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM19 15.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM10.8 8.2l-4.6 7.6M13.2 8.2l4.6 7.6M7.5 18h9',
  library: 'M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM4 16a4 4 0 0 1 4-4h10'
};

// Add's sheet and its styles load on first use; fetched in the background a few seconds after start, so it opens at once.
let Sheet: ComponentType | null = null;
const loadSheet = () => import('./AddSheet').then((m) => (Sheet = m.AddSheet));

function AddSheetHost() {
  const open = addOpen.value;
  const [, setReady] = useState(0);
  useEffect(() => {
    if (!open || Sheet) return;
    let live = true;
    void loadSheet().then(() => live && setReady((n) => n + 1));
    return () => { live = false; };
  }, [open]);
  return open && Sheet ? <Sheet /> : null;
}

function BarIcon({ d }: { d: string }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d={d} />
    </svg>
  );
}

function Screen({ tab }: { tab: Route }) {
  switch (tab) {
    case 'today':
      switch (subroute.value) {
        case 'checkin': return <CheckIn />;
        case 'talk': return <Talk />;
        case 'weekly': return <WeeklyCheck />;
        case 'watch': return <WatchScreen />;
        case 'data': return <Data />;
        case 'focus': return <FocusEdit />;
        case 'insights': return <InsightsList />;
        case 'insight': return <InsightDetail />;
        case 'setup': return <Onboarding />;
        case 'welcome': return <Replay />;
        case 'explore': return <Explore />;
        case 'see': return subparam.value ? <SamplePreview /> : <SeeItAs />;
        case 'pairs': return <DayPairs />;
        case 'before': return <CameBefore />;
        case 'first': return <FirstWeek />;
        case 'group': return <GroupPage />;
        case 'organic': return <OrganicPage />;
        case 'skinage': return <SkinAgePage />;
        case 'glycation': return hasLifestyle() ? (subparam.value ? <GlycationStage /> : <GlycationMap />) : <Today />;
        default: return <Today />;
      }
    case 'train':
      return <Train />;
    case 'stack':
      return <Stack />;
    case 'markers':
      return <Markers />;
    case 'library':
      return <Library />;
    case 'insights':
      return <Insights />;
    case 'plan':
      if (hasLifestyle() && subroute.value === 'playbook') return <PlaybookScreen />;
      if (hasLifestyle() && subroute.value === 'action') return <PlayAction />;
      return <Plan />;
    case 'you':
      if (hasLifestyle() && subroute.value === 'safety') return <SafetyCheck />;
      if (hasLifestyle() && subroute.value === 'goals') return <GoalsScreen />;
      if (subroute.value === 'layout') return <TodayLayout />;
      return subroute.value === 'share' ? <Share /> : subroute.value === 'opens' ? <Opens /> : <You />;
    case 'inbox':
      if (hasLifestyle() && subroute.value === 'habits') return <HabitsCheck />;
      if (hasLifestyle() && subroute.value === 'checkin') return <CheckInMonthly />;
      return <Inbox />;
    case 'search':
      return <Search />;
  }
}

export function App() {
  const tab = route.value;
  // whether the phone keeps the data: asked once at start, so Today's bell, Inbox and You agree from any first screen
  useEffect(() => {
    void requestPersistence();
    const t = setTimeout(() => void loadSheet(), 4000);
    return () => clearTimeout(t);
  }, []);
  const onboarding = tab === 'today' && (subroute.value === 'setup' || subroute.value === 'welcome');
  // The profile accent (design Phase 4, 1.10.0-alpha.31): the main goal's colour marks what is yours on the first-days cards.
  const main = setup.value && !setup.value.kept ? (setup.value.picks[0] ?? 'everyday') : 'everyday';
  useEffect(() => { document.documentElement.dataset.accent = main; }, [main]);
  // Navigation build 4 (1.10.0-alpha.44): how often Map is opened each week, counted on this phone only
  const was = useRef<Route | null>(null);
  useEffect(() => {
    if (tab === 'markers' && was.current !== 'markers') void recordMapOpen();
    was.current = tab;
  }, [tab]);
  return (
    <>
      {import.meta.env.MODE === 'staging' && (
        <div class="banner banner--staging" role="status">
          <span>STAGING · separate data, not your real records</span>
        </div>
      )}
      <div id="screen">
        <Screen tab={tab} />
        {!onboarding && (
          <nav class="tabs tabs5" aria-label="Main">
            <div class="tabs5__bar">
              {BAR.map((b) => {
                const on = barItemFor(tab, subroute.value) === b.id;
                const exact = on && (b.id === 'today' ? tab === 'today' : b.id === 'plan' ? tab === 'plan' : b.id === 'library' ? tab === 'library' : true);
                return (
                  <a key={b.id} href={b.href} aria-current={exact ? 'page' : undefined} data-parent={on && !exact ? tab : undefined} data-testid={`nav-${b.id}`}>
                    <BarIcon d={BAR_ICON[b.id]} />
                    {b.label}
                  </a>
                );
              })}
              <a class="tabs__wide" href="#/insights" aria-current={tab === 'insights' ? 'page' : undefined}>
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
                Insights
              </a>
              <a class="tabs__rail" href="#/search" aria-current={tab === 'search' ? 'page' : undefined} data-testid="rail-search">
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4" /></svg>
                Search
              </a>
            </div>
            <button type="button" class="tabs5__add" aria-haspopup="dialog" aria-expanded={addOpen.value} onClick={openAdd} data-testid="nav-add">
              <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
              Add
            </button>
          </nav>
        )}
      </div>
      <AddSheetHost />
      <Splash />
    </>
  );
}
