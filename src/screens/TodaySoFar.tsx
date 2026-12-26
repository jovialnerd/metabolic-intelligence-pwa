import type { Session } from '../data/db';
import { formatDay } from '../markers/dates';
import { useSessionsHr } from '../markers/data';
import { nextTimed } from '../today/dayplan';
import { endOf, minutesIn, type Evening } from '../today/evening';
import { STATUS_WORD } from '../today/status';
import { levelOf, REST_RANGE } from '../today/symptoms';
import { complete, HR_SETTINGS_HREF, rangeText, todayRange, vsRange } from '../train/cardio';
import { ratingOf } from '../train/effort';
import { useEffortLogs } from '../train/effort-logs';
import { addDays, dayType, firstServeOn, matchDaysFrom } from '../train/plan';
import { durationText, sportName } from '../train/workouts';
import { localDay } from '../ui/day';
import { titleCase } from '../ui/title';
import { usePlanFor } from './DayPlan';
import { useMinute } from './evening-hook';
import { useTrainSettings } from './Train';
import type { TodayData } from './TodayCards';
import './today-so-far.css';

const SHORT_DAY = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const hm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const VS: Record<'below' | 'in' | 'above', string> = { below: 'below today’s range', in: 'in today’s range', above: 'above today’s range' };

/**
 * Today So Far (design board 116, 1.10.0-alpha.41): the top of My Focus once the day's main workout has ended, or from
 * 18:00. What you did against this morning's range, tonight's next step of the day plan and lights out, and tomorrow.
 * The morning briefing stays on the Briefing tab; this morning's status is kept as a line.
 */
export function TodaySoFar({ data, ev }: { data: TodayData; ev: Evening<Session> }) {
  const today = localDay();
  const now = useMinute();
  const sh = useSessionsHr();
  const logs = useEffortLogs();
  const train = useTrainSettings();
  const { plan, type, settings, ready } = usePlanFor(today);
  if (!sh || !logs || !train.ready || !ready) return <div class="card fcard fcard--wait" aria-busy="true" />;
  const b = data.b;
  const unwell = levelOf(data.m.unwell, data.m.symptoms);
  const live = sh.sessions.filter((s) => !s.removed);
  const range = todayRange(live, today, { status: b.status ?? null, rest: !!unwell && REST_RANGE.includes(unwell), easy: unwell === 'easy' });
  const waitIds = new Set(sh.waiting.map((s) => s.id));
  // The ended workouts with their loads, as every screen reads them.
  const done = ev.done.map((x) => live.find((s) => s.id === x.id) ?? x);
  const afterMatch = type === 'match' && ev.reason === 'session';
  const chip = type === 'match' ? (afterMatch ? 'Match day · after the match' : 'Match day') : type === 'training' ? 'Training day' : type === 'rest' ? 'Rest day' : '';
  const next = plan ? nextTimed(plan, now.getHours() * 60 + now.getMinutes()) : undefined;
  const items = next?.entries.filter((e) => e.kind === 'stack').length ?? 0;
  const tomorrow = addDays(today, 1);
  const tType = dayType(tomorrow, train);
  const upcoming = matchDaysFrom(tomorrow, train, 14)[0] ?? null;
  const tLine = tType === 'match' ? `Match day, first serve ${firstServeOn(tomorrow, train.matches)}` : tType === 'training' ? 'Training day' : tType === 'rest' ? 'Rest day' : 'Not set in your week';
  return (
    <section class="card fcard brief brief--evening" data-testid="today-so-far" aria-labelledby="tsf-h">
      <span class="eyebrow" data-testid="tsf-eyebrow">Today so far · {SHORT_DAY(today)}{chip ? ` · ${chip}` : ''}</span>
      <h2 class="brief__w" id="tsf-h">Today So Far</h2>
      {done.length ? (
        <ul class="tsf" data-testid="tsf-done">
          {done.map((s) => {
            const min = minutesIn(s);
            const rated = !!ratingOf(s, logs);
            return (
              <li key={s.id} data-testid={`tsf-session-${s.id}`}>
                <b>{titleCase(sportName(s.kind))}</b>
                <span class="small">{hm(Date.parse(s.start))}–{hm(endOf(s))}{min ? ` · ${durationText(Math.round(min))}` : ''}</span>
                {s.load !== undefined ? (
                  <span data-testid={`tsf-load-${s.id}`}>Cardio Load <b>{Math.round(s.load)}</b>{range ? ` · ${VS[vsRange(s.load, range)]} (${rangeText(range)})` : ''}</span>
                ) : waitIds.has(s.id) && !complete(sh.hr) ? (
                  <a href={HR_SETTINGS_HREF} data-testid={`tsf-wait-${s.id}`}>Cardio Load waits for your heart-rate settings ›</a>
                ) : null}
                {!rated && <a href={`#/train/workout/${s.id}`} data-testid={`tsf-rate-${s.id}`}>How hard was it? Rate it ›</a>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p class="small" data-testid="tsf-none">No workout logged today.</p>
      )}
      <div class="tsf__k" data-testid="tsf-tonight">
        <span class="eyebrow">Tonight</span>
        {next ? (
          <a href="#/plan" data-testid="tsf-next">Next: {next.time} {next.label}{items ? ` · ${items} item${items > 1 ? 's' : ''}` : ''} ›</a>
        ) : (
          <span class="small">Nothing left on today’s plan.</span>
        )}
        <span data-testid="tsf-bed">Lights out by {settings.anchors.bed}</span>
      </div>
      <div class="tsf__k" data-testid="tsf-tomorrow">
        <span class="eyebrow">Tomorrow</span>
        <span>{tLine}</span>
        {upcoming && upcoming.date !== tomorrow && <span class="small">Next match {formatDay(upcoming.date)}, first serve {upcoming.firstServe}</span>}
      </div>
      <div class="brief__foot">
        <span data-testid="tsf-morning">{b.status ? `This morning: ${STATUS_WORD[b.status]}` : 'No check-in this morning'}</span>
        <span><a href="#/today/readiness" data-testid="tsf-briefing">Morning briefing ›</a></span>
      </div>
    </section>
  );
}
