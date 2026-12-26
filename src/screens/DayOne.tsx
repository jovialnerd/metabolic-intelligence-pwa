import { useEffect, useState } from 'preact/hooks';
import { dataVersion } from '../data/settings';
import { profile, ageOn } from '../markers/profile';
import { setup } from '../setup/setup';
import { planOf, type DataHave } from '../setup/polar';
import { capShort, FIRST_BARS, headline } from '../setup/blueprint';
import { DAY_ONE_DAYS } from '../setup/rules';
import { testDays, type TestDays } from '../setup/quicktest-store';
import { setupCapacity } from '../setup/capacity';
import { localDay } from '../ui/day';
import { FD_ICON, FdIcon, Track } from './FirstDays';
import { FirstWeekCard, useWeekFacts } from './FirstWeekCard';
import { coachOnlySetup, firstWeekPrefs } from '../today/first-week-prefs';

/**
 * My Focus in the first week after onboarding (design board 76, 1.10.0-alpha.31): the blueprint, in the words of the
 * welcome screen that fits the main goal, and the quick test that starts the mornings count. From the first reading
 * (or day 2) the blueprint gives way to Your First Week (board 82, 1.10.0-alpha.49); a coach-only setup keeps it.
 */
export function DayOne({ day }: { day: number }) {
  const s = setup.value;
  const [td, setTd] = useState<TestDays | null>(null);
  const plan = planOf(s);
  const coachOnly = coachOnlySetup(s);
  // Edit Today › Your First Week (1.10.0-alpha.66): either card can be switched off for the rest of the week
  const show = firstWeekPrefs.value;
  const week = useWeekFacts(coachOnly ? null : day);
  useEffect(() => {
    if (!s) return;
    let live = true;
    void testDays(plan.test, s.at).then((t) => live && setTd(t));
    return () => { live = false; };
  }, [dataVersion.value, plan.test.id, s?.at]);
  if (!s) return null;
  const has: DataHave[] = s.has ?? [];
  const p = profile.value;
  const exact = ageOn(p, localDay());
  const age = exact !== null && exact >= 0 ? Math.floor(exact) : null;
  const cap = setupCapacity(plan.rule.cap);
  const h = headline(plan, has, age, cap);
  const done = td?.days.length ?? 0;
  const today = td?.days.includes(localDay()) ?? false;
  return (
    <div class="dayone" data-testid="day-one">
      {!show.steps ? null : week && (day > 1 || week.first) ? <FirstWeekCard f={week} /> : (
      <section class="card fcard uxhero" aria-label="Your Blueprint" data-testid="day-one-hero">
        <span class="fcard__head">
          <span class="fcard__title"><FdIcon d={FD_ICON.key} class="icon--sun" />Your Blueprint</span>
          <span class="pill pill--grey">Day {day}</span>
        </span>
        <p class="uxhero__kick">{h.kick}</p>
        <h2>{h.head}</h2>
        <p class="uxhero__how" data-testid="day-one-how">{h.how}</p>
        <span class="chips">
          <span class="chip">{capShort(cap.name)}</span>
          <span class="chip">{plan.test.title}</span>
          <span class="chip">{FIRST_BARS[plan.bars]?.metric ?? ''}</span>
        </span>
        <a class="btn btn--primary btn--block uxcta" href={`#/markers/cap/${cap.id}`} data-testid="day-one-see">See My Capacity ›</a>
      </section>
      )}
      {!coachOnly && show.test && (
        <section class="card fcard" aria-label={plan.test.title} data-testid="day-one-test">
          <span class="fcard__head">
            <span class="fcard__title"><FdIcon d={FD_ICON.clock} class="icon--accent" />{plan.test.title}</span>
            <span class="fcard__more">{plan.test.when}</span>
          </span>
          <span class="small">{plan.test.text}</span>
          <div class="uxdots">
            <span class="small" data-testid="day-one-count">Your first week · {Math.min(done, DAY_ONE_DAYS)} of {DAY_ONE_DAYS} tests. Day pairs line up each morning from day one; a pattern line comes after 14 mornings.</span>
            <Track done={done} of={DAY_ONE_DAYS} label={`${Math.min(done, DAY_ONE_DAYS)} of ${DAY_ONE_DAYS} mornings`} />
          </div>
          {today ? (
            <span class="small" data-testid="day-one-done">Today’s reading is in.</span>
          ) : (
            <a class="btn btn--small btn--soft" href="#/today/checkin" data-testid="day-one-take">{done ? 'Take Today’s Reading ›' : 'Take My First Reading ›'}</a>
          )}
        </section>
      )}
    </div>
  );
}
