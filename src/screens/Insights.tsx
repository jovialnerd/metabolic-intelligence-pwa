import { useEffect, useState } from 'preact/hooks';
import { subroute } from '../app/router';
import type { MarkerLog } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { stackChoice } from '../data/settings';
import { liveRows } from '../import/pipeline';
import { latestSnapshot, type LegacySnapshot } from '../legacy/snapshot';
import { kdmStatus, phenoAgeStatus, type MethodResult } from '../markers/bioage';
import { coverage } from '../markers/coverage';
import { formatDay } from '../markers/dates';
import { useDietNutrients, useMarkerRows, useProfile, useSessions } from '../markers/data';
import { history, latestByMetric } from '../markers/latest';
import { cascadeLinks, NODES, SYSTEM_CATEGORY, type Group } from '../markers/network';
import { metric } from '../metrics/registry';
import { activeStack, limitFlags } from '../stack/active';
import { addDays, mondayOf } from '../train/plan';
import { localDay } from './CheckIn';
import { useStackRows } from './Stack';

export function Insights() {
  const tab = subroute.value === 'network' ? 'network' : '';
  return (
    <main class="screen screen--wide">
      <header class="screen-head">
        <h1>{tab === 'network' ? 'Network' : 'Weekly review'}</h1>
      </header>
      <nav class="segmented segmented--links" aria-label="Insights sections">
        <a href="#/insights" aria-current={tab === '' ? 'page' : undefined}>Weekly review</a>
        <a href="#/insights/network" aria-current={tab === 'network' ? 'page' : undefined}>Network</a>
      </nav>
      {tab === '' ? <Review /> : <Network />}
    </main>
  );
}

/** The old v4 workbook's 12 pillars and where each now lives in the app. */
const PILLARS: [string, string][] = [
  ['Training Protocol', 'Train › Week'], ['RFD Training', 'Train › RFD'], ['Match Day', 'Train › Match day'], ['Recovery & Regen', 'Check-in + Recovery'],
  ['Anti-AGE & Deglycation', 'Markers · cat. 28'], ['Longevity Biomarkers', 'Markers'], ['Nutrition & Timing', 'Today › dose windows'], ['Superfoods & Supps', 'Stack'],
  ['Neuroplasticity', 'Markers · cat. 8, 21'], ['Neuro Motor Unit', 'Train › RFD + cat. 22'], ['Integrated Insights', 'Insights'], ['Item Explorer', 'Library']
];

function statusLine(name: string, r: MethodResult): string {
  return r.status === 'measured' ? `${name} ${r.age.toFixed(1)} y (${formatDay(r.drawDate)})` : r.status === 'incomplete' ? `${name}: ${r.have} of ${r.need} measured` : `${name}: ${r.why}`;
}

