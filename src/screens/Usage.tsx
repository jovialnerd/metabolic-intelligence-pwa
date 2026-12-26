import { useEffect, useState } from 'preact/hooks';
import { getSetting } from '../data/settings';
import { formatDay } from '../markers/dates';
import { appUsageOf, pct, usageOf, type AppLog } from '../today/usage';
import { readAppLog } from '../app/usage-log';
import { localDay } from '../ui/day';
import { useHistory } from './history-data';

const SAY = { yes: 'Yes', no: 'No', 'not yet': 'Not yet' } as const;

/** Data › Your use of the briefing: counted on this phone, shown only here. */
export function UsageCard() {
  const h = useHistory();
  const [shares, setShares] = useState<number | null>(null);
  useEffect(() => { void getSetting<number>('share.count', 0).then(setShares); }, []);
  if (!h || shares === null) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const u = usageOf(h.rows, h.log, localDay());
  const rows: [string, string][] = [
    ['First check-in', u.first ? formatDay(u.first) : 'None yet'],
    ['Checked in on day 7', SAY[u.day7]],
    ['Checked in on day 30', SAY[u.day30]],
    ['Mornings checked in', String(u.checkInDays)],
    ['Actions done', `${u.done} of ${u.shown} · ${pct(u.done, u.shown)}`],
    ['“Not today”', `${u.not} · ${pct(u.not, u.shown)}`],
    ['Guardrails passed over', `${u.passed} of ${u.guards} · ${pct(u.passed, u.guards)}`],
    ['Summaries shared', String(shares)]
  ];
  return (
    <section class="card" data-testid="usage" aria-labelledby="usage-h">
      <h2 id="usage-h">Your Use of the Briefing</h2>
      <p class="small">Counted on this phone from your own data and shown only here. The app sends nothing anywhere.</p>
      <div class="rows">
        {rows.map(([l, v]) => (
          <div key={l} class="row"><span class="label">{l}</span><span class="value" data-testid={`usage-${l.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}>{v}</span></div>
        ))}
      </div>
    </section>
  );
}

const SAY_OPEN = { yes: 'Yes', no: 'No', 'not yet': 'Not yet' } as const;

/**
 * Data › Your use of the app (navigation build 4, 1.10.0-alpha.44): what the design page measures against the build
 * before it. Counted on this phone and shown only here.
 */
export function AppUsageCard() {
  const h = useHistory();
  const [log, setLog] = useState<AppLog | null>(null);
  useEffect(() => { void readAppLog().then(setLog); }, []);
  if (!h || !log) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const today = localDay();
  const a = appUsageOf(log, usageOf(h.rows, h.log, today).first, today);
  const rows: [string, string][] = [
    ['First opened', a.firstOpen ? formatDay(a.firstOpen) : 'Not counted yet'],
    ['Time to first check-in', a.toCheckIn],
    ['Opened on day 7', SAY_OPEN[a.open7]],
    ['Opened on day 30', SAY_OPEN[a.open30]],
    ['Map opened this week', `${a.mapThisWeek} · last week ${a.mapLastWeek}`],
    ['Taps to log a lab panel', a.labTaps === null ? 'No panel yet' : `${a.labTaps} last time${a.panels > 1 ? ` · middle of ${a.panels}: ${a.labTapsMedian}` : ''}`]
  ];
  return (
    <section class="card" data-testid="usage-app" aria-labelledby="usage-app-h">
      <h2 id="usage-app-h">Your Use of the App</h2>
      <p class="small">Counted on this phone since 1.10.0-alpha.44, to see whether the new layout helps. The app sends nothing anywhere.</p>
      <div class="rows">
        {rows.map(([l, v]) => (
          <div key={l} class="row"><span class="label">{l}</span><span class="value" data-testid={`usage-${l.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}>{v}</span></div>
        ))}
      </div>
    </section>
  );
}
