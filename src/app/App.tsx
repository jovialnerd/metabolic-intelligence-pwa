import { route, TABS, type Tab } from './router';
import { acceptUpdate, updateWaiting } from './sw-register';
import { TabIcon } from '../ui/icons';
import { Today } from '../screens/Today';
import { Placeholder } from '../screens/Placeholder';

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
      return <Today />;
    case 'train':
      return <Placeholder title="Train" subtitle="Week, power tests, match day, recovery" sections={['Week', 'RFD', 'Match day', 'Recovery']} next="Training load from Polar, match-day plan and recovery protocols." />;
    case 'stack':
      return <Placeholder title="Stack" subtitle="Data pack v08 · evidence-qualified items" sections={['Builder', 'Timing', 'Audit']} next="Core and full stacks with the NSF gate, live totals against upper limits, dated dose changes." />;
    case 'markers':
      return <Placeholder title="Markers" subtitle="Labs, body scans, DEXA" sections={['Markers', 'Systems', 'Bio-age']} next="Inputs hub, CSV import and lab panel entry; bio-age methods unlock only on measured values." />;
    case 'library':
      return <Placeholder title="Library" subtitle="Ingredients, evidence, biology" sections={['Ingredients', 'Evidence map', 'Biology']} next="Ingredient detail with the 2024–2026 evidence ledger, graded rows and limits." />;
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
