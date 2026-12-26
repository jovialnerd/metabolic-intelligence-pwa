import { addDays, mondayOf } from '../train/plan';
import { FAMILY_LABEL } from '../today/action-log';
import { dayValues } from '../today/baseline';
import { briefingOn } from '../today/history';
import { labPanel, monthStory, type LabLine } from '../today/month';
import { formatDay } from '../markers/dates';
import { localDay } from '../ui/day';
import { ageOn, profile } from '../markers/profile';
import { sleepByMorning, useHistory } from './history-data';
import { MonthMotion } from './Motion';
import './phase6d.css';
import { HeadIcon } from '../ui/head-icons';

/** Today › Month: the month in motion from Health Connect (board 119, 1.10.0-alpha.50), then the month's story (board 111). */
export function MonthTab() {
  return (
    <>
      <MonthMotion />
      <MonthStory />
    </>
  );
}

/** Four weeks of actions beside what moved, and labs (Phase 6, build D, 1.10.0-alpha.39; board 111). */
function MonthStory() {
  const h = useHistory();
  const today = localDay();
  if (!h) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const mon = mondayOf(today);
  const age = ageOn(profile.value, today);
  const youth = age !== null && age >= 0 && age < 18;
  const firstEnd = addDays(mon, -15);
  const story = monthStory(
    h.log,
    mon,
    today,
    { first: briefingOn(h.parts, firstEnd < today ? firstEnd : today), now: briefingOn(h.parts, today, { checkIns: h.checkIns }) },
    dayValues(h.rows.filter((r) => r.metric === 'energy' && r.source === 'self')),
    sleepByMorning(h.rows),
    youth
  );
  const panel = labPanel(h.rows, h.log, today);
  const rows: [string, number[]][] = [['Days on plan', story.weeks.map((w) => w.plan)], ...story.fams.map((f): [string, number[]] => [FAMILY_LABEL[f], story.weeks.map((w) => w.fams[f] ?? 0)])];
  return (
    <>
      <section class="card fcard" data-testid="month-story">
        <span class="eyebrow">{story.label}</span>
        <h2 class="pay__h" data-testid="month-headline">{story.headline}</h2>
        <span class="chips">{story.pills.map((p) => <span key={p} class="pill pill--grey">{p}</span>)}</span>
      </section>
      <section class="card fcard" data-testid="month-actions">
        <span class="fcard__head"><h2 class="fcard__title"><HeadIcon f="actions" />Actions, Week by Week</h2><span class="small">days of 7</span></span>
        <div class="d6bars">
          {rows.map(([l, vs]) => (
            <div key={l} class="d6bar">
              <span>{l}</span>
              <span class="d6bar__wk" role="img" aria-label={`${l}: ${vs.join(', ')} days in the four weeks, oldest first.`}>
                {vs.map((v, i) => <i key={i} style={`opacity:${(0.25 + (v / 7) * 0.75).toFixed(2)}`} />)}
              </span>
              <b>{vs[0]} → {vs[vs.length - 1]}</b>
            </div>
          ))}
        </div>
      </section>
      <section class="card fcard" data-testid="month-labs">
        <span class="fcard__head"><h2 class="fcard__title"><HeadIcon f="blood" />Labs Beside Actions</h2>{panel && <span class="small">Panel of {formatDay(panel.date)}</span>}</span>
        {panel ? (
          <>
            {panel.lines.map((l) => <Lab key={l.metric} l={l} />)}
            {panel.lines.some((l) => l.state === 'below' || l.state === 'above') && (
              <div class="btnrow"><a class="btn btn--small btn--soft" href="#/you/share/medical" data-testid="month-share">Share With My Staff ›</a></div>
            )}
            <p class="small">The app shows the lab’s own range and never starts a supplement from a value.</p>
          </>
        ) : (
          <>
            <p class="small">Add a lab panel and it lines up here, beside four weeks of actions, with the lab’s own ranges.</p>
            <a class="btn btn--small btn--soft" href="#/markers/lab" data-testid="month-add-lab">Add a Lab Panel ›</a>
          </>
        )}
      </section>
      <p class="small">A wellness summary from your own data, not a medical record.</p>
    </>
  );
}

function Lab({ l }: { l: LabLine }) {
  const show = l.lo !== undefined || l.hi !== undefined;
  const lo = l.lo ?? 0, hi = l.hi ?? l.lo! * 2;
  const min = Math.min(0, l.v), max = Math.max(hi * 1.05, l.v * 1.05, lo + 1);
  const pct = (v: number) => (((v - min) / (max - min)) * 100).toFixed(1);
  return (
    <div class="lab" data-testid={`lab-${l.metric}`} data-state={l.state}>
      <b>{l.label}</b>
      <span class="lab__v">{l.value}</span>
      {show && (
        <span class="rng" aria-hidden="true">
          <b style={`left:${pct(lo)}%;width:${(Number(pct(hi)) - Number(pct(lo))).toFixed(1)}%`} />
          <i style={`left:${pct(l.v)}%`} />
        </span>
      )}
      <span class="small">{l.text}</span>
    </div>
  );
}
