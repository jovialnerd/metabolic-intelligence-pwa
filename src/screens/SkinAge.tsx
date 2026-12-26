import { useEffect, useState } from 'preact/hooks';
import type { MarkerLog } from '../data/db';
import { personalDb } from '../data/personal';
import { touch } from '../data/settings';
import { commitImport, planImport, undoImport } from '../import/pipeline';
import type { ParsedImport } from '../import/types';
import { ageOn as wholeYears } from '../lifestyle/inputs';
import { useMarkerRows, useProfile } from '../markers/data';
import { formatDay } from '../markers/dates';
import type { Profile } from '../markers/profile';
import { daysBetween } from '../markers/dates';
import { loadSignals, type SignalsState } from '../signals/load';
import type { SignalsPack } from '../signals/types';
import { readingParts } from '../markers/reading';
import { averageOf, bandFor, changeLine, SKIN_METRIC, skinMeaning, skinWord, usualFor, usualText, type SkinWord } from '../signals/view';
import { HeadIcon } from '../ui/head-icons';
import { localDay } from '../ui/day';
import { SubHead } from './MainHead';
import './skinage.css';

/**
 * The skin AGE reading (Phase 16, boards 177–178; Nova, 24–25 December; 1.10.0-alpha.75): entered from an AGE Reader
 * as three readings, rated as the workbook rates it, shown in Home › Body and on the Glycation Map's stage 4. Every
 * build. It never changes the Playbook's ranking. Separate from the selfie Skin check.
 */

