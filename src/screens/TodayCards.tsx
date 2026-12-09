import { useTrainSettings } from './Train';
import { addDays, dayType, matchPlan, nextStep } from '../train/plan';
import { formatDay } from '../markers/dates';
import { useDietNutrients } from '../markers/data';
import { useEffect, useState } from 'preact/hooks';
import type { DoseTaken, MarkerLog } from '../data/db';
import { backupDue, BACKUP_KEY } from '../data/backup';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, stackChoice, touch } from '../data/settings';
import { formatMorning, loadMorning, type MorningValues } from '../import/morning-store';
import { liveRows } from '../import/pipeline';
import { activeStack, doseWindows, formatDose, limitFlags } from '../stack/active';
import { WINDOWS, type WindowId } from '../stack/windows';
import { readiness, STATUS_TEXT, type Readiness } from '../today/readiness';
import { localDay } from './CheckIn';
import { useStackRows } from './Stack';

function yesterday(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) - 1));
}

async function rowsFor(metric: string): Promise<MarkerLog[]> {
  return liveRows(await personalDb().markerLogs.where('metric').equals(metric).toArray());
}

/** Readiness from the morning rule, with HRV, heart rate and sleep (mockup 1). */
export function ReadinessCard() {
  const [r, setR] = useState<Readiness | null>(null);
  const [m, setM] = useState<MorningValues | null>(null);
  useEffect(() => {
    const day = localDay();
    void Promise.all([rowsFor('hrv_rmssd_night'), rowsFor('hr_night'), loadMorning(personalDb(), day)]).then(([hrv, hr, morning]) => {
      setR(readiness(hrv, hr, day, yesterday(day)));
      setM(morning);
    });
  }, [dataVersion.value]);
  if (!r || !m) return null;
  const st = r.status ? STATUS_TEXT[r.status] : null;
  const sleep = m.values.sleep_score;
  const hours = m.values.sleep_duration;
  const deep = m.values.sleep_deep;
  return (
    <section class="card" data-testid="readiness">
      <div class="row row--plain">
        <span class="readiness">
          {st ? <span class={`pill pill--${r.status === 'green' ? 'ok' : r.status === 'amber' ? 'warn' : 'alert'}`}>{st.tag}</span> : <span class="pill pill--grey">NO VERDICT</span>}
          <b>{st ? st.plan : 'Check in to see today’s plan'}</b>
        </span>
        <a href="#/today/checkin" data-testid="start-checkin">
          {m.exists ? 'Edit check-in' : 'Check-in'}
        </a>
      </div>
      <div class="kpis">
        <div>
          <span class="kpi__label">HRV</span>
          <span class="kpi__value">{r.hrv !== undefined ? `${Math.round(r.hrv)}` : '–'} <small>ms</small></span>
          <span class="kpi__note">{r.hrvOk === undefined ? 'no band yet' : r.hrvOk ? 'in your band' : 'below your band'}</span>
        </div>
        <div>
          <span class="kpi__label">Resting HR</span>
          <span class="kpi__value">{r.hr !== undefined ? `${Math.round(r.hr)}` : '–'} <small>bpm</small></span>
          <span class="kpi__note">{r.hrOk === undefined ? 'no baseline yet' : r.hrOk ? 'under base + 5' : `over base ${Math.round(r.hrBase!)} + 5`}</span>
        </div>
        <div>
          <span class="kpi__label">Sleep</span>
          <span class="kpi__value">{sleep !== undefined ? Math.round(sleep) : '–'} <small>/100</small></span>
          <span class="kpi__note">
            {hours !== undefined ? formatMorning('sleep_duration', hours) : ''}
            {hours !== undefined && deep !== undefined ? ` · deep ${Math.round((100 * deep) / hours)}%` : ''}
          </span>
        </div>
      </div>
      {r.deload && <p class="card card--amber">Two red mornings in a row: consider a deload week.</p>}
      {!st && r.missing.length > 0 && <p class="small">Needs {r.missing.join(' and ')}.</p>}
      {(['soreness', 'joints', 'energy'] as const).some((k) => m.values[k] !== undefined) && (
        <p class="small">
          Soreness {m.values.soreness ?? '–'} · joints {m.values.joints ?? '–'} · energy {m.values.energy ?? '–'} (of 5){m.note ? ` · ${m.note}` : ''}
        </p>
      )}
    </section>
  );
}

