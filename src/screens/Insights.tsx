import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { subroute } from '../app/router';
import type { MarkerLog } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { getSetting, stackChoice } from '../data/settings';
import { TRAVEL_KEY, type Travel, type TravelLog } from '../today/travel';
import { liveRows } from '../import/pipeline';
import { latestSnapshot } from '../legacy/snapshot';
import { referenceTables, type ReferenceTables } from '../content/reference';
import { bioAgeEntries, kdmStatus, phenoAgeStatus } from '../markers/bioage';
import { coverage } from '../markers/coverage';
import { formatDay } from '../markers/dates';
import { useDietNutrients, useMarkerRows, useProfile, useSessions } from '../markers/data';
import { history, latestByMetric } from '../markers/latest';
import { cascadeLinks, NODES, SYSTEM_CATEGORY, type Group } from '../markers/network';
import { metric } from '../metrics/registry';
import { activeStack, limitFlags } from '../stack/active';
import { addDays, mondayOf } from '../train/plan';
import { ageOn } from '../markers/profile';
import { STATUS_WORD, type DayStatus } from '../today/status';
import { changeItems, dataRows, defaultReviewMonday, recoverySummary, reviewWeek, trainingSessions, weekLabel, type RowState } from '../today/review';
import { saveReview, useReview } from '../today/review-store';
import { BioAgePanel } from './BioAgePanel';
import { InsightsByDomain } from './InsightCards';
import { Icon } from './TodayCards';
import { useTrainSettings } from './Train';
import { localDay } from '../ui/day';
import { useStackRows } from './Stack';
import { titleCase } from '../ui/title';

export function Insights() {
  const tab = subroute.value === 'network' ? 'network' : subroute.value === 'cards' ? 'cards' : '';
  return (
    <main class="screen screen--wide">
      <header class="screen-head">
        <h1>{tab === 'network' ? 'Network' : tab === 'cards' ? 'Insight cards' : 'Weekly review'}</h1>
      </header>
      <nav class="segmented segmented--links" aria-label="Insights sections">
        <a href="#/insights" aria-current={tab === '' ? 'page' : undefined}>Weekly review</a>
        <a href="#/insights/cards" aria-current={tab === 'cards' ? 'page' : undefined} data-testid="review-cards-tab">Cards</a>
        <a href="#/insights/network" aria-current={tab === 'network' ? 'page' : undefined}>Network</a>
      </nav>
      {tab === '' ? <Review /> : tab === 'cards' ? <InsightsByDomain /> : <Network />}
    </main>
  );
}

/** The old v4 workbook's 12 pillars and where each now lives in the app. */
const PILLARS: [string, string, string][] = [
  ['Training Protocol', 'Train › Week', '#/train/week'], ['RFD Training', 'Train › RFD', '#/train/rfd'], ['Match Day', 'Train › Match day', '#/train/match'], ['Recovery & Regen', 'Check-in + Recovery', '#/train/recovery'],
  ['Anti-AGE & Deglycation', 'Markers · cat. 28', '#/markers'], ['Longevity Biomarkers', 'Markers', '#/markers'], ['Nutrition & Timing', 'Today › dose windows', '#/today'], ['Superfoods & Supps', 'Stack', '#/stack/builder'],
  ['Neuroplasticity', 'Markers · cat. 8, 21', '#/markers'], ['Neuro Motor Unit', 'Train › RFD + cat. 22', '#/train/rfd'], ['Integrated Insights', 'Insights', '#/insights'], ['Item Explorer', 'Library', '#/library/ingredients']
];

const MARK: Record<RowState, [string, string]> = {
  ok: ['M5 12.5l4.5 4.5L19 7.5', 'Done'],
  todo: ['M12 7v6M12 16.5v.5', 'To do'],
  info: ['M12 11v6M12 7.5v.5', 'For information']
};

function Mark({ state }: { state: RowState }) {
  return (
    <span class={`mark mark--${state}`}>
      <Icon d={MARK[state][0]} size={16} />
      <span class="sr-only">{MARK[state][1]}: </span>
    </span>
  );
}

function Actions({ action, alt }: { action?: [string, string]; alt?: [string, string] }) {
  if (!action) return null;
  return (
    <span class="ritem__actions">
      <a class="btn btn--small" href={action[1]}>{action[0]} ›</a>
      {alt && <a class="small" href={alt[1]}>or {alt[0]}</a>}
    </span>
  );
}

function Step({ n, title, pill, children, testid }: { n: number; title: string; pill?: [string, string]; children: ComponentChildren; testid: string }) {
  return (
    <li class="card step" data-testid={testid} aria-labelledby={`${testid}-h`}>
      <div class="step__head">
        <span class="step__n" aria-hidden="true">{n}</span>
        <h2 id={`${testid}-h`}><span class="sr-only">Step {n}: </span>{title}</h2>
        {pill && <span class={`pill ${pill[1]}`}>{pill[0]}</span>}
      </div>
      {children}
    </li>
  );
}

