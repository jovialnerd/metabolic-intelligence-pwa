import { useEffect, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, setSetting, touch } from '../data/settings';
import { loadMorning } from '../import/morning-store';
import { liveRows } from '../import/pipeline';
import { ageOn, profile } from '../markers/profile';
import { adviceFor, emergencyNumber, levelOf, noted, TALK_DONE_KEY, TALK_LEVELS, withJoints, type SymptomLevel } from '../today/symptoms';
import { crisisLine } from '../today/crisis';
import { sameWhere3, WEEKLY_SOURCE, type WeeklyRecord } from '../today/weekly';
import { localDay } from '../ui/day';
import './inputs.css';
import { HeadIcon } from '../ui/head-icons';

interface Found {
  level: SymptomLevel | null;
  what: string;
}

/** What today's check-in noted, or (from #/today/talk/weekly) the same place on three weekly checks in a row. */
async function find(fromWeekly: boolean, today: string): Promise<Found> {
  const db = personalDb();
  if (fromWeekly) {
    const rows = liveRows(await db.checkIns.where('source').equals(WEEKLY_SOURCE).toArray()).filter((c) => c.weekly);
    const where = sameWhere3(rows.map((c) => ({ date: c.date, weekly: c.weekly as WeeklyRecord, id: c.id })));
    return where ? { level: 'check', what: `${where} on 3 weekly checks in a row` } : { level: null, what: '' };
  }
  const m = await loadMorning(db, today);
  const sy = withJoints(m.symptoms, m.values.joints);
  const level = levelOf(m.unwell, sy);
  return { level, what: noted(sy, level ?? undefined) };
}

/**
 * Talk to someone now (design board 113, 1.10.0-alpha.36). It repeats what you reported and names who to talk to; it
 * never names a cause. Sharing a summary with medical staff waits for Share (Phase 6, build D).
 */
export function Talk() {
  const today = localDay();
  const fromWeekly = subparam.value === 'weekly';
  const [found, setFound] = useState<Found | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([find(fromWeekly, today), getSetting<string | null>(TALK_DONE_KEY, null)]).then(([f, d]) => {
      if (!live) return;
      setFound(f);
      setDone(d === today);
    });
    return () => { live = false; };
  }, [dataVersion.value, fromWeekly, today]);
  const back = <p><a href="#/today">Today</a> › {fromWeekly ? 'Weekly health check' : 'Check-in › Feeling unwell'}</p>;
  if (!found) return <main class="screen" aria-busy="true" />;
  if (!found.level || !TALK_LEVELS.includes(found.level)) {
    return (
      <main class="screen">
        <header class="screen-head"><h1>Talk to Someone</h1>{back}</header>
        <section class="card" data-testid="talk-none">
          <p>Nothing noted today that needs a person. If something has changed, update this morning’s check-in.</p>
          <a class="btn btn--small btn--soft" href="#/today/checkin">Open the Check-in ›</a>
        </section>
      </main>
    );
  }
  const age = ageOn(profile.value, today);
  const under18 = age !== null && age >= 0 && age < 18;
  const urgent = found.level === 'now' || found.level === 'head';
  const num = emergencyNumber();
  return (
    <main class="screen">
      <header class="screen-head"><h1>Talk to Someone</h1>{back}</header>
      <section class={`card ${urgent ? 'card--alert' : 'card--amber'}`} role="alert" data-testid="talk-card">
        <span class="eyebrow">{urgent ? 'Talk to someone now' : 'Have it checked'}</span>
        <h2>You noted {found.what}.</h2>
        <p data-testid="talk-advice">{adviceFor(found.level, { under18 })}</p>
        {urgent && (
          <a class="btn btn--alert btn--block" href={`tel:${num}`} data-testid="talk-call">
            Call Emergency Services ({num})
          </a>
        )}
        {done ? (
          <p class="small" data-testid="talk-done">Thank you. Today’s card is put away; this screen stays here if you need it.</p>
        ) : (
          <button
            type="button"
            class="btn btn--block"
            onClick={() => void setSetting(TALK_DONE_KEY, today).then(() => { setDone(true); touch(); })}
            data-testid="talk-spoken"
          >
            I’ve Spoken to Someone
          </button>
        )}
        <a class="btn btn--outline btn--block" href="#/you/share/medical" data-testid="talk-share">Share a Summary With My Medical Staff</a>
      </section>
      <section class="card fcard">
        <span class="fcard__title"><HeadIcon f="move" />Today’s Training</span>
        <p class="small" data-testid="talk-training">{urgent ? 'Cardio Load’s range for today shows rest. Your check-in is saved with today’s date.' : 'Training that loads that area waits until it is checked. Your answers are saved with their date.'}</p>
      </section>
      <section class="card fcard">
        <span class="fcard__title"><HeadIcon f="setup" />This Screen Also Opens For</span>
        <ul class="plain small">
          <li><b>Chest pain or pressure, breathless at rest, dizzy or fainted, a racing or uneven heartbeat:</b> stop and talk to your doctor or medical staff now.</li>
          <li><b>A head knock:</b> if in doubt, sit it out. Get checked within 24 hours.</li>
          <li><b>Pain at rest or at night, joint pain of 4 or more, or the same place on 3 weekly checks:</b> have it checked before loading it.</li>
          <li><b>Weight and energy dropping together, or high stress or short sleep most days for 2 weeks:</b> these show in Values to Watch on Today, with who to talk to. {crisisLine(navigator.language)}</li>
        </ul>
      </section>
      <p class="small">The app repeats what you reported and names who to talk to. It never names a cause.</p>
    </main>
  );
}