export function useSignals(): SignalsState | null {
  const [s, setS] = useState<SignalsState | null>(null);
  useEffect(() => {
    let live = true;
    void loadSignals().then((x) => live && setS(x));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** Whole years on a day, as the Playbook counts them. */
/** A reading as Markers › Values writes it: two decimals at most, no trailing zero (2.5, 2.47). */
const au = (v: number) => readingParts(SKIN_METRIC, v).value;

export function yearsOn(p: Profile | null, day: string): number | null {
  if (!p) return null;
  if (p.birthDate) return wholeYears(p.birthDate, day);
  if (p.ageAt) return Math.floor(p.ageAt.age + daysBetween(p.ageAt.on, day) / 365.25);
  return null;
}

/** Stored readings, oldest first. */
export function skinRows(rows: MarkerLog[] | null): MarkerLog[] {
  return (rows ?? []).filter((r) => r.metric === SKIN_METRIC && !r.removed).sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0));
}

function SkinIcon() {
  return (
    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11zM9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" />
    </svg>
  );
}

const DOT: Record<SkinWord, string> = { 'Usual for age': 'good', 'Below usual': 'good', 'Above usual': 'watch', 'Well above usual': 'watch', 'Track only': 'none' };
const day10 = (d: string) => d.slice(0, 10);

/** A reading, the usual range for your age as a bar, earlier readings and the change (boards 177, screen 2). */
/** `stage`: on the Glycation Map, the head shows stage 4's word (Watch or Good, as the workbook), the reading its own. */
export function SkinReading({ sp, rows, profile, stage }: { sp: SignalsPack; rows: MarkerLog[]; profile: Profile | null; stage?: 'Good' | 'Watch' | 'Track only' | 'No data' }) {
  const last = rows[rows.length - 1];
  if (!last) {
    return (
      <section class="card fcard sk-card" data-testid="skin-reading" aria-labelledby="sk-h">
        <span class="fcard__head"><h2 class="fcard__title" id="sk-h"><SkinIcon />Your skin reading</h2></span>
        <p class="small" data-testid="skin-none">No reading yet. An AGE Reader on the inner forearm gives one in a few seconds; enter the three readings it shows.</p>
        <a class="btn btn--small" href="#/markers/skinage" data-testid="skin-new">New reading</a>
      </section>
    );
  }
  const age = yearsOn(profile, day10(last.date));
  const w = skinWord(sp, last.value, age);
  const u = usualFor(sp, age);
  const x = (a: number) => `${Math.max(0, Math.min(100, (100 * (a - 1)) / 2.4))}%`;
  const meaning = skinMeaning(w);
  const prev = rows[rows.length - 2];
  return (
    <section class="card fcard sk-card" data-testid="skin-reading" aria-labelledby="sk-h">
      <span class="fcard__head">
        <h2 class="fcard__title" id="sk-h"><SkinIcon />Your skin reading</h2>
        {stage ? (
          <span class="sk-word" data-testid="gm-stage-word" data-word={stage}><i class={`sk-dot--${stage === 'Watch' ? 'watch' : stage === 'Good' ? 'good' : 'none'}`} aria-hidden="true" />{stage}</span>
        ) : (
          <span class="sk-word" data-testid="skin-word" data-word={w}><i class={`sk-dot--${DOT[w]}`} aria-hidden="true" />{w}</span>
        )}
      </span>
      <span class="sk-big"><b data-testid="skin-value">{au(last.value)}</b><span>AU · {formatDay(day10(last.date))}{stage ? <> · <span data-testid="skin-word" data-word={w}>{w.toLowerCase()}</span></> : ''}</span></span>
      {u && (
        <span class="sk-band" role="img" aria-label={`Usual for your age ${u.lo.toFixed(2)} to ${u.hi.toFixed(2)} AU; yours ${au(last.value)} AU`}>
          <span class="sk-rail" />
          <span class="sk-usual" style={{ left: x(u.lo), width: `${(100 * (u.hi - u.lo)) / 2.4}%` }} />
          <span class="sk-you" style={{ left: x(last.value) }} />
          {[1, 1.5, 2, 2.5, 3].map((t) => <span key={t} class="sk-tick" style={{ left: x(t) }}>{t.toFixed(1)}</span>)}
        </span>
      )}
      <span class="small sk-usualtext" data-testid="skin-usual">
        {age === null ? 'Enter your birth date to compare with your age.' : u ? `Usual at ${age}: ${usualText(sp, age)}, healthy Dutch adults who never smoked` : usualText(sp, age)}
      </span>
      {meaning && <p class="sk-meaning" data-testid="skin-meaning">{meaning}</p>}
      {last.conditions && <p class="small" data-testid="skin-marked">Taken without: {last.conditions}.</p>}
      {rows.length > 1 && (
        <span class="sk-hist" data-testid="skin-history">
          {rows.slice(-5).reverse().map((r) => (
            <span key={r.id ?? r.date} class="sk-hrow"><span>{formatDay(day10(r.date))}</span><b>{au(r.value)} <small>AU</small></b><i>{skinWord(sp, r.value, yearsOn(profile, day10(r.date)))}</i></span>
          ))}
        </span>
      )}
      <span class="small sk-note" data-testid="skin-change">
        {prev ? `${changeLine(prev.value, last.value)} ` : ''}At most once a year; a trend needs three or more yearly readings.
      </span>
      <a class="btn btn--small btn--ghost" href="#/markers/skinage" data-testid="skin-new">New reading</a>
    </section>
  );
}

/** About this reading (board 177, screen 3): the workbook's lines, folded, without "What it predicts"; your age band. */
export function SkinAbout({ sp, age }: { sp: SignalsPack; age: number | null }) {
  const b = age === null ? null : bandFor(sp, age);
  return (
    <>
      <section class="card fcard sk-card" data-testid="skin-about" aria-labelledby="ska-h">
        <span class="fcard__head"><h2 class="fcard__title" id="ska-h"><HeadIcon f="evidence" />About this reading</h2></span>
        {sp.skin.guide.map((g) => (
          <details key={g.label} class="sk-acc" open={g.label === 'What it is'}>
            <summary>{g.label}</summary>
            <p>{g.text}</p>
          </details>
        ))}
      </section>
      {b && (
        <section class="card fcard sk-card" data-testid="skin-band" aria-labelledby="skb-h">
          <span class="fcard__head"><h2 class="fcard__title" id="skb-h"><HeadIcon f="evidence" />Your age band</h2><span class="small">{b.from}–{b.to}</span></span>
          <span class="small">{b.source}</span>
          {b.n !== null && b.mean !== null && <span class="small">{b.n.toLocaleString('en')} people · mean {b.mean} AU, spread {b.sd} AU. {b.use}</span>}
          {b.n === null && <span class="small">{b.use}</span>}
        </section>
      )}
    </>
  );
}

/** Home › Body's card (Nova, 25 December: "Staging and production too"). Opens the reading's page. */
export function SkinAgeCard() {
  const s = useSignals();
  const rows = skinRows(useMarkerRows());
  const profile = useProfile();
  if (s?.status !== 'ready') return <div class="card fcard fcard--wait" aria-busy="true" />;
  const last = rows[rows.length - 1];
  const w = last ? skinWord(s.pack, last.value, yearsOn(profile, day10(last.date))) : null;
  return (
    <a class="card fcard sk-card sk-link" href="#/today/skinage" data-testid="skinage-card">
      <span class="fcard__head"><span class="fcard__title"><SkinIcon />Skin AGE Reading</span><span aria-hidden="true">›</span></span>
      {last && w ? (
        <span class="sk-big"><b>{au(last.value)}</b><span>AU · {formatDay(day10(last.date))} · {w.toLowerCase()}</span></span>
      ) : (
        <span class="small">No reading yet. From an AGE Reader on the inner forearm, once a year at most.</span>
      )}
    </a>
  );
}

/** The reading's page (#/today/skinage), from Home › Body. */
export function SkinAgePage() {
  const s = useSignals();
  const rows = skinRows(useMarkerRows());
  const profile = useProfile();
  return (
    <main class="screen screen--today group" data-testid="skinage-page" aria-busy={s?.status !== 'ready'}>
      <SubHead back="#/today/group/body" crumb="Home › Body" label="Body" />
      <h1 class="group__t">Skin AGE Reading</h1>
      <p class="small group__note">From an AGE Reader on the inner forearm. Separate from the selfie Skin check.</p>
      {s?.status === 'error' && <p class="small" role="alert">{s.message}</p>}
      {s?.status === 'ready' && (
        <>
          <SkinReading sp={s.pack} rows={rows} profile={profile} />
          <SkinAbout sp={s.pack} age={yearsOn(profile, localDay())} />
        </>
      )}
    </main>
  );
}

const BEFORE = [
  'Same device model, same inner forearm, same season as last time',
  'No cream or lotion on that arm for two days; no sunscreen for four, no self-tan for two weeks',
  'No hot bath or cold water just before; rest at room temperature',
  'No rich, browned meal in the four hours before',
  'Not during an acute illness'
] as const;
const SHORT = ['the same device, arm and season', 'no cream, sunscreen or self-tan', 'resting at room temperature', 'no browned meal in four hours', 'not during an acute illness'];

/** "2,4" typed with a decimal comma counts as 2.4. */
const typed = (s: string) => {
  const t = s.trim().replace(/^(\d+),(\d+)$/, '$1.$2');
  return t === '' ? NaN : Number(t);
};

/** Add › Skin AGE reading (#/markers/skinage; board 177, screen 1). */
export function SkinAgeEntry() {
  const [date, setDate] = useState(localDay());
  const [reads, setReads] = useState(['', '', '']);
  const [arm, setArm] = useState<'Left' | 'Right'>('Left');
  const [held, setHeld] = useState<boolean[]>(BEFORE.map(() => false));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ batchId: number; undone: boolean } | null>(null);
  const nums = reads.map(typed);
  const avg = averageOf(nums.filter((n) => Number.isFinite(n)));

  async function save() {
    setError('');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Enter the date of the reading.');
    if (reads.some((r) => r.trim() !== '' && !Number.isFinite(typed(r)))) return setError('Not a number: use digits and a dot for decimals.');
    if (avg === null) return setError('Enter at least one reading.');
    if (avg < 0.5 || avg > 8) return setError('An AGE Reader shows 0.5 to 8 AU. Check the number.');
    const missing = SHORT.filter((_, k) => !held[k]);
    const parsed: ParsedImport = {
      source: 'skinage', sourceLabel: 'Skin AGE reading (typed)', fileName: `Skin AGE reading, ${formatDay(date)}`, rowsRead: 1, sessions: [], skipped: [], warnings: [],
      observations: [{
        metric: SKIN_METRIC, date, value: avg, unit: 'AU', originalValue: `${nums.filter((n) => Number.isFinite(n)).join(' / ')} · ${arm.toLowerCase()} inner forearm`, originalUnit: 'AU',
        source: 'skinage', tier: 'S', ...(missing.length ? { conditions: missing.join('; ') } : {})
      }]
    };
    const db = personalDb();
    const plan = await planImport(db, parsed);
    const r = await commitImport(db, plan, new Set(plan.held.map((h) => h.key)), 'form');
    touch();
    setSaved({ batchId: r.batchId, undone: false });
  }

  return (
    <main class="screen screen--today group" data-testid="skinage-entry">
      <SubHead back="#/markers/inputs" crumb="Add › Skin AGE reading" label="Add" />
      <h1 class="group__t">Skin AGE Reading</h1>
      <p class="small group__note">From an AGE Reader on the inner forearm. Take three readings and enter each; the average is kept.</p>
      {saved ? (
        <section class="card card--tint" role="status" data-testid="skin-saved">
          <b>{saved.undone ? 'Undone.' : `Saved: ${avg === null ? '' : au(avg)} AU on ${formatDay(date)}.`}</b>
          <div class="actions">
            {!saved.undone && <button type="button" class="btn" onClick={async () => { await undoImport(personalDb(), saved.batchId); touch(); setSaved({ ...saved, undone: true }); }}>Undo</button>}
            <a class="btn btn--primary" href="#/today/skinage">See the reading</a>
          </div>
        </section>
      ) : (
        <>
          <section class="card fcard sk-card">
            <label class="sk-field">Date<input type="date" value={date} max={localDay()} onInput={(e) => setDate(e.currentTarget.value)} data-testid="skin-date" /></label>
            <fieldset class="sk-field sk-three">
              <legend>Three readings (AU)</legend>
              {reads.map((r, k) => (
                <input key={k} inputMode="decimal" aria-label={`Reading ${k + 1}`} value={r} onInput={(e) => setReads(reads.map((x, j) => (j === k ? e.currentTarget.value : x)))} data-testid={`skin-read-${k + 1}`} />
              ))}
            </fieldset>
            <span class="sk-avg"><span>Average</span><b data-testid="skin-avg">{avg === null ? '—' : au(avg)} <small>AU</small></b></span>
            <label class="sk-field">Arm
              <select value={arm} onChange={(e) => setArm(e.currentTarget.value as 'Left' | 'Right')} data-testid="skin-arm">
                <option value="Left">Left inner forearm</option>
                <option value="Right">Right inner forearm</option>
              </select>
            </label>
          </section>
          <section class="card fcard sk-card" aria-labelledby="skc-h">
            <span class="fcard__head"><h2 class="fcard__title" id="skc-h"><HeadIcon f="actions" />Before a reading</h2></span>
            {BEFORE.map((b, k) => (
              <label key={b} class="sk-check"><input type="checkbox" checked={held[k]} onChange={(e) => setHeld(held.map((x, j) => (j === k ? e.currentTarget.checked : x)))} data-testid={`skin-held-${k + 1}`} />{b}</label>
            ))}
            <span class="small">Tick what held; a reading taken otherwise is kept and marked.</span>
          </section>
          {error && <p class="small alertbox" role="alert" data-testid="skin-error">{error}</p>}
          <button type="button" class="btn btn--primary sk-save" onClick={() => void save()} data-testid="skin-save">Save reading</button>
        </>
      )}
    </main>
  );
}
