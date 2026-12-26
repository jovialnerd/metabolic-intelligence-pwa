import { useEffect, useMemo, useState } from 'preact/hooks';
import type { MarkerLog } from '../data/db';
import { pack } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, setSetting } from '../data/settings';
import { isMeasured } from '../markers/categories';
import { useMarkerRows } from '../markers/data';
import { usualDiet } from '../markers/diet';
import { ageOn, profile } from '../markers/profile';
import { metric } from '../metrics/registry';
import { FIRST_BARS } from '../setup/blueprint';
import { planOf } from '../setup/polar';
import { DAY_ONE_DAYS } from '../setup/rules';
import { setup } from '../setup/setup';
import { dayValues, oneSource } from '../today/baseline';
import { todayStep, weekSteps, type WeekFacts } from '../today/first-week';
import { localDay } from '../ui/day';
import { FD_ICON, FdIcon, Track } from './FirstDays';
import './first-week.css';

/** The first week's screens seen (day 2's age comparison, day 7's week), kept so the list can tick them. */
export const FIRST_SEEN_KEY = 'firstweek.seen';

/** Marks a first-week screen seen, once. */
export async function markSeen(k: 'age' | 'week'): Promise<void> {
  const seen = await getSetting<WeekFacts['seen']>(FIRST_SEEN_KEY, {});
  if (seen[k]) return;
  await setSetting(FIRST_SEEN_KEY, { ...seen, [k]: localDay() });
}

const days = (rows: readonly MarkerLog[]) => new Set(rows.map((r) => r.date.slice(0, 10)));

/** What the first week's steps read: your rows, the quick test, the usual diet, the stack and the screens seen. */
export function useWeekFacts(day: number | null): WeekFacts | null {
  const rows = useMarkerRows();
  const [more, setMore] = useState<{ stackSet: boolean; seen: WeekFacts['seen'] } | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const db = personalDb();
      const choice = await getSetting<unknown>('stack.choice', null);
      const stackSet = choice !== null || (await db.stackConfig.count()) > 0 || (await db.doseLog.count()) > 0;
      const seen = await getSetting<WeekFacts['seen']>(FIRST_SEEN_KEY, {});
      if (live) setMore({ stackSet, seen });
    })();
    return () => { live = false; };
  }, [dataVersion.value]);
  const s = setup.value;
  const p = pack.value;
  return useMemo(() => {
    if (day === null || !s || !rows || !more) return null;
    const plan = planOf(s);
    const watch = (s.has ?? []).includes('watch');
    const today = localDay();
    const age = ageOn(profile.value, today);
    const measured = rows.filter(isMeasured);
    const of = (m: string) => measured.filter((r) => r.metric === m);
    // the first reading: a night from the watch or the quick test, whichever came first
    const cands = (watch ? ['hrv_rmssd_night', plan.test.metric] : [plan.test.metric])
      .map((m) => ({ m, at: of(m).reduce((a, r) => (!a || r.date < a ? r.date : a), '') }))
      .filter((x) => x.at && metric(x.m).category !== undefined)
      .sort((a, b) => a.at.localeCompare(b.at));
    const f = cands[0];
    const catId = f ? metric(f.m).category! : null;
    const bars = FIRST_BARS[plan.bars];
    const since = (s.at ?? '').slice(0, 10);
    return {
      day,
      watch,
      youth: age !== null && age >= 0 && age < 18,
      first: f && catId !== null ? { label: metric(f.m).label, catId, catName: p?.categories.find((c) => c.id === catId)?.name ?? `Category ${catId}` } : null,
      bars: bars?.metric ?? 'Your first marker',
      barsHas: !!bars && bars.metrics.some((m) => of(m).length > 0),
      hrvNights: dayValues(oneSource(of('hrv_rmssd_night'))).size,
      checkIns: days(rows.filter((r) => r.metric === 'energy' && r.source === 'self')).size,
      testDays: [...days(of(plan.test.metric))].filter((d) => d >= since).length,
      testTitle: plan.test.title,
      dietSet: usualDiet(rows).basis !== 'none',
      stackSet: more.stackSet,
      seen: more.seen
    };
  }, [day, s, rows, more, p, profile.value]);
}

/** My Focus · Your First Week (board 82): seven small steps, today's highlighted, its action below. */
export function FirstWeekCard({ f }: { f: WeekFacts }) {
  const steps = weekSteps(f);
  const cur = todayStep(steps, f.day);
  return (
    <section class="card fcard uxhero" aria-labelledby="fw-h" data-testid="first-week" data-day={f.day}>
      <span class="fcard__head">
        <h2 class="fcard__title" id="fw-h"><FdIcon d={FD_ICON.calendar} class="icon--accent" />Your First Week</h2>
        <span class="pill pill--ok" data-testid="first-week-day">Day {f.day} of {DAY_ONE_DAYS}</span>
      </span>
      <Track done={f.day} of={DAY_ONE_DAYS} label={`Day ${f.day} of ${DAY_ONE_DAYS}`} />
      <ol class="fweek">
        {steps.map((st) => {
          const isCur = cur?.id === st.id;
          const cls = `fday${st.done ? ' fday--done' : ''}${isCur ? ' fday--today' : ''}`;
          const end = st.done ? `Day ${st.day}` : isCur ? 'Today ›' : st.day <= f.day && st.href ? 'Open ›' : st.day > f.day ? st.mins : 'Waits for nights';
          const body = (
            <>
              <span class="fday__n" aria-hidden="true">{st.done ? '✓' : st.day}</span>
              <span><b>{st.done && <span class="sr-only">Done: </span>}{st.title}</b><span class="small">{st.sub}</span></span>
              <span class={isCur || (st.day <= f.day && st.href && !st.done) ? 'fday__go' : 'fday__end'}>{end}</span>
            </>
          );
          return (
            <li key={st.id} data-testid={`fw-${st.id}`} data-done={st.done ? '1' : '0'}>
              {st.href && (st.done || st.day <= f.day) ? <a class={cls} href={st.href}>{body}</a> : <div class={cls}>{body}</div>}
            </li>
          );
        })}
      </ol>
      {cur && <a class="btn btn--primary btn--block uxcta" href={cur.href!} data-testid="first-week-go">{cur.cta}</a>}
    </section>
  );
}
