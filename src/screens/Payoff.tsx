import { useEffect, useState } from 'preact/hooks';
import { getSetting } from '../data/settings';
import { briefingOn } from '../today/history';
import { PAYOFF_KEY, payoffOf, type Payoff } from '../today/payoff';
import { ageOn, profile } from '../markers/profile';
import { sleepByMorning, useHistory } from './history-data';
import type { TodayData } from './TodayCards';
import './phase6d.css';

/** The payoff card (Phase 6, build D, 1.10.0-alpha.39; board 109). Off with You › Proof cards. */

export function PayoffCard({ data }: { data: TodayData }) {
  const h = useHistory();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { void getSetting<boolean>(PAYOFF_KEY, true).then(setOn); }, []);
  if (!h || on !== true || !data.b.status) return null;
  const age = ageOn(profile.value, data.b.day);
  const under18 = age !== null && age >= 0 && age < 18;
  const p = payoffOf(h.log, data.b, (d) => briefingOn(h.parts, d, { checkIns: h.checkIns, under18 }), sleepByMorning(h.rows));
  return p ? <PayoffView p={p} /> : null;
}

function Spark({ p }: { p: Payoff }) {
  const s = p.series!;
  const W = 320, H = 96, P = 8;
  const vals = [...s.map((x) => x.v), ...(p.range ? [p.range.lo, p.range.hi] : [])];
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.12 || 1;
  const x = (i: number) => P + (i / Math.max(1, s.length - 1)) * (W - 2 * P);
  const y = (v: number) => H - P - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - 2 * P);
  const at = s.findIndex((t) => t.date === p.from);
  const first = s[0]!, last = s[s.length - 1]!;
  return (
    <svg class="pay__chart" role="img" viewBox={`0 0 ${W} ${H}`} aria-label={`7-day HRV over ${s.length} mornings, from ${Math.round(first.v)} to ${Math.round(last.v)} ms${p.range ? `; your usual range is ${Math.round(p.range.lo)}–${Math.round(p.range.hi)} ms` : ''}.`} data-testid="payoff-chart">
      {p.range && <rect class="pay__band" x={P} width={W - 2 * P} y={y(p.range.hi)} height={Math.max(1, y(p.range.lo) - y(p.range.hi))} />}
      {at >= 0 && <line class="pay__mark" x1={x(at)} x2={x(at)} y1={P} y2={H - P} />}
      <polyline class="pay__line" fill="none" points={s.map((t, i) => `${x(i).toFixed(1)},${y(t.v).toFixed(1)}`).join(' ')} />
    </svg>
  );
}

function PayoffView({ p }: { p: Payoff }) {
  const fromDay = new Date(`${p.from}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
  return (
    <section class="card fcard pay" data-testid="payoff" aria-labelledby="pay-h">
      <span class="eyebrow">The payoff · after {fromDay}’s briefing</span>
      <h2 class="pay__h" id="pay-h" data-testid="payoff-headline">{p.headline}</h2>
      <span class="small">What you did after {fromDay}’s briefing</span>
      <ul class="pay__did" data-testid="payoff-did">
        {p.did.map((d) => (
          <li key={d.title}><span aria-hidden="true">✓</span><span>{d.title}</span><em>{d.days.join(', ')}</em></li>
        ))}
      </ul>
      {p.sleep && <p class="small" data-testid="payoff-sleep">{p.sleep}</p>}
      {p.series && <Spark p={p} />}
      <span class="chips">
        <span class="pill pill--grey">Came before, not proof</span>
        <span class="pill pill--grey" data-testid="payoff-before">{p.blocks === 1 ? 'Your first recovery block' : `${p.back} of ${p.blocks} recovery blocks`}</span>
      </span>
      {!p.moved && <span class="small" data-testid="payoff-nothing">It compares only changes beyond your usual range, so a small move doesn’t count yet.</span>}
      <span class="small">Proof cards can be turned off in You.</span>
    </section>
  );
}
