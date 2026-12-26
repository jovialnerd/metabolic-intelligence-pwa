import './Playbook.css';
import { categoryThree, ordinal } from '../lifestyle/daily';
import { usePlaybook } from '../lifestyle/use';
import { GRADES_NOTICE_SHORT } from '../lifestyle/playbook';

/**
 * Map › a category, the daily layer (board 154; lifestyle phase 4, 1.10.0-alpha.62): the workbook's three lifestyle
 * actions for this category, with the category's own grade and effect size, your rank, and whether it is adapted or
 * asks for a clinician first. Each opens its Playbook action. Staging builds only.
 */
export function CategoryLifestyle({ cat }: { cat: number }) {
  const s = usePlaybook();
  if (s.status === 'loading' || s.status === 'none' || s.status === 'error') return null;
  return (
    <div data-testid="cat-lifestyle">
      <h3 class="eyebrow">Lifestyle</h3>
      {s.status === 'safety' ? (
        <p class="small">The lifestyle actions for this category come after the safety check. <a href="#/you/safety">Safety check ›</a></p>
      ) : (
        (() => {
          const three = categoryThree(s.pack, s.book, cat);
          if (!three?.length) return <p class="small" data-testid="cat-lifestyle-none">No tested lifestyle benefit for this category in the workbook.</p>;
          return [...three.map((a) => (
            <a class="pbcat" key={a.actionId} href={`#/plan/action/${a.actionId}`} data-testid={`cat-ls-${a.actionId}`}>
              <span class={`pbgrade pbgrade--${a.grade}`}>{a.grade}</span>
              <span>
                <b>{a.name}</b>
                <span class="small">{[`${a.grade} here${a.effect ? `, ${a.effect}` : ''}`, a.rank ? `${ordinal(a.rank)} in your Playbook` : null, a.note].filter(Boolean).join(' · ')}</span>
              </span>
              <span aria-hidden="true">›</span>
            </a>
          )), <p class="small pbai" key="ai" data-testid="cat-lifestyle-ai">{GRADES_NOTICE_SHORT}</p>];
        })()
      )}
    </div>
  );
}