const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hrs = (h: number) => `${Math.round(h * 10) / 10} h`;
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** The local calendar day of a stored ISO time (a late-evening review can be the next day in UTC). */
const localDate = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function Review() {
  const rows = useMarkerRows();
  const sessions = liveRows(useSessions());
  const profile = useProfile();
  const stackRows = useStackRows();
  const diet = useDietNutrients();
  const train = useTrainSettings();
  const p = pack.value;
  const today = localDay();
  const [mon, setMon] = useState(() => defaultReviewMonday(today));
  const review = useReview(mon);
  const [note, setNote] = useState<string | null>(null);
  const [travel, setTravel] = useState<Travel[] | null>(null);
  useEffect(() => { void getSetting<TravelLog>(TRAVEL_KEY, {}).then((t) => setTravel(Object.values(t))); }, []);
  if (!rows || !profile || !p || !train.ready || !travel) return null;

  const w = reviewWeek(mon, today);
  const data = dataRows(w, rows, sessions, stackRows, train.recovery, today);
  const open = data.filter((r) => r.state === 'todo').length;
  const rec = recoverySummary(w, rows, sessions, travel);
  const flags = limitFlags(p, activeStack(p, stackChoice.value, stackRows, today), diet).filter((f) => f.ratio > 1);
  const changes = changeItems(rec, flags, train, train.recovery, addDays(w.mon, 7));
  const toLook = changes.filter((c) => c.state === 'todo').length;
  const judged = rec.counts.primed + rec.counts.steady + rec.counts.recover;
  const entries = bioAgeEntries(rows, profile, today);
  const pheno = phenoAgeStatus(rows, profile, today);
  const kdm = kdmStatus(rows, profile, today);
  const missing = [...new Set([...(pheno.status === 'incomplete' ? pheno.missing : []), ...(kdm.status === 'incomplete' ? kdm.missing : [])])];
  const cov = coverage(p, latestByMetric(rows));
  const covered = cov.filter((c) => c.measured.length > 0).length;
  const editing = note !== null;

  const mark = async () => {
    await saveReview(w.mon, { at: new Date().toISOString(), ...(note?.trim() ? { note: note.trim() } : {}) });
    setNote(null);
  };

  return (
    <div class="review">
      <div class="weeknav" data-testid="review-week">
        <button type="button" class="iconbtn" aria-label="Previous week" onClick={() => { setNote(null); setMon(addDays(mon, -7)); }} data-testid="week-prev">‹</button>
        <div>
          <b>Week of {weekLabel(w)}</b>
          <span class="small">{w.current ? `This week · ${w.days} of 7 days so far` : mon === addDays(mondayOf(today), -7) ? 'Last week' : 'Earlier week'}{review.rec ? ' · reviewed' : ''}</span>
        </div>
        <button type="button" class="iconbtn" aria-label="Next week" disabled={w.current} onClick={() => { setNote(null); setMon(addDays(mon, 7)); }} data-testid="week-next">›</button>
      </div>
      <p class="small review__intro">A 10-minute routine, best on Sunday. Work down the four steps: each one says what it reads and where to add anything missing. Nothing here changes your data until you mark the week reviewed.</p>

      <ol class="steps">
        <Step n={1} title="Is This Week’s Data In?" testid="step-data" pill={open ? [`${open} TO DO`, 'pill--warn'] : ['ALL IN', 'pill--ok']}>
          <ul class="rlist">
            {data.map((r) => (
              <li key={r.id} class="ritem" data-testid={`data-${r.id}`}>
                <Mark state={r.state} />
                <div class="ritem__body">
                  <b>{r.label}</b>
                  <span class="small">{r.detail}</span>
                  <Actions action={r.action} alt={r.alt} />
                </div>
              </li>
            ))}
          </ul>
        </Step>

        <Step n={2} title="How Did Recovery Go?" testid="step-recovery" pill={[`${judged} OF ${w.days} MORNINGS`, judged ? 'pill--info' : 'pill--grey']}>
          <div class="weekstrip" role="list" aria-label="Status each morning">
            {rec.mornings.map((m, i) => (
              <div key={m.date} role="listitem" class={`wday wday--${m.status ?? (m.date > w.end ? 'future' : 'none')}`}>
                <span>{WD[i]}</span>
                <i aria-hidden="true" />
                <span class="sr-only">{m.status ? STATUS_WORD[m.status as DayStatus] : m.date > w.end ? 'still to come' : 'no status'}</span>
              </div>
            ))}
          </div>
          <p class="small legend-line">
            <span class="key key--primed" />{rec.counts.primed} primed · <span class="key key--steady" />{rec.counts.steady} steady · <span class="key key--recover" />{rec.counts.recover} recover
            {judged < w.days ? ` · ${w.days - judged} without a status: no check-in that morning` : ''}
          </p>
          <ul class="readout" data-testid="recovery-readout">
            <li><b>HRV, 7-day</b>{rec.hrv.judged ? ` under your usual range on ${rec.hrv.under} of ${rec.hrv.judged} mornings` : ' range builds after 14 nights of HRV'}</li>
            <li><b>Resting pulse</b>{rec.hr.judged ? ` over your usual range two nights running on ${rec.hr.over} of ${rec.hr.judged} mornings` : ' range builds after 14 nights'}</li>
            <li><b>Training</b> {hrs(rec.training.hours)} in {rec.training.sessions} session{rec.training.sessions === 1 ? '' : 's'} · week before {hrs(rec.training.lastWeekHours)}</li>
          </ul>
          <div class="step__chart">
            <TrendChart rows={rows} sessions={trainingSessions(sessions)} today={w.end} />
            <p class="small chart-key" aria-hidden="true"><span><i class="ln ln--hrv" />HRV</span><span><i class="ln ln--hr" />night heart rate</span><span><i class="bar" />training minutes</span><span>· 28 days to {formatDay(w.end)}</span></p>
          </div>
        </Step>

        <Step n={3} title="Anything to Change?" testid="step-changes" pill={toLook ? [`${toLook} TO LOOK AT`, 'pill--warn'] : ['NOTHING FLAGGED', 'pill--ok']}>
          <ul class="rlist">
            {changes.map((c) => (
              <li key={c.id} class="ritem" data-testid={`change-${c.id}`}>
                <Mark state={c.state} />
                <div class="ritem__body">
                  <span>{c.text}</span>
                  <Actions action={c.action} />
                </div>
              </li>
            ))}
          </ul>
        </Step>

        <Step n={4} title="Mark the Week Reviewed" testid="step-done" pill={review.rec ? ['REVIEWED', 'pill--ok'] : ['NOT YET', 'pill--grey']}>
          {review.rec && !editing ? (
            <div class="reviewed" data-testid="reviewed">
              <p><Mark state="ok" /> Reviewed {formatDay(localDate(review.rec.at))} at {clock(review.rec.at)}.</p>
              {review.rec.note && <blockquote>{review.rec.note}</blockquote>}
              <div class="btnrow">
                <button type="button" class="btn btn--small" onClick={() => setNote(review.rec?.note ?? '')} data-testid="edit-note">{review.rec.note ? 'Edit note' : 'Add a note'}</button>
                <button type="button" class="btn btn--small btn--ghost" onClick={() => void saveReview(w.mon, null)} data-testid="undo-review">Undo</button>
              </div>
            </div>
          ) : (
            <div class="markform">
              <label for="review-note">Note for this week <span class="small">(optional)</span></label>
              <textarea id="review-note" rows={3} placeholder="What went well, what you’ll change next week…" value={note ?? ''} onInput={(e) => setNote((e.currentTarget as HTMLTextAreaElement).value)} data-testid="review-note" />
              {open > 0 && !review.rec && <p class="small">Step 1 still has {open} open item{open > 1 ? 's' : ''}; you can still mark the week reviewed.</p>}
              <button type="button" class="btn btn--primary btn--block" onClick={() => void mark()} data-testid="mark-reviewed">{review.rec ? 'Save note' : 'Mark week reviewed'}</button>
              <p class="small">Kept on this phone with your other data, and in Export backup.</p>
            </div>
          )}
        </Step>
      </ol>

      <h2 class="review__sub">The Long Game</h2>
      {entries.length > 0 ? (
        <BioAgePanel entries={entries} calendar={ageOn(profile, today)} eyebrow="Biological age" link />
      ) : (
        <section class="card" data-testid="review-bioage">
          <div class="card__head"><h2>Biological Age</h2><a class="headlink" href="#/markers/bioage">Details ›</a></div>
          <p class="small">No method has a value yet. PhenoAge and KDM need one full blood draw; DEXA needs one full scan.</p>
          {missing.length > 0 && (
            <>
              <div class="chips">{missing.map((m) => <span class="chip chip--grey" key={m}>{m}</span>)}</div>
              <a class="btn btn--small" href="#/markers/lab">New lab panel ›</a>
            </>
          )}
        </section>
      )}
      <details class="card fold" data-testid="coverage">
        <summary>Marker coverage · {covered} of {cov.length} categories measured</summary>
        <p class="small">Best evidence grade measured in each marker category (R routine lab · S specialty · F home), your latest values, and the next marker to add.</p>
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
                  <td class="ink">{c.next.startsWith('Add ') ? <a href="#/markers/lab">{c.next}</a> : c.next.startsWith('Log ') ? <a href="#/markers/inputs">{c.next}</a> : c.next}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <details class="card fold" data-testid="pillars">
        <summary>Where the old v4 pillars live now</summary>
        <div class="pillars-map">
          {PILLARS.map(([n, home, href]) => <a class="pillar" key={n} href={href}><b>{n}</b><span>{home} ›</span></a>)}
        </div>
      </details>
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
      {days.map((d, i) => mins.get(d) ? <rect key={d} x={x(i) - 6} y={H - 10 - (mins.get(d)! / maxMin) * 50} width="12" height={(mins.get(d)! / maxMin) * 50} style={{ fill: 'var(--chart-bar)' }} /> : null)}
      <polyline points={line(hr)} fill="none" style={{ stroke: 'var(--chart-hr)' }} stroke-width="2" />
      <polyline points={line(hrv)} fill="none" style={{ stroke: 'var(--chart-hrv)' }} stroke-width="3" />
    </svg>
  );
}

