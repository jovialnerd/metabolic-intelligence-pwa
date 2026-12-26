import { MainHead, SubHead } from './MainHead';
import { hasLifestyle } from '../lifestyle/has';
export type PlanPart = 'day' | 'train' | 'stack' | 'playbook';

/** Playbook (board 139, 1.10.0-alpha.61): a fourth section in builds that carry the lifestyle pack (staging). */
/** Home and its six groups (Phase 13, 1.10.0-alpha.70): Plan keeps Day and Training; the Stack is Home › Nutrition's
 * and the Playbook Home › Playbook's, at their old addresses. */
const PARTS: [PlanPart, string, string][] = [
  ['day', 'Day', '#/plan'],
  ['train', 'Training', '#/train']
];

const MOVED_OUT: Partial<Record<PlanPart, { back: string; crumb: string; title: string }>> = {
  stack: { back: '#/today/group/nutrition', crumb: 'Home › Nutrition › Your Stack', title: 'Your Stack' },
  playbook: { back: '#/today/group/playbook', crumb: 'Home › Playbook › Your Playbook', title: 'Your Playbook' }
};

/**
 * Plan (1.10.0-alpha.30, navigation build 1): what to do and take. Day is the day plan that used to be a Today
 * tab; Training and Stack are the Train and Stack screens, at their old addresses. One switch on all three. Since
 * navigation build 2 (1.10.0-alpha.42) the same header as Today: your picture, the title and the bell (boards 97, 108).
 */
export function PlanHead({ current, note }: { current: PlanPart; note?: string }) {
  const out = MOVED_OUT[current];
  if (out && (current !== 'playbook' || hasLifestyle())) {
    return (
      <>
        <SubHead back={out.back} crumb={out.crumb} label={out.crumb.split(' › ')[1]} />
        <h1 class="mainhead__t" data-testid="moved-title">{out.title}</h1>
        {note && <p class="small mainhead__note">{note}</p>}
      </>
    );
  }
  return (
    <>
      <MainHead title="Plan" />
      {note && <p class="small mainhead__note">{note}</p>}
      <nav class="segmented segmented--links planswitch" aria-label="Plan sections" data-testid="plan-switch">
        {PARTS.map(([id, label, href]) => (
          <a key={id} href={href} aria-current={current === id ? 'page' : undefined} data-testid={`plan-${id}`}>
            {label}
          </a>
        ))}
      </nav>
    </>
  );
}
