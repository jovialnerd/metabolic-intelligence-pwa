import { useMarkerRows, useSessions } from '../markers/data';
import { liveRows } from '../import/pipeline';
import { useTrainSettings } from './Train';
import { mondayOf } from '../train/plan';
import { defaultReviewMonday } from '../today/review-day';
import { useReview } from '../today/review-store';
import { weekSummary } from '../today/week';
import { localDay } from '../ui/day';
import { ICON, Icon } from './TodayCards';

/** This Week's Momentum (its own chunk since 1.10.0-alpha.40, to keep the start-up bundle in its budget). */
function Progress({ label, done, of }: { label: string; done: number; of: number }) {
  const n = Math.max(of, 1);
  const dots = n <= 10 ? Array.from({ length: n }, (_, i) => i) : [];
  const pct = (i: number) => (n === 1 ? 100 : (i / (n - 1)) * 100);
  return (
    <div class="momentum">
      <div class="momentum__head"><span>{label}</span><b>{done} of {of}</b></div>
      <div class="track" role="img" aria-label={`${label}: ${done} of ${of}`}>
        <span class="track__fill" style={{ width: `${dots.length ? pct(Math.max(Math.min(done, n) - 1, 0)) : (100 * Math.min(done, n)) / n}%` }} />
        {dots.map((i) => <span key={i} class={`track__dot${i < done - 1 || (done >= n && i < n) ? ' is-done' : i === done - 1 ? ' is-last' : ''}`} style={{ left: `${pct(i)}%` }} />)}
      </div>
    </div>
  );
}

/** "This week’s momentum": counts against your own targets, and one win only when the data shows one. */
/** Once the week is marked reviewed, a line says so. */
function ReviewNudge() {
  const today = localDay();
  const mon = defaultReviewMonday(today);
  const { rec, ready } = useReview(mon);
  if (!ready) return null;
  if (rec) return <p class="small reviewed-line" data-testid="week-reviewed"><Icon d="M5 12.5l4.5 4.5L19 7.5" size={16} />{mon === mondayOf(today) ? 'This week' : 'Last week'} is reviewed.</p>;
  // A review that is due is listed in Today › Settings › Warnings and notifications (v1.8).
  return null;
}

/** `focus` (My Focus): the counts and the win, without the encouragement line. */
export function WeekCard({ focus }: { focus?: boolean } = {}) {
  const { recovery, ready } = useTrainSettings();
  const rows = useMarkerRows();
  const sessions = useSessions();
  if (!ready || !rows) return <div class="card fcard fcard--wait fcard--week" aria-hidden="true" />;
  const w = weekSummary(localDay(), liveRows(rows), liveRows(sessions), recovery);
  return (
    <section class="card" aria-labelledby="week-h" data-testid="this-week">
      <div class="card__head">
        <h2 id="week-h">This Week’s Momentum</h2>
        <a href="#/insights" class="headlink" data-testid="review-link">Weekly review ›</a>
      </div>
      {w.recovery.target ? (
        <Progress label="Recovery sessions" done={w.recovery.done} of={w.recovery.target} />
      ) : (
        <div class="momentum__head"><span>Recovery sessions</span><a href="#/train/recovery">Set a target</a></div>
      )}
      <Progress label="Mornings logged" done={w.mornings.done} of={7} />
      <ReviewNudge />
      {w.win && (
        <div class="win" data-testid="win">
          <Icon d={ICON.trophy} size={26} />
          <div>
            <b>{w.win.title}</b>
            <span>{w.win.detail}{w.win.cheer && !focus ? ` ${w.win.cheer}` : ''}</span>
          </div>
        </div>
      )}
    </section>
  );
}
