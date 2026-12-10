import { useDietNutrients } from '../markers/data';
import { useEffect, useState } from 'preact/hooks';
import { subparam, subroute } from '../app/router';
import type { StackItem } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, saveStackChoice, stackChoice, shared } from '../data/settings';
import { latestSnapshot, type LegacySnapshot } from '../legacy/snapshot';
import { activeStack, leftOutByGate, limitFlags, missingFromPack, passesGate, type LimitFlag } from '../stack/active';
import { auditItems, doseFlags, missingKeeps, type AuditGroup } from '../stack/audit';
import { CYCLING, SPACING, type Rule } from '../stack/rules';
import { StackChange } from './StackChange';
import { localDay } from './CheckIn';

const TABS = [
  ['', 'Builder'],
  ['timing', 'Timing'],
  ['audit', 'Audit']
] as const;

export function Stack() {
  if (subroute.value === 'change') return <StackChange ingredientId={subparam.value} />;
  const tab = subroute.value === 'timing' || subroute.value === 'audit' ? subroute.value : '';
  const p = pack.value;
  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Stack</h1>
        <p>{p ? `Data pack ${p.pack} · ${p.ingredients.filter((i) => i.stack.full).length} evidence-qualified items` : 'Loading the data pack…'}</p>
      </header>
      <nav class="segmented segmented--links" aria-label="Stack sections">
        {TABS.map(([id, label]) => (
          <a key={label} href={`#/stack${id ? `/${id}` : ''}`} aria-current={tab === id ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>
      {p && tab === '' && <Builder />}
      {p && tab === 'timing' && <Timing />}
      {p && tab === 'audit' && <Audit />}
    </main>
  );
}

export function useStackRows(): StackItem[] {
  const [rows, setRows] = useState<StackItem[]>([]);
  useEffect(() => {
    void shared('stackConfig', () => personalDb().stackConfig.toArray()).then(setRows);
  }, [dataVersion.value]);
  return rows;
}

function UlBar({ f }: { f: LimitFlag }) {
  const cls = f.ratio > 1 ? 'alert' : f.ratio >= 0.8 ? 'warn' : 'ok';
  const unit = f.limit.unit ?? '';
  const n = (x: number) => Number(x.toFixed(x >= 100 ? 0 : 1));
  return (
    <div class="ulrow">
      <div class="ulrow__top">
        <span>{f.limit.label}</span>
        <span class={`ulrow__status ulrow__status--${cls}`}>
          {n(f.compared)} / {n(f.limit.strictestUl ?? 0)} {unit} · {f.status}
        </span>
      </div>
      <div class="bar">
        <span class={`bar__fill bar__fill--${cls}`} style={{ width: `${Math.max(2, Math.min(100, f.ratio * 100))}%` }} />
      </div>
    </div>
  );
}

function Builder() {
  const p = pack.value!;
  const diet = useDietNutrients();
  const choice = stackChoice.value;
  const rows = useStackRows();
  const items = activeStack(p, choice, rows, localDay());
  const flags = limitFlags(p, items, diet).slice(0, 5);
  const grams = items.reduce((a, i) => a + i.doseG, 0);
  const left = leftOutByGate(p, choice.mode);
  const orphans = missingFromPack(p, rows);
  return (
    <>
      {orphans.length > 0 && (
        <section class="card card--amber" role="status" data-testid="orphans">
          <b>{orphans.length} dated change{orphans.length > 1 ? 's' : ''} refer to ingredients not in data pack {p.pack}</b>
          <p class="small">{[...new Set(orphans.map((o) => o.ingredientId))].join(', ')}. They are kept; enter the change again for the ingredient that replaced each one.</p>
        </section>
      )}
      <section class="card">
        <div class="segmented" role="group" aria-label="Stack mode">
          <button type="button" aria-pressed={choice.mode === 'core'} onClick={() => void saveStackChoice({ ...choice, mode: 'core' })}>
            Core · Keep
          </button>
          <button type="button" aria-pressed={choice.mode === 'full'} onClick={() => void saveStackChoice({ ...choice, mode: 'full' })}>
            Full · + Conditional
          </button>
        </div>
        <div class="row">
          <span class="label">
            NSF Certified for Sport gate
            <br />
            <span class="small">{choice.gate ? 'On: certified only; plain foods exempt' : 'Off: everything the evidence supports'}</span>
          </span>
          <button type="button" class="switch" role="switch" aria-checked={choice.gate} aria-label="NSF gate" onClick={() => void saveStackChoice({ ...choice, gate: !choice.gate })} data-testid="gate">
            <span />
          </button>
        </div>
        <div class="row">
          <span class="label">In this stack</span>
          <span class="value" data-testid="stack-count">
            {items.length} items · {Number(grams.toFixed(1))} g product a day
          </span>
        </div>
      </section>

      <section class="card">
        <h2>Daily totals vs upper limit</h2>
        <p class="small">Supplements only until your usual diet is entered (Markers › Profile).</p>
        {flags.map((f) => (
          <UlBar key={f.limit.nutrientId} f={f} />
        ))}
      </section>

      <section class="card">
        <h2>In this stack · grade A · B · C</h2>
        <div class="chips">
          {items.map(({ ingredient: i, change }) => (
            <a key={i.id} class={`chip chip--${i.grade}${passesGate(i) ? '' : ' chip--dashed'}`} href={`#/stack/change/${i.id}`}>
              <b>{i.grade}</b> {i.name.replace(/\s*\(.*\)$/, '')}
              {change ? ' ·' : ''}
            </a>
          ))}
        </div>
        {choice.gate && left.length > 0 && <p class="small">Left out by the gate: {left.map((i) => i.name.replace(/\s*\(.*\)$/, '')).join(', ')} (no single-ingredient NSF product).</p>}
        <p class="small">Tap an item to change its dose; changes are dated (·).</p>
      </section>
    </>
  );
}

const STATUS_CLASS: Record<Rule['status'], string> = { v08: 'pill--ok', 'v08 adds': 'pill--info', dashboard: 'pill--grey', unsupported: 'pill--alert' };

function Timing() {
  const [view, setView] = useState<'spacing' | 'cycling'>('spacing');
  const list = view === 'spacing' ? SPACING : CYCLING;
  return (
    <>
      <div class="segmented" role="group" aria-label="Rule type">
        <button type="button" aria-pressed={view === 'spacing'} onClick={() => setView('spacing')}>
          Spacing · {SPACING.length}
        </button>
        <button type="button" aria-pressed={view === 'cycling'} onClick={() => setView('cycling')}>
          Cycling & claims · {CYCLING.length}
        </button>
      </div>
      <section class="card">
        <div class="rows">
          {list.map((r) => (
            <div class="row row--tall" key={r.title}>
              <span class="label">
                <b class="ink">{r.title}</b>
                <br />
                {r.note}
              </span>
              <span class={`pill ${STATUS_CLASS[r.status]}`}>{r.status}</span>
            </div>
          ))}
        </div>
      </section>
      <p class="small">v08 = the workbook’s timing and interaction columns. Dashboard rules show but never block a dose.</p>
    </>
  );
}

const GROUP_LABEL: Record<AuditGroup, string> = { keep: 'Keep', conditional: 'Conditional', drop: 'Drop', insufficient: 'Not enough evidence' };

function Audit() {
  const p = pack.value!;
  const [snap, setSnap] = useState<LegacySnapshot | null | 'loading'>('loading');
  const [view, setView] = useState<'flags' | 'unsupported' | 'keeps'>('flags');
  useEffect(() => {
    void latestSnapshot(personalDb(), 'bioage').then(setSnap);
  }, [dataVersion.value]);
  if (snap === 'loading') return null;
  if (!snap)
    return (
      <section class="card">
        <h2>No protocol to audit yet</h2>
        <p>Import your BioAge dashboard (the saved HTML page) to check its 63 supplement doses against data pack {p.pack}.</p>
        <a class="btn btn--primary btn--block" href="#/markers/import/dashboard">
          Import old dashboard
        </a>
      </section>
    );
  const items = auditItems(p, snap.protocol);
  const count = (g: AuditGroup) => items.filter((i) => i.group === g).length;
  const flags = doseFlags(p, items);
  const names = (g: AuditGroup) => items.filter((i) => i.group === g).map((i) => i.item.name);
  const extra = missingKeeps(p, snap.protocol);
  return (
    <>
      <section class="card">
        <p>
          Your dashboard protocol, {snap.protocol.length} items, checked against data pack {p.pack}.
        </p>
        <div class="stats" data-testid="audit-counts">
          {(['keep', 'conditional', 'drop', 'insufficient'] as const).map((g) => (
            <div key={g}>
              <b>{count(g)}</b>
              <span>{GROUP_LABEL[g]}</span>
            </div>
          ))}
        </div>
      </section>
      <div class="segmented" role="group" aria-label="Audit view">
        <button type="button" aria-pressed={view === 'flags'} onClick={() => setView('flags')}>
          Dose flags
        </button>
        <button type="button" aria-pressed={view === 'unsupported'} onClick={() => setView('unsupported')}>
          Not supported
        </button>
        <button type="button" aria-pressed={view === 'keeps'} onClick={() => setView('keeps')}>
          Keeps
        </button>
      </div>
      {view === 'flags' && (
        <section class="card">
          <div class="rows">
            {flags.length === 0 && <p>No doses above the v08 dose or an upper limit.</p>}
            {flags.map((f) => (
              <div class="row row--tall" key={f.item.inputId}>
                <span class="label">
                  <b class="ink">{f.item.name}</b> {f.yours} → {f.v08}
                  <br />
                  {f.why}
                </span>
                <span class={`dot dot--${f.level}`} aria-label={f.level === 'red' ? 'high' : 'check'} />
              </div>
            ))}
          </div>
          <p class="small">Points to discuss with a clinician, not medical advice.</p>
        </section>
      )}
      {view === 'unsupported' && (
        <section class="card">
          <p>Fewer than 5 independent 2024–26 sources. Move them to the watch-list, or keep them knowingly.</p>
          <div class="chips">
            {names('insufficient').map((n) => (
              <span class="chip" key={n}>
                {n}
              </span>
            ))}
          </div>
        </section>
      )}
      {view === 'keeps' && (
        <section class="card">
          <p>
            <b>Keep ({count('keep')})</b> · {names('keep').join(', ')}
          </p>
          <p>
            <b>Conditional ({count('conditional')})</b> · {names('conditional').join(', ')}
          </p>
          {count('drop') > 0 && (
            <p>
              <b>Drop ({count('drop')})</b> · {names('drop').join(', ')}
            </p>
          )}
          {extra.length > 0 && <p>Not in your protocol but Keep in {p.pack}: {extra.map((i) => `${i.name.replace(/\s*\(.*\)$/, '')} (${i.grade})`).join(', ')}.</p>}
        </section>
      )}
    </>
  );
}
