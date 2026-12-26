import './morning.css';
import { useEffect, useState } from 'preact/hooks';
import { dataVersion, getSetting } from '../data/settings';
import { ageOn, profile } from '../markers/profile';
import { ACTION_LOG_KEY, type ActionLog } from '../today/action-log';
import { weekLine } from '../today/morning';
import { hasLifestyle } from '../lifestyle/has';
import { nextTimed } from '../today/dayplan';
import { sessionFor } from '../today/plan-store';
import { planOf } from '../setup/polar';
import { setup } from '../setup/setup';
import { weekdayOf } from '../train/plan';
import { localDay } from '../ui/day';
import { usePlanFor } from './DayPlan';
import { Icon, ICON } from './TodayCards';

/** Days on plan this week, for the morning card (board 157; Nova: the week only, no streak). */
export function WeekLine() {
  const [log, setLog] = useState<ActionLog | null>(null);
  const today = localDay();
  useEffect(() => {
    void getSetting<ActionLog>(ACTION_LOG_KEY, {}).then(setLog);
  }, [dataVersion.value]);
  if (!log) return null;
  const age = ageOn(profile.value, today);
  const line = weekLine(log, today, age !== null && age >= 0 && age < 18);
  return line ? (
    <p class="morning__line" data-testid="morning-week">
      <Icon d={ICON.check} size={16} />
      <span>{line}</span>
    </p>
  ) : null;
}

const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * The next thing on the day's clock, for the morning card (boards 157 and 158; 1.10.0-alpha.64): in staging builds
 * the next of Plan › Day's timed rules (board 152), else the next window of the day plan. Nothing once the day's
 * clock has run out.
 */
export function NextStep({ after }: { after: boolean }) {
  const today = localDay();
  const { plan, type, settings, anchors, firstServe, ready } = usePlanFor(today);
  const [timed, setTimed] = useState<{ time: string; title: string; actionId: string | null }[] | null>(hasLifestyle() ? null : []);
  useEffect(() => {
    if (!hasLifestyle() || !ready || !plan) return;
    let live = true;
    void Promise.all([import('../lifestyle/use'), import('../lifestyle/daily')]).then(async ([u, d]) => {
      const s = await u.loadPlaybook();
      if (!live) return;
      if (s.status !== 'ready') return setTimed([]);
      const lunch = plan.windows.find((w) => w.id === 'lunch' || w.merged.includes('lunch'))?.time ?? null;
      const session = type === 'training' ? sessionFor(settings, weekdayOf(today)) : undefined;
      const st = setup.value;
      const rows = d.timedRules(s.pack, s.book, { bed: anchors.bed, wake: anchors.wake, wakeNights: anchors.measured.wakeNights, type, ...(session ? { session } : {}), ...(type === 'match' ? { firstServe } : {}), lunch, sport: st ? planOf(st).sport : null });
      setTimed(rows.filter((r) => r.key !== 'wake').map((r) => ({ time: r.time, title: r.title, actionId: r.actionId })));
    }).catch(() => live && setTimed([]));
    return () => {
      live = false;
    };
  }, [ready, plan, type, anchors.bed, anchors.wake]);
  // on a match day the plan line under it already gives the next window
  if (!ready || !plan || timed === null || type === 'match') return null;
  const now = nowMin();
  const wake = toMin(anchors.wake);
  // the day runs from waking: a bedtime after midnight is still ahead in the evening
  const ahead = (t: string) => ((toMin(t) - wake + 1440) % 1440) >= ((now - wake + 1440) % 1440) - 5;
  const rule = timed.find((r) => ahead(r.time));
  const win = rule ? undefined : nextTimed(plan, now);
  const text = rule ? `${rule.title} · ${rule.time}` : win ? `${win.label} · ${win.time}` : null;
  if (!text) return null;
  return after ? (
    <a class="morning__next" href="#/plan" data-testid="morning-next">
      <Icon d={ICON.clock} size={18} />
      <span><span class="small">Next on your day</span><b>{text}</b></span>
      <span aria-hidden="true">›</span>
    </a>
  ) : (
    <p class="morning__line" data-testid="morning-next">
      <Icon d={ICON.clock} size={16} />
      <span>Next: {text}</span>
    </p>
  );
}
