import './Playbook.css';
import { RECOVERY_ACTIONS, recoveryEvidence } from '../lifestyle/daily';
import { usePlaybook } from '../lifestyle/use';
import { GRADES_NOTICE_SHORT } from '../lifestyle/playbook';
import { verdictWord } from '../content/verdicts';

/**
 * Train › Recovery, the daily layer (board 153; lifestyle phase 4, 1.10.0-alpha.62): a protocol's grade, source
 * count and verdict from the lifestyle workbook, the trials' dose, the first safety line, and what your age and safety
 * check say. A gate set off by one of your safety answers says only that the safety check led to it. Staging only.
 */
export function RecoveryGrade({ protocol }: { protocol: string }) {
  const s = usePlaybook();
  const ids = RECOVERY_ACTIONS[protocol];
  if (!ids || s.status === 'loading' || s.status === 'none' || s.status === 'error') return null;
  if (s.status === 'safety') return <p class="small" data-testid={`rec-safety-${protocol}`}>Its grade and safety notes come after the safety check. <a href="#/you/safety">Safety check ›</a></p>;
  return (
    <>
      {ids.map((id) => {
        const e = recoveryEvidence(s.pack, s.book, id);
        if (!e) return null;
        return (
          <div key={id} data-testid={`rec-${protocol}-${id}`}>
            <span class="pbrec">
              {e.grade && <span class={`pbgrade pbgrade--${e.grade}`}>{e.grade}</span>}
              <a class="small" href={`#/plan/action/${id}`}>{[ids.length > 1 ? e.name : null, e.sources ? `${e.sources} sources` : null, e.verdict ? verdictWord(e.verdict).toLowerCase() : null].filter(Boolean).join(' · ')}</a>
            </span>
            {e.dose && <p class="small" data-testid={`rec-dose-${id}`}><b>In the trials</b> · {e.dose}</p>}
            {e.gate ? (
              <span class="pbgate" role="note" data-testid={`rec-gate-${id}`}>
                <b>{e.gate.kind === 'block' ? 'Not now.' : e.gate.kind === 'clinician' ? 'Ask a clinician first.' : 'Adapted for you.'}</b> {e.gate.text}
              </span>
            ) : (
              e.care && <p class="small" data-testid={`rec-care-${id}`}><b>Take care</b> · {e.care}</p>
            )}
          </div>
        );
      })}
      <p class="small pbai" data-testid={`rec-ai-${protocol}`}>{GRADES_NOTICE_SHORT}</p>
    </>
  );
}