function Review() {
  const rows = useMarkerRows();
  const sessions = liveRows(useSessions());
  const profile = useProfile();
  const stackRows = useStackRows();
  const diet = useDietNutrients();
  const p = pack.value;
  if (!rows || !profile || !p) return null;
  const today = localDay();
  const latest = latestByMetric(rows);
  const mon = mondayOf(today);
  const week = sessions.filter((s) => s.start.slice(0, 10) >= mon);
  const hours = week.reduce((a, s) => a + (s.durationMin ?? 0), 0) / 60;
  const items = activeStack(p, stackChoice.value, stackRows, today);
  const flags = limitFlags(p, items, diet).filter((f) => f.ratio > 1);
  const hrv = latest.get('hrv_rmssd_night');
  const vo2 = latest.get('vo2max_fitness_test');
  const pheno = phenoAgeStatus(rows, profile, today);
  const kdm = kdmStatus(rows, profile, today);
  const missing = [...new Set([...(pheno.status === 'incomplete' ? pheno.missing : []), ...(kdm.status === 'incomplete' ? kdm.missing : [])])];
  const cov = coverage(p, latest);
  return (
    <div class="wide">
      <aside class="wide__side" data-testid="pillars">
        <b class="eyebrow">Your 12 v4 pillars, now</b>
        {PILLARS.map(([n, home]) => <div class="pillar" key={n}><b>{n}</b><span>{home}</span></div>)}
      </aside>
      <div class="wide__main">
        <p class="small">Week of {formatDay(mon)} · a 10-minute Sunday review</p>
        <div class="kpigrid" data-testid="review-kpis">
          <div class="card"><span class="eyebrow">HRV</span><b>{hrv ? `${Math.round(hrv.value)} ms` : '—'}</b><span class="small">{hrv ? `Polar · ${formatDay(hrv.date)}` : 'no night yet'}</span></div>
          <div class="card"><span class="eyebrow">VO₂max</span><b>{vo2 ? Math.round(vo2.value) : '—'}</b><span class="small">mL/kg/min{vo2?.estimate ? ' · Polar estimate' : ''}</span></div>
          <div class="card"><span class="eyebrow">Training</span><b>{Math.round(hours * 10) / 10} h</b><span class="small">{week.length} sessions this week</span></div>
          <div class="card"><span class="eyebrow">Stack</span><b>{items.length}</b><span class={`small${flags.length ? ' value--flag' : ''}`}>{flags.length ? `${flags.length} limit flag${flags.length > 1 ? 's' : ''}: ${flags.map((f) => f.limit.label.toLowerCase()).join(', ')}` : 'no limit flags'}</span></div>
        </div>
        <div class="wide__row">
          <section class="card wide__chart">
            <div class="card__head"><h2>HRV, overnight HR and training</h2><span class="small">last 28 days</span></div>
            <TrendChart rows={rows} sessions={sessions} today={today} />
          </section>
          <section class="card" data-testid="review-bioage">
            <h2>Biological-age estimates</h2>
            <p class="small">{[statusLine('PhenoAge', pheno), statusLine('KDM', kdm)].map((x) => (x.endsWith('.') ? x : `${x}.`)).join(' ')}</p>
            {missing.length > 0 && <div class="chips">{missing.map((m) => <span class="chip chip--grey" key={m}>{m}</span>)}</div>}
            <p class="small">DNA-methylation clocks (DunedinPACE, GrimAge2) are specialty tests and not validated for individual decisions (v08, category 19).</p>
          </section>
        </div>
        <section class="card" data-testid="coverage">
          <div class="card__head"><h2>Marker coverage</h2><span class="small">R routine lab · S specialty · F home</span></div>
          <div class="tablewrap" tabIndex={0} role="region" aria-label="Marker coverage by category">
            <table class="table">
              <thead><tr><th>Category</th><th>Best grade</th><th>Measured</th><th>Missing</th><th>Next step</th></tr></thead>
              <tbody>
                {cov.map((c) => (
                  <tr key={c.id}>
                    <td><b>{c.id} {c.name}</b></td>
                    <td>{c.best && <span class={`grade grade--${c.best}`}>{c.best}</span>}</td>
                    <td>{c.measured.length ? c.measured.map((m) => `${m.label} ${m.value}`).join(' · ') : '—'}</td>
                    <td class="small">{c.missing.slice(0, 3).map((m) => `${m.name}${m.tier ? ` (${m.tier})` : ''}`).join('; ')}{c.missing.length > 3 ? ` +${c.missing.length - 3}` : ''}</td>
                    <td class="ink">{c.next}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

/** HRV and overnight HR (lines) and training minutes per day (bars) for the last 28 days; shown after 7 nights. */
function TrendChart({ rows, sessions, today }: { rows: MarkerLog[]; sessions: { start: string; durationMin?: number }[]; today: string }) {
  const from = addDays(today, -27);
  const days = Array.from({ length: 28 }, (_, i) => addDays(from, i));
  const byDay = (id: string) => { const m = new Map<string, number>(); for (const r of history(rows, id)) if (r.date.slice(0, 10) >= from) m.set(r.date.slice(0, 10), m.get(r.date.slice(0, 10)) ?? r.value); return m; };
  const hrv = byDay('hrv_rmssd_night');
  const hr = byDay('hr_night');
  if (hrv.size < 7) return <div class="chart-empty"><b>Appears after 7 nights of HRV</b><span class="small">{hrv.size} so far in the last 28 days. Overlays training so you can spot overreaching.</span></div>;
  const mins = new Map<string, number>();
  for (const s of sessions) { const d = s.start.slice(0, 10); if (d >= from) mins.set(d, (mins.get(d) ?? 0) + (s.durationMin ?? 0)); }
  const W = 600, H = 200, x = (i: number) => (i / 27) * (W - 20) + 10;
  const line = (m: Map<string, number>) => {
    const vals = [...m.values()];
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    return days.map((d, i) => (m.has(d) ? `${x(i)},${H - 30 - ((m.get(d)! - lo) / span) * (H - 60)}` : null)).filter(Boolean).join(' ');
  };
  const maxMin = Math.max(60, ...mins.values());
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`HRV over 28 days: ${[...hrv.values()].map((v) => Math.round(v)).join(', ')} ms`}>
      {days.map((d, i) => mins.get(d) ? <rect key={d} x={x(i) - 6} y={H - 10 - (mins.get(d)! / maxMin) * 50} width="12" height={(mins.get(d)! / maxMin) * 50} fill="#E8DFD0" /> : null)}
      <polyline points={line(hr)} fill="none" stroke="#A8321E" stroke-width="2" />
      <polyline points={line(hrv)} fill="none" stroke="#1B5FA6" stroke-width="3" />
      <text x="10" y="16" font-size="12" fill="#1B5FA6">HRV (ms)</text>
      <text x="90" y="16" font-size="12" fill="#A8321E">overnight HR</text>
      <text x="200" y="16" font-size="12" fill="#4A5868">training min (bars)</text>
    </svg>
  );
}

const GROUP: Record<Group, [string, string, string]> = { M: ['Lab or home marker', '#1B5FA6', 'pill--ok'], S: ['Specialty test only', '#B86E12', 'pill--warn'], X: ['No human marker yet', '#7D8790', 'pill--grey'] };

function Network() {
  const rows = useMarkerRows() ?? [];
  const [snap, setSnap] = useState<LegacySnapshot | null | undefined>(undefined);
  const [sel, setSel] = useState('nfkb');
  useEffect(() => { void latestSnapshot(personalDb(), 'bioage').then(setSnap); }, []);
  const p = pack.value;
  if (snap === undefined || !p) return null;
  const links = cascadeLinks(snap?.consts.AGING_DATA);
  const latest = latestByMetric(rows);
  const W = 900, C = W / 2, R = 290;
  const pos = new Map(NODES.map((n, i) => { const a = (i / NODES.length) * 2 * Math.PI - Math.PI / 2; return [n.id, { x: C + R * Math.cos(a), y: C + R * Math.sin(a) }]; }));
  const most = [...links.inbound].sort((a, b) => b[1] - a[1])[0]?.[0];
  const node = NODES.find((n) => n.id === sel)!;
  const cat = p.categories.find((c) => c.id === SYSTEM_CATEGORY[sel]);
  const graded = p.rows.filter((r) => r.categoryId === SYSTEM_CATEGORY[sel]).map((r) => `${p.ingredients.find((i) => i.id === r.ingredientId)?.name.replace(/\s*\(.*\)$/, '') ?? r.ingredientId} ${r.grade}`);
  const yours = node.markers?.map((id) => latest.get(id)).find((r) => r && !r.estimate);
  return (
    <div class="wide">
      <div class="wide__main">
        {snap === null && <p class="small note">Every system has the same size until this browser has your BioAge dashboard. <a href="#/markers/import/dashboard" data-testid="network-import">Import old dashboard</a> and choose its saved .html page to draw its cascade links.</p>}
        <svg class="network" viewBox={`0 ${C - R - 50} ${W} ${2 * R + 100}`} role="img" aria-label={`Network of 20 cell systems with ${links.edges.length} cascade links`} data-testid="network">
          {links.edges.map(([a, b], k) => { const s = pos.get(a)!, t = pos.get(b)!; const hot = b === most || a === most; return <line key={k} x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke={hot ? '#A8321E' : '#CFC2AB'} stroke-width={hot ? 1.6 : 1} stroke-opacity={0.8} />; })}
          {NODES.map((n) => {
            const q = pos.get(n.id)!;
            const r = 10 + 2 * (links.inbound.get(n.id) ?? 0);
            const right = q.x >= C;
            return (
              <g key={n.id} class="network__node" onClick={() => setSel(n.id)}>
                <circle cx={q.x} cy={q.y} r={r} fill={GROUP[n.group][1]} stroke={n.id === sel ? '#102437' : '#FFFDF9'} stroke-width={n.id === sel ? 3 : 2} />
                <text x={q.x + (right ? r + 6 : -r - 6)} y={q.y + 4} text-anchor={right ? 'start' : 'end'} font-size="13" font-weight="600" fill="#102437">{n.name.split(' ')[0]}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <aside class="wide__side wide__side--right">
        <section class="card small">
          {(['M', 'S', 'X'] as Group[]).map((g) => <div class="legend" key={g}><span class="legend__dot" style={{ background: GROUP[g][1] }} />{GROUP[g][0]} ({NODES.filter((n) => n.group === g).length})</div>)}
          <p>Size = inbound cascade links from your dashboard ({links.edges.length} drawn{links.unmapped ? `; ${links.unmapped} name systems outside these 20 and are not drawn` : ''}). Orange lines touch the most-fed node.</p>
        </section>
        <div class="chips" role="group" aria-label="Pick a system">
          {NODES.map((n) => <button key={n.id} type="button" class="chip" aria-pressed={n.id === sel} onClick={() => setSel(n.id)} data-testid={`node-${n.id}`}>{n.name.split(' ')[0]}</button>)}
        </div>
        <section class="card" data-testid="node-detail">
          <div class="card__head"><h2>{node.name}</h2><span class={`pill ${GROUP[node.group][2]}`}>{GROUP[node.group][0]}</span></div>
          <p><b>v08 category</b> · {cat ? `${cat.id} ${cat.name}` : '—'}</p>
          <p><b>Markers</b> · {cat ? cat.markers.slice(0, 4).map((m) => `${m.name}${m.tier ? ` (${m.tier})` : ''}`).join('; ') : '—'}</p>
          <p><b>Yours</b> · {yours ? `${metric(yours.metric).label} ${Number(yours.value.toFixed(metric(yours.metric).decimals))} ${metric(yours.metric).unit} (${formatDay(yours.date)})` : node.test ? `not measured · ${node.test}` : 'not measured'}</p>
          <p><b>Graded ingredients</b> · {graded.length ? graded.join(' · ') : 'none graded in v08'}</p>
          <p class="small">Cascade links: {links.inbound.get(sel) ?? 0} in · {links.outbound.get(sel) ?? 0} out. The dashboard’s scores are not shown.</p>
        </section>
      </aside>
    </div>
  );
}
