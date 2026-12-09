import { useEffect, useState } from 'preact/hooks';
import { subparam, subroute } from '../app/router';
import type { MarkerLog } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { stackChoice, touch } from '../data/settings';
import { commitImport, planImport } from '../import/pipeline';
import { latestSnapshot, type LegacySnapshot } from '../legacy/snapshot';
import { DASHBOARD_SOURCE, snapshotObservations } from '../legacy/values';
import { formatDay, isUndated } from '../markers/dates';
import { markerFlags } from '../markers/flags';
import { latestByMetric } from '../markers/latest';
import { useMarkerRows } from '../markers/data';
import { KDM_LABS } from '../markers/bioage';
import { PHENOAGE_MARKERS } from '../engine/phenoage';
import { METRICS, metric } from '../metrics/registry';
import { activeStack } from '../stack/active';
import { BioAge } from './BioAge';
import { localDay } from './CheckIn';
import { Import } from './Import';
import { Inputs, LabEntry } from './Inputs';
import { Profile } from './Profile';
import { useStackRows } from './Stack';
import { Systems } from './Systems';

export function Markers() {
  switch (subroute.value) {
    case 'import': return <Import />;
    case 'inputs': return <Inputs />;
    case 'lab': return <LabEntry />;
    case 'profile': return <Profile part={subparam.value} />;
    case 'systems': return <Systems />;
    case 'bioage': return <BioAge />;
    default: return <MarkersHome />;
  }
}

