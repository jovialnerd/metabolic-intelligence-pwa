import { useDietNutrients } from '../markers/data';
import { useState } from 'preact/hooks';
import type { StackItem } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { stackChoice, touch } from '../data/settings';
import { activeStack, formatDose, keyNutrient, limitFlags, passesGate } from '../stack/active';
import { WINDOWS, windowLabel, windowsFor, type WindowId } from '../stack/windows';
import { localDay } from '../ui/day';
import { useStackRows } from './Stack';
import { lazyPart } from '../app/lazy';

const BuyingCard = lazyPart(() => import('./Kitchen').then((m) => m.BuyingCard), { quiet: true });

function tomorrow(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return localDay(d);
}

function stepFor(doseG: number): number {
  return 10 ** Math.floor(Math.log10(doseG)) * 0.25;
}

/** Change a dose (mockup 25): a dated dose, window or stop for one stack item. */
export function StackChange({ ingredientId }: { ingredientId: string }) {
  const p = pack.value;
  const diet = useDietNutrients();
  const rows = useStackRows();
  const ing = p?.ingredients.find((i) => i.id === ingredientId);
  const today = localDay();
  const items = p ? activeStack(p, stackChoice.value, rows, today) : [];
  const current = items.find((i) => i.ingredient.id === ingredientId);
  const baseDose = current?.doseG ?? ing?.doseG ?? 0;
  const baseWindow = current?.windows.length === 1 ? current.windows[0]!.window : undefined;
  const [dose, setDose] = useState<number | null>(null);
  const [win, setWin] = useState<WindowId | null>(null);
  const [from, setFrom] = useState(tomorrow());
  const [reason, setReason] = useState('');
  const [saved, setSaved] = useState<number | null>(null);

  if (!p || !ing) return <main class="screen"><p>Loading…</p></main>;

  const d = dose ?? baseDose;
  const w = win ?? baseWindow ?? null;
  const step = stepFor(ing.doseG ?? baseDose ?? 1);
  const key = keyNutrient(p, ing.id);
  const perGram = key ? (p.composition[ing.id]?.[key.nutrientId] ?? 0) : 0;
  const after = items.map((i) => (i.ingredient.id === ing.id ? { ...i, doseG: d } : i));
  if (!current) after.push({ ingredient: ing, doseG: d, windows: windowsFor(ing.id) });
  const flag = key ? limitFlags(p, after, diet).find((f) => f.limit.nutrientId === key.nutrientId) : undefined;
  const changed = d !== baseDose || (w !== null && w !== baseWindow);
  const history = rows.filter((r) => r.ingredientId === ing.id).sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || (a.id ?? 0) - (b.id ?? 0));

  async function save(status: StackItem['status']) {
    const row: StackItem = {
      effectiveDate: from,
      ingredientId: ing!.id,
      product: ing!.name,
      dose: d,
      unit: 'g',
      window: w ?? windowsFor(ing!.id)[0]!.window,
      nsf: ing!.nsf === 'Yes' ? 'Y' : ing!.nsf === 'Exempt (food)' ? 'food' : 'N',
      status,
      ...(reason.trim() ? { reason: reason.trim() } : {})
    };
    const id = (await personalDb().stackConfig.add(row)) as number;
    setSaved(id);
    touch();
  }

  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Change a dose</h1>
        <p>
          <a href="#/stack/builder">Stack</a> › {ing.name}
        </p>
      </header>
      <p class="small">Each change is dated, so markers can be compared before and after.</p>
      <section class="card">
        <div class="row row--tall">
          <span class="label">
            <b class="ink">{ing.name}</b>
            <br />
            {ing.doseBasis}
          </span>
          <span class={`pill ${passesGate(ing) ? 'pill--ok' : 'pill--warn'}`}>{ing.nsf === 'Yes' ? 'NSF' : ing.nsf === 'Exempt (food)' ? 'Food' : 'No NSF'}</span>
        </div>
        <div class="dose-stepper">
          <button type="button" class="btn" aria-label="Less" onClick={() => setDose(Math.max(step, Math.round((d - step) / step) * step))}>
            −
          </button>
          <div>
            <b data-testid="dose">{formatDose(d)}</b>
            {key && perGram > 0 && (
              <span class="small">
                ≈ {Number((perGram * d).toFixed(1))} {key.unit} {key.label}
              </span>
            )}
          </div>
          <button type="button" class="btn" aria-label="More" onClick={() => setDose(Math.round((d + step) / step) * step)}>
            +
          </button>
        </div>
        {flag && (
          <div class="ulrow">
            <div class="ulrow__top">
              <span>{key!.label} {flag.supplementOnly ? 'from supplement forms' : 'from your stack and usual diet'}</span>
              <span class={`ulrow__status ulrow__status--${flag.ratio > 1 ? 'alert' : flag.ratio >= 0.8 ? 'warn' : 'ok'}`}>
                {Number(flag.compared.toFixed(1))} / {flag.limit.strictestUl} {key!.unit} · {flag.status}
              </span>
            </div>
            <div class="bar">
              <span class={`bar__fill bar__fill--${flag.ratio > 1 ? 'alert' : flag.ratio >= 0.8 ? 'warn' : 'ok'}`} style={{ width: `${Math.max(2, Math.min(100, flag.ratio * 100))}%` }} />
            </div>
          </div>
        )}
      </section>
      {/* Buying it (Phase 15, board 175 screen 3; 1.10.0-alpha.74) */}
      <BuyingCard id={ing.id} />
      <section class="card">
        <div class="field">
          <span>Window</span>
          <div class="choice choice--6" role="group" aria-label="Window">
            {WINDOWS.map((x) => (
              <button key={x.id} type="button" aria-pressed={w === x.id} onClick={() => setWin(x.id)}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <label class="field">
          <span>Starts</span>
          <input type="date" value={from} onInput={(e) => setFrom(e.currentTarget.value || from)} data-testid="change-from" />
        </label>
        <label class="field">
          <span>Reason</span>
          <input type="text" value={reason} placeholder="e.g. bring supplement Mg under the UL" onInput={(e) => setReason(e.currentTarget.value)} />
        </label>
      </section>
      <section class="card">
        <h2>History</h2>
        <ul class="plain">
          <li>
            Data pack {p?.pack} amount: {ing.doseG !== null ? formatDose(ing.doseG) : 'none'}
            {ing.timing ? ` · ${ing.timing}` : ''}
          </li>
          {history.map((h) => (
            <li key={h.id}>
              {h.effectiveDate}: {h.status === 'stopped' ? 'stopped' : `${formatDose(h.dose)} · ${windowLabel(h.window as WindowId)}`}
              {h.reason ? ` · ${h.reason}` : ''}
            </li>
          ))}
        </ul>
      </section>
      {saved !== null ? (
        <section class="card card--tint" role="status" data-testid="change-saved">
          <p>Saved from {from}.</p>
          <div class="actions">
            <button
              class="btn"
              onClick={async () => {
                await personalDb().stackConfig.delete(saved);
                setSaved(null);
                touch();
              }}
            >
              Undo
            </button>
            <a class="btn btn--primary" href="#/stack/builder">
              Back to Stack
            </a>
          </div>
        </section>
      ) : (
        <div class="actions">
          <button class="btn" onClick={() => void save('stopped')}>
            Stop from {from}
          </button>
          <button class="btn btn--primary" disabled={!changed} onClick={() => void save('active')} data-testid="change-save">
            {changed ? 'Save change' : 'No change to save'}
          </button>
        </div>
      )}
    </main>
  );
}
