import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { personalDb } from '../data/personal';
import { touch } from '../data/settings';
import { commitImport, planImport, undoImport, type ImportPlan } from '../import/pipeline';
import type { Observation, ParsedImport } from '../import/types';
import { formatDay } from '../markers/dates';
import type { MarkerLog } from '../data/db';
import { metric, toCanonical, unitsOf } from '../metrics/registry';
import { localDay } from '../ui/day';
import { titleCase } from '../ui/title';

export interface EntrySection {
  id: string;
  label: string;
  fields: string[];
  note?: string;
}

export interface EntryProps {
  title: string;
  intro: string;
  back: [label: string, href: string];
  /** Source written on every row, e.g. "lab", "withings", "dexa", "diet". */
  source: string;
  /** Called once the values are saved (the lab panel counts its taps). */
  onSaved?: () => void;
  sourceLabel: string;
  dateLabel: string;
  sections: EntrySection[];
  /** Lab name and fasting fields (lab panels). */
  lab?: boolean;
  csv?: [label: string, href: string];
  /** Latest stored row per metric, shown under each field. */
  latest?: Map<string, MarkerLog>;
  /** Extra line under the fields, given what is typed now. */
  footer?: (typed: Set<string>) => ComponentChildren;
}

/** "4,5" typed on a phone with a decimal comma counts as 4.5; anything else must be a plain number. */
function parseTyped(s: string): number {
  const t = s.trim().replace(/^(\d+),(\d+)$/, '$1.$2');
  return t === '' ? NaN : Number(t);
}

type Stage = { name: 'edit' } | { name: 'confirm'; plan: ImportPlan } | { name: 'saved'; batchId: number; n: number; undone: boolean };