export function MarkersNav({ current }: { current: '' | 'systems' | 'bioage' }) {
  const tabs = [['', 'Markers'], ['systems', 'Systems'], ['bioage', 'Bio-age']] as const;
  return (
    <nav class="segmented segmented--links" aria-label="Markers sections">
      {tabs.map(([id, label]) => (
        <a key={label} href={`#/markers${id ? `/${id}` : ''}`} aria-current={current === id ? 'page' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}

const TIERS = [['all', 'All'], ['R', 'R lab'], ['S', 'S specialty'], ['F', 'F home']] as const;
/** Measured once, these unlock PhenoAge and KDM or fill a v08 core category (13 Lipids, 1 Energy, 14 Kidney, 11 Metabolites). */
const CORE = [...new Set<string>([...PHENOAGE_MARKERS.filter((m) => m !== 'lymphocyte_pct'), ...KDM_LABS, 'apob', 'insulin', 'cystatin_c', 'omega3_index', 'hba1c', 'ldl', 'hdl', 'triglycerides'])];

const fmt = (id: string, v: number) => Number(v.toFixed(metric(id).decimals)).toLocaleString(undefined, { maximumFractionDigits: metric(id).decimals });

function MarkersHome() {
  const rows = useMarkerRows();
  const stackRows = useStackRows();
  const [tier, setTier] = useState<string>('all');
  const [snap, setSnap] = useState<LegacySnapshot | null>(null);
  useEffect(() => {
    void latestSnapshot(personalDb(), 'bioage').then(setSnap);
  }, []);
  if (!rows) return <main class="screen" />;
  const p = pack.value;
  const latest = latestByMetric(rows);
  const categories = new Map((p?.categories ?? []).map((c) => [c.id, c.name]));
  const flags = markerFlags(latest, p ? activeStack(p, stackChoice.value, stackRows, localDay()) : []);
  const flagged = new Set(flags.map((f) => f.metric));
  const listed = [...latest.values()].filter((r) => METRICS[r.metric]?.list && (tier === 'all' || r.tier === tier));
  const TIER_ORDER: Record<string, number> = { R: 0, S: 1, F: 2, X: 3 };
  listed.sort((a, b) => Number(!!a.estimate) - Number(!!b.estimate) || TIER_ORDER[metric(a.metric).tier]! - TIER_ORDER[metric(b.metric).tier]! || (metric(a.metric).category ?? 99) - (metric(b.metric).category ?? 99) || metric(a.metric).label.localeCompare(metric(b.metric).label));
  const missing = CORE.filter((id) => { const r = latest.get(id); return (!r || r.estimate) && (tier === 'all' || metric(id).tier === tier); });
  const labs = rows.filter((r) => r.tier === 'R' && !r.estimate && !isUndated(r.date) && r.source === 'lab');
  const lastLab = labs.reduce<MarkerLog | null>((a, r) => (!a || r.date > a.date ? r : a), null);
  const hasUndatedLabs = rows.some((r) => r.tier === 'R' && isUndated(r.date));
  const showBringIn = snap && !rows.some((r) => r.source === DASHBOARD_SOURCE);
  // TG/HDL ratio from one draw (mmol/L / mmol/L).
  const tg = latest.get('triglycerides');
  const hdl = latest.get('hdl');
  const ratio = tg && hdl && tg.date === hdl.date && (tier === 'all' || tier === 'R') ? tg.value / hdl.value : null;

  async function bringIn() {
    if (!snap) return;
    const db = personalDb();
    const observations = snapshotObservations(snap);
    const plan = await planImport(db, { source: DASHBOARD_SOURCE, sourceLabel: 'BioAge dashboard', fileName: snap.fileName, rowsRead: observations.length, observations, sessions: [], skipped: [], warnings: [] });
    await commitImport(db, plan);
    touch();
  }

  return (
    <main class="screen">
      <header class="screen-head screen-head--row">
        <div>
          <h1>Markers</h1>
          <p data-testid="last-labs">{lastLab ? `Last labs: ${lastLab.lab ?? 'lab'}, ${formatDay(lastLab.date)}` : hasUndatedLabs ? 'Labs: undated, from your BioAge dashboard' : 'No lab results yet'}</p>
        </div>
        <a class="btn btn--primary btn--small" href="#/markers/inputs" data-testid="log-value">+ Log value</a>
      </header>
      <MarkersNav current="" />

      {showBringIn && (
        <section class="card card--tint" data-testid="bring-in">
          <h2>Values in your BioAge dashboard</h2>
          <p>Its 23 lab results, body readings, diet averages and DEXA estimates can join your markers. They come in undated and marked as from the dashboard; the 5 PhenoAge fields still on their defaults and the DEXA values count as estimates.</p>
          <button class="btn btn--primary btn--block" onClick={() => void bringIn()} data-testid="bring-in-go">Add them</button>
        </section>
      )}

      <div class="filters" role="group" aria-label="Filter by measurability tier">
        {TIERS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tier === id} onClick={() => setTier(id)}>{label}</button>
        ))}
      </div>

      {(flags.length > 0 || missing.length > 0) && (
        <section class="card">
          {flags.map((f) => (
            <p class="alertbox" key={f.text} data-testid="marker-flag">{f.text}</p>
          ))}
          {missing.length > 0 && (
            <>
              <h2 class="eyebrow">Core markers not measured yet</h2>
              <div class="chips" data-testid="not-measured">
                {missing.map((id) => (
                  <span class="chip chip--dashed" key={id}>
                    <span class={`tier tier--${metric(id).tier} tier--sm`}>{metric(id).tier}</span>
                    {metric(id).label}
                    {latest.get(id)?.estimate ? ' (default)' : ''}
                  </span>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <section class="card" data-testid="marker-list">
        {listed.length === 0 && !ratio && <p class="small">Nothing here yet. Log a lab panel, import an export, or bring in your dashboard values.</p>}
        <div class="rows">
          {listed.map((r) => {
            const m = metric(r.metric);
            return (
              <div class="row mrow" key={r.metric} data-testid={`m-${r.metric}`}>
                <span class={`tier tier--${m.tier}`}>{m.tier}</span>
                <span class="label">
                  <b>{m.label}</b>
                  <span class="small">{[categories.get(m.category ?? -1) ?? m.group, formatDay(r.date), r.estimate ? 'estimate' : '', r.source === DASHBOARD_SOURCE ? 'dashboard' : r.lab ?? ''].filter(Boolean).join(' · ')}</span>
                </span>
                <span class={`value${flagged.has(r.metric) ? ' value--flag' : ''}${r.estimate ? ' value--est' : ''}`}>
                  {fmt(r.metric, r.value)} <span class="small">{m.unit}</span>
                </span>
              </div>
            );
          })}
          {ratio !== null && (
            <div class="row mrow" data-testid="m-tg-hdl">
              <span class="tier tier--R">R</span>
              <span class="label"><b>TG / HDL ratio</b><span class="small">Lipids · from TG {fmt('triglycerides', tg!.value)}, HDL {fmt('hdl', hdl!.value)} mmol/L</span></span>
              <span class="value">{ratio.toFixed(2)}</span>
            </div>
          )}
        </div>
      </section>

      <section class="card">
        <div class="rows">
          <a class="row link" href="#/markers/profile">Profile &amp; inputs ›</a>
          <a class="row link" href="#/markers/inputs">Inputs: what is due ›</a>
          <a class="row link" href="#/markers/import">Import a file</a>
        </div>
      </section>
    </main>
  );
}
