import { useEffect, useState } from 'preact/hooks';
import { personalDb } from '../data/personal';
import { dataVersion } from '../data/settings';
import { metric } from '../metrics/registry';
import type { Plan } from '../setup/polar';
export { planOf } from '../setup/polar';
import { bestOf, GOAL_SHORT } from '../setup/blueprint';
import { DAY_ONE_DAYS } from '../setup/rules';
import { counted, TYPE_NAME, usePlanFor, useTaken } from './DayPlan';
import './FirstDays';

/**
 * The morning check-in's quick test and yesterday's summary (design board 78, 1.10.0-alpha.31), loaded with their
 * styles when the check-in opens. The check-in keeps what is typed and saves it with the rest of the morning.
 */

/** A number typed with a dot or a comma; NaN for anything else, null for a blank box. */
export function typedNumber(raw: string): number | null {
  const t = raw.trim();
  if (t === '') return null;
  if (!/^\d+([.,]\d+)?$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
}

/** A stored value of the test's metric in the unit the test is typed in (a jump: metres → cm). */
export function inTypedUnit(plan: Plan, stored: number): number {
  const m = metric(plan.test.metric);
  const f = plan.test.typed === m.unit ? 1 : (m.units?.[plan.test.typed] ?? 1);
  return stored / f;
}

const fmt = (v: number) => String(Number(v.toFixed(1)));

export function QuickTestCard(p: {
  plan: Plan;
  tries: string[];
  setTry: (i: number, v: string) => void;
  /** Best stored value so far, in the stored unit. */
  storedBest: number | null;
  /** Which morning this is, counting days with a reading of the test. */
  morning: number;
}) {
  const t = p.plan.test;
  const typed = p.tries.map(typedNumber).filter((v): v is number => v !== null && Number.isFinite(v));
  const now = bestOf(typed, t.higher);
  const before = p.storedBest !== null ? inTypedUnit(p.plan, p.storedBest) : null;
  const best = bestOf([...(now !== null ? [now] : []), ...(before !== null ? [before] : [])], t.higher);
  // Day pairs line up every morning from day one; their pattern line needs 14 mornings (1.10.0-alpha.47).
  const count = `${p.morning <= DAY_ONE_DAYS ? `test ${p.morning} of your first week` : `test number ${p.morning}`} · day pairs show a pattern line after 14 mornings`;
  return (
    <section class="card uxnew" aria-labelledby="qt-h" data-testid="quick-test">
      <div class="card__head">
        <h2 id="qt-h">{t.title}</h2>
        <span class="pill pill--ok">For {p.plan.sport ?? GOAL_SHORT[p.plan.main]}</span>
      </div>
      <p class="small">{t.text}</p>
      <div class={`uxgrid${t.fields.length === 1 ? ' uxgrid--1' : ''}`}>
        {t.fields.map((f, i) => (
          <label class="field" key={f}>
            <span>{f}<em> {t.unit}</em></span>
            <input type="text" inputMode="decimal" placeholder="—" value={p.tries[i] ?? ''} onInput={(e) => p.setTry(i, (e.currentTarget as HTMLInputElement).value)} data-testid={`qt-${i}`} />
          </label>
        ))}
      </div>
      {t.avg && t.fields.length > 1 && (
        <p class="small" data-testid="qt-avg">
          {typed.length === t.fields.length ? <>Average <b>{fmt(typed.reduce((a, b) => a + b, 0) / typed.length)} {t.unit}</b> · saved as today’s value, with the best.</> : `The average of all ${t.fields.length} tries counts: it shows tiredness better than the best try.`}
        </p>
      )}
      <p class="small uxbest" data-testid="qt-best">
        {t.best && best !== null ? (
          <>Best so far: <b>{fmt(best)} {t.unit}</b> · {count}.</>
        ) : (
          <>{count[0]!.toUpperCase()}{count.slice(1)}.</>
        )}
      </p>
    </section>
  );
}

const dayBefore = (d: string): string => {
  const t = new Date(`${d}T12:00:00`);
  t.setDate(t.getDate() - 1);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

/** Yesterday, from the logs: usual diet, doses ticked in the day plan, and the session or the day's type. */
export function YesterdayCard({ date }: { date: string }) {
  const y = dayBefore(date);
  const { plan, type, ready } = usePlanFor(y);
  const [taken] = useTaken(y);
  const [logs, setLogs] = useState<{ diet: boolean; sessions: number } | null>(null);
  useEffect(() => {
    let live = true;
    const db = personalDb();
    void Promise.all([db.markerLogs.where('source').equals('diet').count(), db.sessions.where('start').between(y, `${y}\uffff`).count()]).then(([diet, sessions]) => {
      if (live) setLogs({ diet: diet > 0, sessions });
    });
    return () => { live = false; };
  }, [y, dataVersion.value]);
  const isTaken = (id: string, w: string) => taken.some((t) => t.ingredientId === id && t.window === w && t.taken);
  const doses = ready && plan ? plan.windows.flatMap((w) => (w.activity ? [] : counted(w).map((e) => isTaken(e.id, w.id)))) : null;
  return (
    <section class="card" aria-labelledby="yd-h" data-testid="yesterday">
      <div class="card__head">
        <h2 id="yd-h">Yesterday</h2>
        <span class="pill pill--info">From your logs</span>
      </div>
      <p class="small">Food from your usual diet, doses from your stack, as your logs have them.</p>
      <div class="chips">
        <span class="chip" data-testid="yd-diet">{logs?.diet ? <>Usual diet <b>✓</b></> : <>Usual diet <b>not set</b></>}</span>
        <span class="chip" data-testid="yd-doses">Doses <b>{doses === null ? '…' : doses.length ? `${doses.filter(Boolean).length} of ${doses.length}` : 'none planned'}</b></span>
        <span class="chip" data-testid="yd-session">Session <b>{!logs ? '…' : logs.sessions ? `${logs.sessions} logged` : `${TYPE_NAME[type]} day`}</b></span>
      </div>
    </section>
  );
}
