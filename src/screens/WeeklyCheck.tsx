import './hero.css';
import { useEffect, useState } from 'preact/hooks';
import { personalDb } from '../data/personal';
import { dataVersion, touch } from '../data/settings';
import { commitImport, liveRows, planImport, undoImport } from '../import/pipeline';
import type { ParsedImport } from '../import/types';
import { formatDay } from '../markers/dates';
import { setup } from '../setup/setup';
import { asked, KINDS, levelText, questions, sameWhere3, scoreOf, substantial, WEEKLY_SOURCE, weekStart, type WeeklyKind, type WeeklyRecord } from '../today/weekly';
import { localDay } from '../ui/day';
import './inputs.css';
import { HeadIcon } from '../ui/head-icons';

type Saved = { batchId: number; record: WeeklyRecord; place: string | null; undone: boolean };

/**
 * Today › Weekly health check (design board 107, 1.10.0-alpha.36): four questions about the past 7 days, in plain
 * words after OSTRC-H2 (src/today/weekly.ts). Saved as a check-in of its own, dated the day it is answered.
 */
export function WeeklyCheck() {
  const today = localDay();
  const st = setup.value;
  const sport = !!st && (st.picks[0] === 'athlete' || (st.picks.length === 0 && st.sports.length > 0));
  const Q = questions(sport);
  const [q, setQ] = useState<(number | null)[]>([null, null, null, null]);
  const [kind, setKind] = useState<WeeklyKind | null>(null);
  const [where, setWhere] = useState('');
  const [history, setHistory] = useState<{ date: string; weekly: WeeklyRecord; id?: number }[] | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let live = true;
    void personalDb().checkIns.where('source').equals(WEEKLY_SOURCE).toArray().then((rs) => {
      if (!live) return;
      const xs = liveRows(rs).filter((c) => c.weekly).map((c) => ({ date: c.date, weekly: c.weekly as WeeklyRecord, id: c.id }));
      setHistory(xs);
      // This week's answers, to change them.
      const mine = xs.filter((x) => x.date >= weekStart(today)).sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
      if (mine && !saved) {
        setQ([0, 1, 2, 3].map((i) => mine.weekly.q[i] ?? null));
        setKind((mine.weekly.kind as WeeklyKind | undefined) ?? null);
        setWhere(mine.weekly.where ?? '');
      }
    });
    return () => { live = false; };
  }, [dataVersion.value]);

  const shown = asked(q[0] ?? null);
  const score = scoreOf(q.map((x, i) => (shown.includes(i) ? x : null)));
  const problem = q[0] !== null && q[0] !== 0;
  const set = (i: number, v: number) => setQ((xs) => { const n = xs.slice(); n[i] = n[i] === v ? null : v; if (i === 0 && (v === 0 || v === 3)) { n[1] = n[2] = n[3] = null; } return n; });

  async function save() {
    if (score === null) {
      setMessage(q[0] === null ? 'Answer the first question.' : 'Answer each question shown.');
      return;
    }
    if (problem && !kind) {
      setMessage('Say whether it was an injury, an illness or something else.');
      return;
    }
    const record: WeeklyRecord = {
      q: [0, 1, 2, 3].map((i) => (shown.includes(i) ? q[i] ?? null : null)),
      score,
      ...(problem && kind ? { kind } : {}),
      ...(problem && kind === 'injury' && where.trim() ? { where: where.trim().slice(0, 40) } : {})
    };
    const db = personalDb();
    const parsed: ParsedImport = {
      source: WEEKLY_SOURCE,
      sourceLabel: 'Weekly health check',
      fileName: `Weekly health check ${today} (typed)`,
      rowsRead: 1,
      observations: [],
      sessions: [],
      checkIns: [{ date: today, source: WEEKLY_SOURCE, weekly: record }],
      skipped: [],
      warnings: []
    };
    const plan = await planImport(db, parsed);
    if (plan.addCheckIns.length + plan.held.length === 0) {
      setMessage('Nothing changed: these answers are already saved.');
      return;
    }
    const res = await commitImport(db, plan, new Set(plan.held.map((h) => h.key)), 'form');
    touch();
    const others = (history ?? []).filter((h) => h.date !== today);
    const place = sameWhere3([...others, { date: today, weekly: record, id: Number.MAX_SAFE_INTEGER }]);
    setSaved({ batchId: res.batchId, record, place, undone: false });
    setMessage('');
  }

  const head = (
    <header class="screen-head">
      <h1>Weekly Health Check</h1>
      <p><a href="#/today">Today</a> › the past 7 days · about 1 minute</p>
    </header>
  );

  if (saved) {
    const r = saved.record;
    return (
      <main class="screen">
        {head}
        <section class="card fcard" data-testid="weekly-saved">
          <span class="fcard__head">
            <span class="fcard__title"><HeadIcon f="actions" />{saved.undone ? 'Check Undone' : 'Logged'}</span>
            {!saved.undone && <span class={`pill ${r.score === 0 ? 'pill--ok' : substantial(r.q) ? 'pill--alert' : 'pill--warn'}`} data-testid="weekly-level">{levelText(r)} · {r.score} of 100</span>}
          </span>
          <p class="small">
            {saved.undone
              ? 'The answers saved just now were removed.'
              : r.score === 0
                ? 'No problem this week. See you next Monday.'
                : `${r.kind === 'injury' ? (r.where ? `An injury or pain: ${r.where}.` : 'An injury or pain.') : r.kind === 'illness' ? 'An illness.' : 'A problem.'} It stays in your own log on this phone.`}
          </p>
          {!saved.undone && saved.place && (
            <p class="alertbox" data-testid="weekly-three">
              {saved.place} on 3 weekly checks in a row: please have it checked before loading it. <a href="#/today/talk/weekly">Talk to someone ›</a>
            </p>
          )}
          <div class="actions">
            {!saved.undone && (
              <button class="btn" type="button" onClick={async () => { await undoImport(personalDb(), saved.batchId); touch(); setSaved({ ...saved, undone: true }); }}>
                Undo
              </button>
            )}
            <a class="btn btn--primary" href="#/today">Back to Home ›</a>
          </div>
        </section>
      </main>
    );
  }

  const last = (history ?? []).filter((h) => h.date < weekStart(today)).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <main class="screen">
      {head}
      <section class="card" data-testid="weekly-form">
        {Q.map((qq, i) =>
          shown.includes(i) ? (
            <div class="field" key={i}>
              <span>{i + 1}. {qq.text}</span>
              <div class="opts" role="group" aria-label={qq.text}>
                {qq.options.map((o, k) => (
                  <button key={o} type="button" aria-pressed={q[i] === k} onClick={() => set(i, k)} data-testid={`wq${i + 1}-${k}`}>
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ) : null
        )}
        {problem && (
          <div class="field">
            <span>What was it?</span>
            <div class="symptoms" role="group" aria-label="What was it">
              {KINDS.map((k) => (
                <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(kind === k.id ? null : k.id)} data-testid={`wkind-${k.id}`}>
                  {k.label}
                </button>
              ))}
            </div>
            {kind === 'injury' && (
              <label class="field" style={{ marginTop: '10px' }}>
                <span>Where?</span>
                <input type="text" maxLength={40} placeholder="Left knee, lower back…" value={where} onInput={(e) => setWhere((e.currentTarget as HTMLInputElement).value)} data-testid="wwhere" />
              </label>
            )}
          </div>
        )}
        {score !== null && (
          <p class="small" data-testid="weekly-score">
            This week: <b>{levelText({ q, score })}</b> · {score} of 100.
          </p>
        )}
      </section>
      {message && <p class="small" role="status">{message}</p>}
      <div class="actions">
        <a class="btn" href="#/today">Cancel</a>
        <button type="button" class="btn btn--primary uxcta" onClick={() => void save()} data-testid="weekly-save">Save ›</button>
      </div>
      <p class="small">
        {last ? `Last check: ${formatDay(last.date)}, ${levelText(last.weekly).toLowerCase()}. ` : ''}Questions in plain words, after the OSTRC-H2 health-problem questionnaire (Clarsen 2020), scored as it is: 0 to 100 for the week.
      </p>
    </main>
  );
}