/** Dose windows with a checklist for today (mockup 1). */
export function DoseWindows() {
  const p = pack.value;
  const rows = useStackRows();
  const day = localDay();
  const [taken, setTaken] = useState<DoseTaken[]>([]);
  useEffect(() => {
    let live = true;
    void personalDb().doseLog.where('date').equals(day).toArray().then((r) => { if (live) setTaken(r); });
    return () => { live = false; };
  }, [dataVersion.value, day]);
  if (!p) return null;
  const choice = stackChoice.value;
  const plan = doseWindows(activeStack(p, choice, rows, day));
  const isTaken = (id: string, w: WindowId) => taken.some((t) => t.ingredientId === id && t.window === w && t.taken);
  const now = new Date().toTimeString().slice(0, 5);
  const next = WINDOWS.find((w) => (plan.get(w.id) ?? []).some((x) => !isTaken(x.item.ingredient.id, w.id)) && w.time >= now) ?? WINDOWS.find((w) => (plan.get(w.id) ?? []).some((x) => !isTaken(x.item.ingredient.id, w.id)));

  async function toggle(ingredientId: string, window: WindowId) {
    // Show the tick at once; the stored row follows (a re-render before the write lands must not undo the tick).
    const want = !isTaken(ingredientId, window);
    setTaken((t) => [...t.filter((x) => !(x.ingredientId === ingredientId && x.window === window)), { date: day, ingredientId, window, taken: want }]);
    const db = personalDb();
    const existing = await db.doseLog.where('[date+ingredientId+window]').equals([day, ingredientId, window]).first();
    if (existing?.id !== undefined) await db.doseLog.update(existing.id, { taken: want });
    else await db.doseLog.add({ date: day, ingredientId, window, taken: want });
    touch();
  }

  return (
    <section class="card" data-testid="dose-windows">
      <h2>Dose windows</h2>
      <p class="small">
        {choice.mode === 'full' ? 'Full stack' : 'Core stack'} · NSF gate {choice.gate ? 'on' : 'off'} · <a href="#/stack">Stack</a>
      </p>
      {WINDOWS.map((w) => {
        const list = plan.get(w.id) ?? [];
        if (!list.length) return null;
        const done = list.filter((x) => isTaken(x.item.ingredient.id, w.id)).length;
        return (
          <details key={w.id} class="window" open={next?.id === w.id}>
            <summary>
              <span>
                <b>{w.time}</b> {w.label} · {list.length} item{list.length > 1 ? 's' : ''}
              </span>
              <span class={`pill ${done === list.length ? 'pill--ok' : 'pill--grey'}`}>{done === list.length ? 'Done' : `${done} of ${list.length}`}</span>
            </summary>
            <ul class="checklist">
              {list.map((x) => {
                const on = isTaken(x.item.ingredient.id, w.id);
                return (
                  <li key={x.item.ingredient.id}>
                    <label>
                      <input type="checkbox" checked={on} onChange={() => void toggle(x.item.ingredient.id, w.id)} />
                      <span>
                        {x.item.ingredient.name.replace(/\s*\(.*\)$/, '')} <span class="small">{formatDose(x.doseG)}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </section>
  );
}

/** "1 limit flag" chip in the Today header, linking to the Stack builder. */
export function LimitChip() {
  const p = pack.value;
  const rows = useStackRows();
  const diet = useDietNutrients();
  if (!p) return null;
  const n = limitFlags(p, activeStack(p, stackChoice.value, rows, localDay()), diet).filter((f) => f.ratio > 1).length;
  if (!n) return null;
  return (
    <a class="chip chip--alert" href="#/stack" data-testid="limit-chip">
      {n} limit flag{n > 1 ? 's' : ''}
    </a>
  );
}

export function BackupReminder() {
  const [due, setDue] = useState(false);
  useEffect(() => {
    void Promise.all([getSetting<string | null>(BACKUP_KEY, null), personalDb().markerLogs.count(), personalDb().checkIns.count()]).then(([last, a, b]) => setDue(backupDue(last, a + b)));
  }, [dataVersion.value]);
  if (!due) return null;
  return (
    <a class="card card--amber link" href="#/today/data" data-testid="backup-due">
      Back up your data: export a file from Data & backup ›
    </a>
  );
}

/** Today's plan line: the day type from Train, and on a match day the next timed step. */
export function PlanLine() {
  const { week, match, ready } = useTrainSettings();
  const stackRows = useStackRows();
  const p = pack.value;
  if (!ready) return null;
  const today = localDay();
  const t = dayType(today, week, match);
  const upcoming = match && match.date > today && match.date <= addDays(today, 7) ? match : null;
  let line: string;
  let sub = '';
  if (!t) line = 'Set your usual week in Train to see today’s plan';
  else if (t === 'match' && match && p) {
    const steps = matchPlan(p, activeStack(p, stackChoice.value, stackRows, today), match.firstServe);
    const now = new Date();
    const next = nextStep(steps, now.getHours() * 60 + now.getMinutes());
    line = `Match day · first serve ${match.firstServe}`;
    sub = next ? `Next: ${next.time} ${next.title}` : 'Between matches: fluids, salt, carbs; protein after the last one';
  } else line = t === 'match' ? 'Match day' : t === 'training' ? 'Training day' : 'Rest day';
  if (upcoming) sub = `${sub ? `${sub} · ` : ''}Next match ${formatDay(upcoming.date)}, first serve ${upcoming.firstServe}`;
  return (
    <a class="card planline" href={t === 'match' ? '#/train/match' : '#/train'} data-testid="plan-line">
      <b>{line}</b>
      {sub && <span class="small">{sub}</span>}
      <span class="planline__go" aria-hidden="true">›</span>
    </a>
  );
}
