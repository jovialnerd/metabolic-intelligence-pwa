import { useEffect, useState } from 'preact/hooks';
import { subroute } from '../app/router';
import { personalDb } from '../data/personal';
import { Import } from './Import';

interface SourceCount {
  source: string;
  values: number;
  latest: string;
}

async function countsBySource(): Promise<{ sources: SourceCount[]; sessions: number }> {
  const db = personalDb();
  const map = new Map<string, SourceCount>();
  await db.markerLogs.each((r) => {
    const s = map.get(r.source) ?? { source: r.source, values: 0, latest: '' };
    s.values++;
    if (r.date > s.latest) s.latest = r.date;
    map.set(r.source, s);
  });
  return { sources: [...map.values()].sort((a, b) => a.source.localeCompare(b.source)), sessions: await db.sessions.count() };
}

const NAMES: Record<string, string> = { withings: 'Withings', polar: 'Polar', self: 'How you feel (check-ins)', manual: 'Typed by hand' };

export function Markers() {
  if (subroute.value === 'import') return <Import />;
  return <MarkersHome />;
}

function MarkersHome() {
  const [counts, setCounts] = useState<Awaited<ReturnType<typeof countsBySource>> | null>(null);
  useEffect(() => {
    void countsBySource().then(setCounts);
  }, []);

  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Markers</h1>
        <p>Labs, body scans, DEXA</p>
      </header>
      <div class="segmented" role="presentation">
        <span aria-current="true">Inputs</span>
        <span aria-current="false">Systems</span>
        <span aria-current="false">Bio-age</span>
      </div>

      <section class="card">
        <h2>Inputs</h2>
        <div class="rows" data-testid="input-counts">
          {counts && counts.sources.length === 0 && counts.sessions === 0 && (
            <div class="row">
              <span class="label">Nothing imported yet</span>
            </div>
          )}
          {counts?.sources.map((s) => (
            <div class="row" key={s.source}>
              <span class="label">{NAMES[s.source] ?? s.source}</span>
              <span class="value">
                {s.values.toLocaleString()} values · to {s.latest.slice(0, 10)}
              </span>
            </div>
          ))}
          {!!counts?.sessions && (
            <div class="row">
              <span class="label">Workouts</span>
              <span class="value">{counts.sessions.toLocaleString()}</span>
            </div>
          )}
        </div>
        <a class="btn btn--primary btn--block" href="#/markers/import">
          Import a file
        </a>
      </section>

      <section class="card">
        <h2>Not built yet</h2>
        <p>Marker charts by system, lab panel entry and bio-age methods, which unlock only on measured lab values.</p>
      </section>
    </main>
  );
}
