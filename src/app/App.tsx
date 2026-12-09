import { route, subroute, TABS, type Tab } from './router';
import { Train } from '../screens/Train';
import { Library } from '../screens/Library';
import { acceptUpdate, updateWaiting } from './sw-register';
import { TabIcon } from '../ui/icons';
import { Today } from '../screens/Today';
import { Markers } from '../screens/Markers';
import { CheckIn } from '../screens/CheckIn';
import { Data } from '../screens/Data';
import { Stack } from '../screens/Stack';

const LABELS: Record<Tab, string> = {
  today: 'Today',
  train: 'Train',
  stack: 'Stack',
  markers: 'Markers',
  library: 'Library'
};

function Screen({ tab }: { tab: Tab }) {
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
      </nav>
    </>
  );
}
