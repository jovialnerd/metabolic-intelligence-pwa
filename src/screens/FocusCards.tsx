import { scienceOn } from '../setup/setup';
import { nextWindow } from '../today/dayplan';
import { useDietNutrients } from '../markers/data';
import { pack } from '../data/pack-state';
import { stackChoice } from '../data/settings';
import { activeStack, limitFlags } from '../stack/active';
import { counted, nb, TYPE_NAME, usePlanFor, useTaken } from './DayPlan';
import { localDay } from '../ui/day';
import { useStackRows } from './Stack';
import { ICON, Icon } from './TodayCards';
import { titleCase } from '../ui/title';

export const CLOCK = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2';

/** A card's top line: icon, name and where the card leads. */
export function FocusHead({ icon, tone, title, more }: { icon: string; tone: string; title: string; more?: string }) {
  return (
    <span class="fcard__head">
      <span class="fcard__title">
        <Icon d={icon} size={20} class={tone} />
        {titleCase(title)}
      </span>
      {more && <span class="fcard__more">{more} ›</span>}
    </span>
  );
}

/** A filled dot with a tick (good), an exclamation (watch or act), or a dashed ring (nothing yet). */
export function StatusDot({ tone }: { tone: 'good' | 'watch' | 'act' | 'none' }) {
  if (tone === 'none')
    return (
      <svg class="sdot sdot--none" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3" />
      </svg>
    );
  return (
    <svg class={`sdot sdot--${tone}`} aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" />
      <path d={tone === 'good' ? 'M7.5 12.5l3 3 6-6' : 'M12 7v6M12 16.5v.5'} fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

/** The next dose window of today's plan and the doses ticked so far; opens the Plan tab. */
export function FocusPlan() {
  const today = localDay();
  const { plan, type, firstServe, ready } = usePlanFor(today);
  const [taken] = useTaken(today);
  if (!ready || !plan) return <div class="card fcard fcard--wait fcard--plan" aria-hidden="true" />;
  const isTaken = (id: string, w: string) => taken.some((t) => t.ingredientId === id && t.window === w && t.taken);
  const now = new Date();
  const next = nextWindow(plan, now.getHours() * 60 + now.getMinutes(), (w) => counted(w).every((e) => isTaken(e.id, w.id)));
  const all = plan.windows.flatMap((w) => (w.activity ? [] : counted(w).map((e) => isTaken(e.id, w.id))));
  const got = all.filter(Boolean).length;
  const items = next ? next.entries.filter((e) => e.kind === 'stack').slice(0, 2).map((e) => `${e.name} ${e.dose}`) : [];
  return (
    <a class="card fcard" href="#/plan" data-testid="focus-plan">
      <FocusHead icon={CLOCK} tone="icon--accent" title={`${TYPE_NAME[type]} Day Plan`} more={type === 'match' ? `First serve ${firstServe}` : 'Open'} />
      {next ? (
        <>
          <span class="eyebrow">Next · {next.time}</span>
          <span class="fcard__mid">{next.label}</span>
          {items.length > 0 && <span class="small">{nb(items.join(' · '))}</span>}
        </>
      ) : (
        <span class="fcard__mid">{all.length ? 'Every dose for today is ticked' : 'No doses in today’s plan'}</span>
      )}
      {all.length > 0 && (
        <span class="fcard__progress">
          <span class="bar" aria-hidden="true">
            <span style={{ width: `${Math.round((100 * got) / all.length)}%` }} />
          </span>
          <span class="small" data-testid="focus-doses">{got} of {all.length} doses</span>
        </span>
      )}
    </a>
  );
}

/** Upper-limit flags of the active stack; opens the Stack builder. */
export function FocusFlags() {
  const p = pack.value;
  const rows = useStackRows();
  const diet = useDietNutrients();
  if (!p) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const flags = limitFlags(p, activeStack(p, stackChoice.value, rows, localDay()), diet).filter((f) => f.ratio > 1);
  return (
    <a class="card fcard" href="#/stack/builder" data-testid="focus-flags">
      <FocusHead icon={ICON.shaker} tone="icon--accent" title="Stack Check" more="Stack" />
      <span class="fcard__line">
        <StatusDot tone={flags.length ? 'act' : 'good'} />
        {flags.length ? `${flags.length} over an upper limit: ${flags.map((f) => f.limit.label).join(', ')}` : 'Nothing over an upper limit'}
      </span>
    </a>
  );
}

/** Coach's card (1.10.0-alpha.21): the framework without tracking a person, one tap to each part. */
export function FocusExplore() {
  const rfd = scienceOn.value ? 'RFD' : 'Power';
  return (
    <section class="card fcard" data-testid="focus-explore">
      <FocusHead icon={ICON.chart} tone="icon--accent" title="Explore the Framework" />
      <span class="fcard__line"><a href="#/today/explore" data-testid="focus-explore-open">Explore: the map, the playbooks by profile and the evidence</a></span>
      <span class="fcard__line"><a href="#/library/biology">Library › Biology: the 20 systems</a></span>
      <span class="fcard__line"><a href="#/library/evidence">Library › Evidence map</a></span>
      <span class="fcard__line"><a href="#/train/rfd">Training › {rfd} playbooks</a> · <a href="#/train/match">Match day</a></span>
      <span class="fcard__line"><a href="#/plan">Day-type plans</a></span>
    </section>
  );
}
