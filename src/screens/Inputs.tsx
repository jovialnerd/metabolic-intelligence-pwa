import { useEffect } from 'preact/hooks';
import { lazyPart } from '../app/lazy';
import { recordLabSaved, startTaps, stopTaps } from '../app/usage-log';
import { shell } from '../app/shell';
import { PHENOAGE_MARKERS } from '../engine/phenoage';
import { KDM_LABS } from '../markers/bioage';
import { formatDay } from '../markers/dates';
import { useMarkerRows, useSessions } from '../markers/data';
import { INPUT_SOURCES, sourceState, STATUS_LABEL } from '../markers/inputs';
import { latestByMetric } from '../markers/latest';
import { LAB_DEFS } from '../metrics/labs';
import { EntryForm, type EntrySection } from './EntryForm';
import { localDay } from '../ui/day';
import { HcExportCard } from './HcExport';
import { useStackRows } from './Stack';

// The CSV templates live with the import flow, which loads on first use.
const Templates = lazyPart(() => import('./Import').then((m) => m.Templates), { quiet: true });

/** Loaded only inside the Android app, so a browser never downloads the sync code. */
const HealthConnectCard = lazyPart(() => import('./HealthConnectCard').then((m) => m.HealthConnectCard));

/** An iPhone or iPad has no Health Connect (an iPad reports itself as a Mac with touch). */
function onApple(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export function Inputs() {
  const rows = useMarkerRows();
  const sessions = useSessions();
  const stack = useStackRows();
  const today = localDay();
  return (
    <main class="screen">
      <header class="screen-head">
        <a class="backlink" href="#/markers">‹ Markers</a>
        <h1>Inputs</h1>
        <p>Every update is dated; nothing is overwritten.</p>
      </header>
      {shell.value?.status ? <HealthConnectCard /> : !onApple() && <HcExportCard />}
      {INPUT_SOURCES.map((s) => {
        const st = sourceState(s, rows ?? [], sessions, stack, today);
        const [label, cls] = STATUS_LABEL[st.status];
        const last = st.last ? formatDay(st.last) : st.status === 'undated' ? 'undated import' : st.status === 'estimates' ? 'estimates from the dashboard' : st.status === 'none' ? 'nothing yet' : st.status === 'defaults' ? 'data pack doses, no changes yet' : '';
        return (
          <section class="card source" key={s.id} data-testid={`source-${s.id}`}>
            <div class="source__top">
              <b>{s.name}</b>
              <span class={`pill ${cls}`} data-testid={`status-${s.id}`}>{label}</span>
            </div>
            <p class="small">
              {s.what} · <b>{last}</b>
            </p>
            <div class="grid2">
              <a class="btn btn--small btn--outline" href={s.enter[1]}>{s.enter[0]}</a>
              {s.csv && <a class="btn btn--small" href={s.csv[1]}>{s.csv[0]}</a>}
            </div>
          </section>
        );
      })}
      <Templates />
    </main>
  );
}

// 1.10.0-alpha.57: Electrolytes, Gut, Eyes and Ageing tests too, so every lab marker a category page sends here can be typed.
const ORDER = ['PhenoAge', 'Lipids', 'Kidney', 'Glucose', 'Liver', 'Blood', 'Hormones', 'Vitamins', 'Electrolytes', 'Gut', 'Eyes', 'Ageing tests'];
const LAB_SECTIONS: EntrySection[] = ORDER.map((g) => ({
  id: g.toLowerCase(),
  label: g,
  fields: LAB_DEFS.filter((d) => d.group === g).map((d) => d.id),
  note: g === 'PhenoAge' ? 'glucose, creatinine, WBC and lymphocytes are in their sections' : g === 'Lipids' ? 'Lp(a) kept as typed, never converted' : g === 'Ageing tests' ? 'specialty tests, from the lab that ran them' : undefined
}));

export function LabEntry() {
  const rows = useMarkerRows();
  const latest = latestByMetric(rows ?? []);
  // Navigation build 4 (1.10.0-alpha.44): taps from opening this form to saving it, counted on this phone only
  useEffect(() => { startTaps(); return stopTaps; }, []);
  return (
    <EntryForm
      onSaved={() => void recordLabSaved()}
      title="New lab panel"
      intro="Type what the report says. Blanks stay blank."
      back={['Inputs', '#/markers/inputs']}
      source="lab"
      sourceLabel="Lab results"
      dateLabel="Draw date"
      lab
      sections={LAB_SECTIONS}
      csv={['labs.csv', '#/markers/import']}
      latest={latest}
      footer={(typed) => {
        const pheno = PHENOAGE_MARKERS.filter((m) => typed.has(m) || (m === 'lymphocyte_pct' && typed.has('lymphocytes_abs') && typed.has('wbc'))).length;
        const kdm = [...KDM_LABS].filter((m) => typed.has(m)).length;
        return (
          <section class="card card--amber small" data-testid="lab-progress">
            <b>This draw: PhenoAge {pheno} of 9, KDM {kdm} of 9 labs</b> (plus a blood pressure reading within 30 days). Each counts as measured only when all its inputs come from one draw.
          </section>
        );
      }}
    />
  );
}
