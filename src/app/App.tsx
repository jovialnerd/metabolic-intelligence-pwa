import { route, subroute, TABS, type Route } from './router';
import { Insights } from '../screens/Insights';
import { Train } from '../screens/Train';
import { Library } from '../screens/Library';
import { acceptUpdate, updateWaiting } from './sw-register';
import { TabIcon } from '../ui/icons';
import { Today } from '../screens/Today';
import { Markers } from '../screens/Markers';
import { CheckIn } from '../screens/CheckIn';
import { Data } from '../screens/Data';
import { Stack } from '../screens/Stack';

const LABELS: Record<Route, string> = {
  insights: 'Insights',
  today: 'Today',
  train: 'Train',
  stack: 'Stack',
  markers: 'Markers',
  library: 'Library'
};

function Screen({ tab }: { tab: Route }) {
  switch (tab) {
    case 'today':
      return subroute.value === 'checkin' ? <CheckIn /> : subroute.value === 'data' ? <Data /> : <Today />;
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
  }
}

export function App() {
  const tab = route.value;
  return (
    <>
      {import.meta.env.MODE === 'staging' && (
        <div class="banner banner--staging" role="status">
          <span>STAGING · separate data, not your real records</span>
        </div>
      )}
      {updateWaiting.value && (
        <div class="banner banner--update" role="status">
          <span>A new version is ready.</span>
          <button onClick={acceptUpdate}>Update</button>
        </div>
      )}
      <Screen tab={tab} />
      <nav class="tabs" aria-label="Main">
        {TABS.map((t) => (
          <a key={t} href={`#/${t}`} aria-current={t === tab ? 'page' : undefined}>
            <TabIcon tab={t} />
            {LABELS[t]}
          </a>
        ))}
        <a class="tabs__wide" href="#/insights" aria-current={tab === 'insights' ? 'page' : undefined}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
          {LABELS.insights}
        </a>
      </nav>
    </>
  );
}