const GROUP: Record<Group, [string, string, string]> = { M: ['Lab or home marker', 'var(--accent)', 'pill--ok'], S: ['Specialty test only', 'var(--amber-bar)', 'pill--warn'], X: ['No human marker yet', 'var(--switch-off)', 'pill--grey'] };

function Network() {
  const rows = useMarkerRows() ?? [];
  const [ref, setRef] = useState<ReferenceTables | undefined>(undefined);
  const [sel, setSel] = useState('nfkb');
  // Your imported BioAge dashboard when there is one, else the app's built-in reference (1.10.0-alpha.18).
  useEffect(() => { void latestSnapshot(personalDb(), 'bioage').then((snap) => referenceTables(snap, 'bioage')).then(setRef); }, []);
  const p = pack.value;
  if (ref === undefined || !p) return null;
  const links = cascadeLinks(ref.consts.AGING_DATA);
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
        <p class="small note phone-only" data-testid="network-phone-note">Best on a wider screen. Tap a system below to see its details.</p>
        <svg class="network" viewBox={`0 ${C - R - 50} ${W} ${2 * R + 100}`} role="img" aria-label={`Network of 20 cell systems with ${links.edges.length} cascade links`} data-testid="network">
          {links.edges.map(([a, b], k) => { const s = pos.get(a)!, t = pos.get(b)!; const hot = b === most || a === most; return <line key={k} x1={s.x} y1={s.y} x2={t.x} y2={t.y} style={{ stroke: hot ? 'var(--chart-hr)' : 'var(--chart-edge)' }} stroke-width={hot ? 1.6 : 1} stroke-opacity={0.8} />; })}
          {NODES.map((n) => {
            const q = pos.get(n.id)!;
            const r = 10 + 2 * (links.inbound.get(n.id) ?? 0);
            const right = q.x >= C;
            return (
              <g key={n.id} class="network__node" onClick={() => setSel(n.id)}>
                <circle cx={q.x} cy={q.y} r={r} style={{ fill: GROUP[n.group][1], stroke: n.id === sel ? 'var(--ink)' : 'var(--node-ring)' }} stroke-width={n.id === sel ? 3 : 2} />
                <text x={q.x + (right ? r + 6 : -r - 6)} y={q.y + 4} text-anchor={right ? 'start' : 'end'} font-size="13" font-weight="600" style={{ fill: 'var(--ink)' }}>{n.name.split(' ')[0]}</text>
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
          <div class="card__head"><h2>{titleCase(node.name)}</h2><span class={`pill ${GROUP[node.group][2]}`}>{GROUP[node.group][0]}</span></div>
          <p><b>Marker category</b> · {cat ? `${cat.id} ${cat.name}` : '—'}</p>
          <p><b>Markers</b> · {cat ? cat.markers.slice(0, 4).map((m) => `${m.name}${m.tier ? ` (${m.tier})` : ''}`).join('; ') : '—'}</p>
          <p><b>Yours</b> · {yours ? `${metric(yours.metric).label} ${Number(yours.value.toFixed(metric(yours.metric).decimals))} ${metric(yours.metric).unit} (${formatDay(yours.date)})` : node.test ? `not measured · ${node.test}` : 'not measured'}</p>
          <p><b>Graded ingredients</b> · {graded.length ? graded.join(' · ') : 'none graded in the data pack'}</p>
          <p class="small">Cascade links: {links.inbound.get(sel) ?? 0} in · {links.outbound.get(sel) ?? 0} out. The dashboard’s scores are not shown.</p>
        </section>
      </aside>
    </div>
  );
}
