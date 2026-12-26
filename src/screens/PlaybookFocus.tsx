import './Playbook.css';
import { useEffect, useState } from 'preact/hooks';
import { getSetting } from '../data/settings';
import { priorities } from '../lifestyle/playbook';
import { usePlaybook } from '../lifestyle/use';
import { GUARD_DAY_KEY, guardShown, type GuardDay } from '../today/guard-budget';
import { localDay } from '../ui/day';
import { useDayType, type TodayData } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

/**
 * Today’s Priorities (boards 145 and 155; 1.10.0-alpha.61, fitted to the day in alpha.62): an optional My Focus card,
 * three Playbook actions that fit today, each with its target and your number; the reasons stay in the Playbook. On a
 * rest day the workout-type actions wait, a Recover morning keeps only easy ones, a match comes first, and a guardrail
 * shows first while the card waits. Calm mode hides it (decision 6).
 */
export function TodayPriorities({ data }: { data?: TodayData }) {
  const s = usePlaybook();
  const day = useDayType();
  const today = localDay();
  const [saved, setSaved] = useState<GuardDay | null>(null);
  useEffect(() => {
    void getSetting<GuardDay | null>(GUARD_DAY_KEY, null).then(setSaved);
  }, []);
  if (s.status === 'none' || s.status === 'error' || s.status === 'loading') return null;
  const shown = guardShown.value ?? saved;
  const guard = shown?.day === today ? shown.id : null;
  const recover = data?.b.status === 'recover';
  const label = recover ? 'Recover morning' : day === 'rest' ? 'Rest day' : day === 'match' ? 'Match day' : day === 'training' ? 'Training day' : '';
  return (
    <section class="card fcard" data-testid="focus-priorities">
      <span class="fcard__head">
        <h2 class="fcard__title"><HeadIcon f="actions" />Today’s Priorities</h2>
        <span class="small" data-testid="prio-day">{label}</span>
      </span>
      {s.status === 'safety' ? (
        <p class="small">Answer the six safety questions first. <a href="#/you/safety">Safety check ›</a></p>
      ) : guard ? (
        <p class="small" data-testid="prio-guard">Today’s guardrail comes first, in Three for Today; your priorities wait for today.</p>
      ) : (
        <>
          {priorities(s.book, { type: day, recover }).map((r) => (
            <div class="pbline" key={r.id} data-testid={`prio-${r.id}`}>
              <b><a href={`#/plan/action/${r.id}`}>{r.name}</a></b>
              <span class="small">{[r.target ? `Target: ${r.target}` : null, r.you].filter(Boolean).join(' · ')}</span>
            </div>
          ))}
          <a class="pbmore" href="#/plan/playbook">Why these? Your Playbook ›</a>
        </>
      )}
    </section>
  );
}
