import { useMarkerRows } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { readingDay, readingParts } from '../markers/reading';
import { formatMorning } from '../import/morning-store';
import { hm, type NightSignal } from '../today/status';
import { rangeText } from '../today/baseline';
import { FocusHead } from './FocusCards';
import { ICON, type TodayData } from './TodayCards';

/**
 * My Focus' night-signal cards (1.10.0-alpha.37), loaded with the first of them: Your Numbers (the card that was
 * Readiness) and Night Signals, both read from the briefing so their ranges match it.
 */

/** A 7-value line, with your usual range shaded when there is one. */
function Mini({ vals, band }: { vals: number[]; band?: { lo: number; hi: number } }) {
  if (vals.length < 2) return null;
  const all = [...vals, ...(band ? [band.lo, band.hi] : [])];
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.15 || 1;
  const y = (v: number) => (24 - ((v - lo + pad) / (hi - lo + 2 * pad)) * 22).toFixed(1);
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * 100).toFixed(1)},${y(v)}`).join(' ');
  return (
    <svg class="num__line" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true">
      {band && <rect x="0" y={y(band.hi)} width="100" height={(Number(y(band.lo)) - Number(y(band.hi))).toFixed(1)} />}
      <polyline points={pts} fill="none" vector-effect="non-scaling-stroke" />
    </svg>
  );
}

/** "↓ under 56–64", or what the range still needs. */
export function nightDelta(s: NightSignal): string {
  const r = s.range ? rangeText(s.range) : '';
  if (s.state === 'under') return `↓ under ${r}`;
  if (s.state === 'over') return `↑ over ${r}`;
  if (s.state === 'inside') return `→ inside ${r}`;
  return s.state === 'building' ? `Range builds · ${Math.min(s.nBase, 14)} of 14 nights` : 'Needs 3 nights in 7';
}

/**
 * Your Numbers (design board 103, 1.10.0-alpha.37; the card that was Readiness): 7-day HRV, resting pulse and sleep
 * against your usual, and this week's load, each with its last 7 days; without a watch, the check-in and effort.
 */
export function FocusNumbers({ data }: { data: TodayData }) {
  const { b } = data;
  const load = data.load;
  const pct = load && load.lastWeek > 0 ? Math.round(((load.thisWeek - load.lastWeek) / load.lastWeek) * 100) : null;
  const loadTile: [string, string, string, number[], undefined] = ['Load · this week', load ? load.thisWeek.toLocaleString() : '–', pct === null ? 'Effort × minutes' : `${pct > 10 ? '↑' : pct < -10 ? '↓' : '→'} ${Math.abs(pct)}% on last week`, [], undefined];
  const usual = (id: 'energy' | 'soreness') => b.checkin.items.find((x) => x.id === id);
  const lines = data.lines ?? { energy: [], soreness: [], effort: [] };
  const tiles: [string, string, string, number[], { lo: number; hi: number } | undefined][] = b.watch
    ? [
        ['HRV · 7-day', b.hrv.v7 !== undefined ? `${Math.round(b.hrv.v7)} ms` : '–', nightDelta(b.hrv), b.hrv.trend.slice(-7).map((x) => x.v), b.hrv.range],
        ['Resting pulse', b.pulse.v7 !== undefined ? String(Math.round(b.pulse.v7)) : '–', nightDelta(b.pulse), b.pulse.trend.slice(-7).map((x) => x.v), b.pulse.range],
        ['Sleep · 7-day', b.sleep.v7 !== undefined ? hm(b.sleep.v7) : '–', b.sleep.usual !== undefined ? `Your usual ${hm(b.sleep.usual)}` : 'Shown, not counted', b.sleep.trend.map((x) => x.v), undefined],
        loadTile
      ]
    : [
        ['Energy · 7 days', usual('energy') ? `${usual('energy')!.v} today` : '–', usual('energy')?.usual != null ? `Your usual ${Math.round(usual('energy')!.usual!)}` : 'In the check-in', lines.energy, undefined],
        ['Soreness', usual('soreness') ? `${usual('soreness')!.v} today` : '–', usual('soreness')?.usual != null ? `Your usual ${Math.round(usual('soreness')!.usual!)}` : 'In the check-in', lines.soreness, undefined],
        ['Session effort', b.effort.last2[0] !== null ? String(b.effort.last2[0]) : '–', b.effort.usual !== null ? `Your usual ${Math.round(b.effort.usual)}` : 'Rate each workout', lines.effort, undefined],
        loadTile
      ];
  return (
    <a class="card fcard" href="#/today/readiness" data-testid="focus-readiness">
      <FocusHead icon={ICON.pulse} tone="tone-pulse" title="Your Numbers" more="Details" />
      <span class="nums">
        {tiles.map(([k, v, d, vals, band]) => (
          <span class="num" key={k}>
            <span class="eyebrow">{k}</span>
            <b>{v}</b>
            <span class="small">{d}</span>
            <Mini vals={vals} {...(band ? { band } : {})} />
          </span>
        ))}
      </span>
      <span class="small">{b.watch ? 'Shaded: your usual range. Trends, not single nights.' : 'Against your own usual. Add a watch for HRV and night heart rate.'}</span>
    </a>
  );
}

/**
 * Last night's HRV with a 7-night line, night heart rate and sleep; opens the Readiness tab. A signal not
 * recorded last night shows its last reading and that reading's day instead of a dash (1.10.0-alpha.27).
 */
export function FocusSignals({ data }: { data: TodayData }) {
  const { b, m } = data;
  const rows = useMarkerRows();
  const latest = latestByMetric(rows ?? []);
  const tonight = (s: NightSignal) => s.nights.find((x) => x.date === b.day)?.v;
  const pts = b.hrv.nights.slice(-7).map((x) => x.v);
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const span = hi - lo || 1;
  const xy = pts.map((v, i) => [8 + (i * 134) / Math.max(pts.length - 1, 1), 58 - ((v - lo) / span) * 48] as const);
  const hours = m.values.sleep_duration;
  const sleep = m.values.sleep_score;
  const nightHrv = tonight(b.hrv);
  const nightHr = tonight(b.pulse);
  const lastHrv = nightHrv === undefined ? latest.get('hrv_rmssd_night') : undefined;
  const lastHr = nightHr === undefined ? latest.get('hr_night') : undefined;
  const lastSleep = hours === undefined ? latest.get('sleep_duration') : undefined;
  const hrv = nightHrv ?? lastHrv?.value;
  const hr = nightHr ?? lastHr?.value;
  const slept = hours ?? lastSleep?.value;
  const lastLine = (row: { date: string }) => `Last reading · ${readingDay(row.date)}`;
  // The same 7-day range as the briefing and the Recovery Status card (1.10.0-alpha.37).
  const hrvTag = b.hrv.state === 'under' ? 'Under your usual · 7-day' : b.hrv.state === 'over' ? 'Above your usual · 7-day' : b.hrv.state === 'inside' ? 'Inside your usual · 7-day' : b.hrv.state === 'building' ? `Your range builds · ${Math.min(b.hrv.nBase, 14)} of 14 nights` : 'Needs 3 nights in 7';
  return (
    <a class="card fcard fcard--split" href="#/today/readiness" data-testid="focus-signals">
      <span class="fcard__top">
        <FocusHead icon={ICON.pulse} tone="tone-pulse" title="Night Signals" more={lastHrv ? readingDay(lastHrv.date) : 'Last night'} />
        <span class="fcard__row">
          <span class="fcard__col">
            <span class="fcard__big" data-testid="signals-hrv">
              {hrv !== undefined ? readingParts('hrv_rmssd_night', hrv).value : '–'}
              <small> ms HRV</small>
            </span>
            <span class={`tagpill${b.hrv.state === 'under' ? ' tagpill--watch' : ''}`} data-testid="signals-hrv-tag">
              {lastHrv ? lastLine(lastHrv) : hrvTag}
            </span>
          </span>
          {pts.length > 1 && (
            <svg class="spark" role="img" aria-label={`HRV over the last ${pts.length} nights: ${pts.map((v) => Math.round(v)).join(', ')} ms`} width="150" height="66" viewBox="0 0 150 66">
              <polyline points={xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
              {xy.map(([x, y], i) => <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r="4" />)}
            </svg>
          )}
        </span>
      </span>
      <span class="fcard__cells">
        <span class="fcard__cell">
          <span class="eyebrow"><i class="key key--hr" aria-hidden="true" />Night HR</span>
          <b data-testid="signals-hr">{hr !== undefined ? readingParts('hr_night', hr).value : '–'}<small> bpm</small></b>
          <span class="small">{lastHr ? lastLine(lastHr) : b.pulse.range ? `Usual ${rangeText(b.pulse.range)} · 7-day` : 'Your range builds'}</span>
        </span>
        <span class="fcard__cell">
          <span class="eyebrow"><i class="key key--sleep" aria-hidden="true" />Sleep</span>
          <b data-testid="signals-sleep">{slept !== undefined ? formatMorning('sleep_duration', slept) : '–'}</b>
          <span class="small">{lastSleep ? lastLine(lastSleep) : sleep !== undefined ? `Watch score ${Math.round(sleep)}` : hours !== undefined ? 'Not scored' : 'Not logged'}</span>
        </span>
      </span>
    </a>
  );
}