export function EntryForm(props: EntryProps) {
  const [date, setDate] = useState(localDay());
  const [lab, setLab] = useState('');
  const [fasting, setFasting] = useState(true);
  const [sec, setSec] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string>>({});
  const [stage, setStage] = useState<Stage>({ name: 'edit' });
  const [error, setError] = useState('');

  const unitOf = (id: string) => units[id] ?? metric(id).unit;
  const typed = new Set(Object.entries(values).filter(([, v]) => Number.isFinite(parseTyped(v))).map(([k]) => k));
  const bad = Object.entries(values).filter(([, v]) => v.trim() !== '' && !Number.isFinite(parseTyped(v))).map(([k]) => metric(k).label);

  function observations(): Observation[] {
    return [...typed].map((id) => {
      const m = metric(id);
      const v = parseTyped(values[id]!);
      const u = unitOf(id);
      return {
        metric: id,
        date,
        value: toCanonical(id, v, u),
        unit: m.unit,
        ...(u !== m.unit ? { originalValue: v, originalUnit: u } : {}),
        source: props.source,
        tier: m.tier,
        ...(props.lab && lab.trim() ? { lab: lab.trim() } : {}),
        ...(props.lab ? { fasting } : {})
      };
    });
  }

  async function save(confirmed?: ImportPlan) {
    setError('');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError(`Enter the ${props.dateLabel.toLowerCase()}.`);
    if (bad.length) return setError(`Not a number: ${bad.join(', ')}. Use digits and a dot for decimals.`);
    const db = personalDb();
    let plan = confirmed;
    if (!plan) {
      const parsed: ParsedImport = { source: props.source, sourceLabel: props.sourceLabel, fileName: `${props.title}, ${formatDay(date)}`, rowsRead: typed.size, observations: observations(), sessions: [], skipped: [], warnings: [] };
      plan = await planImport(db, parsed);
      if (plan.held.length) return setStage({ name: 'confirm', plan });
    }
    const keep = new Set(plan.held.map((h) => h.key));
    const r = await commitImport(db, plan, keep, 'form');
    touch();
    props.onSaved?.();
    setStage({ name: 'saved', batchId: r.batchId, n: r.added, undone: false });
  }

  if (stage.name === 'saved')
    return (
      <main class="screen">
        <header class="screen-head">
          <a class="backlink" href={props.back[1]}>‹ {props.back[0]}</a>
          <h1>{props.title}</h1>
        </header>
        <section class="card card--tint" data-testid="entry-saved">
          <h2>{stage.undone ? 'Removed' : `Saved ${stage.n} Value${stage.n === 1 ? '' : 's'}`}</h2>
          <p>{stage.undone ? 'Nothing from this entry is kept.' : `Dated ${formatDay(date)}. Earlier values stay; the newest is shown as current.`}</p>
          <div class="actions">
            {!stage.undone && (
              <button class="btn" data-testid="entry-undo" onClick={async () => { await undoImport(personalDb(), stage.batchId); touch(); setStage({ ...stage, undone: true }); }}>
                Undo
              </button>
            )}
            <button class="btn" onClick={() => { setValues({}); setStage({ name: 'edit' }); }}>Enter more</button>
            <a class="btn btn--primary" href={props.back[1]}>Done</a>
          </div>
        </section>
      </main>
    );

  const cur = props.sections[sec] ?? props.sections[0]!;
  return (
    <main class="screen">
      <header class="screen-head">
        <a class="backlink" href={props.back[1]}>‹ {props.back[0]}</a>
        <h1>{props.title}</h1>
        <p>{props.intro}</p>
      </header>

      <section class={`card entry-head${props.lab ? ' entry-head--lab' : ''}`}>
        <label class="field">
          <span>{props.dateLabel}</span>
          <input type="date" value={date} max={localDay()} onInput={(e) => setDate((e.currentTarget as HTMLInputElement).value)} data-testid="entry-date" />
        </label>
        {props.lab && (
          <>
            <label class="field">
              <span>Lab</span>
              <input type="text" value={lab} placeholder="LifeLabs" onInput={(e) => setLab((e.currentTarget as HTMLInputElement).value)} data-testid="entry-lab" />
            </label>
            <button type="button" class="field field--toggle" aria-pressed={fasting} onClick={() => setFasting(!fasting)}>
              <span>Fasting</span>
              <b>{fasting ? 'Yes' : 'No'}</b>
            </button>
          </>
        )}
      </section>

      {props.sections.length > 1 && (
        <div class="chipgrid" role="group" aria-label="Sections">
          {props.sections.map((s, i) => {
            const n = s.fields.filter((f) => typed.has(f)).length;
            return (
              <button key={s.id} type="button" aria-pressed={i === sec} onClick={() => setSec(i)} data-testid={`sec-${s.id}`}>
                {s.label}
                {n > 0 && <span class="chipgrid__n">{n}</span>}
              </button>
            );
          })}
        </div>
      )}

      <section class="card">
        <div class="entry-title">
          <h2>{titleCase(cur.label)}</h2>
          {cur.note && <span class="small">{cur.note}</span>}
        </div>
        {cur.fields.map((id) => {
          const m = metric(id);
          const us = unitsOf(id);
          const last = props.latest?.get(id);
          const alt = us.filter((u) => u !== unitOf(id));
          const sub = last
            ? `last ${Number(last.value.toFixed(m.decimals))} ${m.unit} · ${formatDay(last.date)}${last.estimate ? ' · estimate' : ''}`
            : alt.length ? `${alt.slice(0, 2).join(', ')} accepted` : '';
          return (
            <div class="entry" key={id}>
              <label for={`f-${id}`}>
                <b>{m.label}</b>
                {sub && <span class={`small${last?.estimate ? ' small--warn' : ''}`}>{sub}</span>}
              </label>
              <input
                id={`f-${id}`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={values[id] ?? ''}
                onInput={(e) => setValues({ ...values, [id]: (e.currentTarget as HTMLInputElement).value })}
                data-testid={`in-${id}`}
              />
              {us.length > 1 ? (
                <button type="button" class="unitbtn" aria-label={`${m.label} unit: ${unitOf(id)}, tap to change`} onClick={() => setUnits({ ...units, [id]: us[(us.indexOf(unitOf(id)) + 1) % us.length]! })} data-testid={`unit-${id}`}>
                  {unitOf(id)} ⇄
                </button>
              ) : (
                <span class="small">{m.unit}</span>
              )}
            </div>
          );
        })}
      </section>

      {props.footer?.(typed)}

      {stage.name === 'confirm' && (
        <section class="card card--amber" role="alert">
          <h2>Check Before Saving</h2>
          <ul class="plain">
            {stage.plan.held.map((h) => (
              <li key={h.key}>
                <b>{h.obs ? metric(h.obs.metric).label : ''}</b>: {h.reason}
              </li>
            ))}
          </ul>
          <div class="actions">
            <button class="btn" onClick={() => setStage({ name: 'edit' })}>Change</button>
            <button class="btn btn--primary" onClick={() => void save(stage.plan)} data-testid="entry-confirm">Save anyway</button>
          </div>
        </section>
      )}

      {error && <p class="error" role="alert">{error}</p>}
      <div class="actions actions--split">
        <button class="btn btn--primary" disabled={typed.size === 0 || stage.name === 'confirm'} onClick={() => void save()} data-testid="entry-save">
          Save {typed.size} value{typed.size === 1 ? '' : 's'}
        </button>
        {props.csv && <a class="btn" href={props.csv[1]}>{props.csv[0]}</a>}
      </div>
    </main>
  );
}
