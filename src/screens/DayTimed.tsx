import './Playbook.css';
import { timedRules, type TimedRow } from '../lifestyle/daily';
import { usePlaybook } from '../lifestyle/use';
import { GRADES_NOTICE_SHORT } from '../lifestyle/playbook';
import { planOf } from '../setup/polar';
import { setup } from '../setup/setup';
import { sessionFor } from '../today/plan-store';
import { weekdayOf } from '../train/plan';
import { localDay } from '../ui/day';
import { usePlanFor } from './DayPlan';
import { Icon, ICON } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

const ICONS: Record<TimedRow['icon'], string> = {
  sunrays: ICON.sun,
  sun: ICON.sun,
  fork: ICON.bowl,
  bolt: ICON.bolt,
  dumbbell: ICON.pulse,
  moon: ICON.moon,
  trophy: ICON.trophy
};

/**
 * Plan › Day, the daily layer (board 152; lifestyle phase 4, 1.10.0-alpha.62): your bedtime as it applies, then the
 * day's timed rules from the Playbook, each with the workbook's grade. Every time moves with your bedtime: measured
 * (the median of the last 14 nights, at least 7), else Plan's. Staging builds only.
 */
export function DayTimed() {
  const today = localDay();
  const { plan, type, settings, anchors, firstServe, ready } = usePlanFor(today);
  const s = usePlaybook();
  if (!ready || !plan || s.status === 'loading' || s.status === 'none' || s.status === 'error') return null;
  const m = anchors.measured;
  const lunch = plan.windows.find((w) => w.id === 'lunch' || w.merged.includes('lunch'))?.time ?? null;
  const session = type === 'training' ? sessionFor(settings, weekdayOf(today)) : undefined;
  const st = setup.value;
  return (
    <>
      <section class="card fcard" data-testid="day-bedtime">
        <div class="pbline" style="border-top:0">
          <b data-testid="day-bedtime-time">Your bedtime {anchors.bed}</b>
          <span class="small" data-testid="day-bedtime-from">
            {m.bed
              ? `Median of the last ${m.bedNights} nights. Every time below moves with it. With fewer than 7 nights, Plan’s ${anchors.plan.bed}.`
              : `Plan’s bedtime, until there are 7 nights in the last 14. Every time below moves with it.`}
          </span>
        </div>
      </section>
      <section class="card fcard" data-testid="day-timed" aria-labelledby="day-timed-h">
        <span class="fcard__head">
          <h2 class="fcard__title" id="day-timed-h"><HeadIcon f="time" />Your Day, Timed</h2>
          <span class="small">grade</span>
        </span>
        {s.status === 'safety' ? (
          <p class="small">Answer the six safety questions first. <a href="#/you/safety">Safety check ›</a></p>
        ) : (
          <div class="pbtl">
            {timedRules(s.pack, s.book, {
              bed: anchors.bed,
              wake: anchors.wake,
              wakeNights: m.wakeNights,
              type,
              ...(session ? { session } : {}),
              ...(type === 'match' ? { firstServe } : {}),
              lunch,
              sport: st ? planOf(st).sport : null
            }).map((r) => {
              const body = (
                <>
                  <b>{r.title}</b>
                  <span class="small">{r.sub}</span>
                  {r.clinician && <span class="small pbtl__care">{r.clinician}</span>}
                </>
              );
              return (
                <div class="pbtl__row" key={r.key} data-testid={`timed-${r.key}`}>
                  <span class="pbtl__t">{r.time}</span>
                  <span class="pbtl__i"><Icon d={ICONS[r.icon]} size={18} /></span>
                  {r.actionId ? <a class="pbtl__b" href={`#/plan/action/${r.actionId}`}>{body}</a> : <span class="pbtl__b">{body}</span>}
                  {r.grade ? <span class={`pbgrade pbgrade--${r.grade}`} aria-label={`grade ${r.grade}`}>{r.grade}</span> : <span />}
                </div>
              );
            })}
          </div>
        )}
        <p class="small" style="margin:8px 0 0">Your stack’s doses are in the day plan below, at the same bedtime. Tap a row for its Playbook action. {GRADES_NOTICE_SHORT}</p>
      </section>
    </>
  );
}
