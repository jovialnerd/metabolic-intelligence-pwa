import { TIER_LONG, type NextBest } from '../health/next-best';
import { useNextBest, type NextView } from '../health/use-next-best';
import { TIER_WORD } from '../markers/families';
import { MEASURABLE, SPECIALTY, UNMEASURED } from '../markers/systems';
import { setupDay } from '../setup/rules';
import { setup } from '../setup/setup';
import { coachOnlySetup, firstWeekPrefs } from '../today/first-week-prefs';
import { localDay } from '../ui/day';
import { Icon, ICON } from './TodayCards';
import './first-week.css';

/**
 * Do Next (design board 93, 1.10.0-alpha.49): your next best reading on Today, the one Map › your capacity leads with.
 * Before anything behind the capacity is measured it is the quick test, as the Map's first node says; in the first
 * week that is already the first-week card's step, so the card stays out of the way.
 */
const ALL = [...MEASURABLE, ...SPECIALTY, ...UNMEASURED];
const sysName = (id: string) => (ALL.find((x) => x.id === id)?.name ?? id).replace(/\s*\(.*\)$/, '');

/** One line on why: what it measures, what it takes, and whether published values by age exist. */
export function nextWhy(n: NextBest, nb: Pick<NextView, 'short' | 'hasWatch'>): string {
  const what = n.via ? `Feeds ${nb.short} through ${sysName(n.via)}` : `Measures ${nb.short} directly`;
  const how = n.device ? (nb.hasWatch ? 'your watch or strap can measure it' : 'needs a watch, chest strap or meter') : TIER_LONG[n.tier].toLowerCase();
  return `${what} · ${how}${n.ref ? ' · published values for your age' : ''}.`;
}

export function DoNextCard() {
  const nb = useNextBest();
  if (nb === undefined) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  if (nb === null) return null;
  if (nb.firstNode) {
    // in the first week the test card asks for it, unless Edit Today switched that card off (1.10.0-alpha.66)
    if (setupDay(setup.value, localDay()) !== null && firstWeekPrefs.value.test && !coachOnlySetup(setup.value)) return null;
    return (
      <section class="card fcard" aria-labelledby="dn-h" data-testid="do-next" data-next="first-node">
        <span class="fcard__head">
          <h2 class="fcard__title" id="dn-h"><Icon d={ICON.spark} size={20} class="icon--accent" />Do Next</h2>
          <span class="ftier ftier--F">{TIER_WORD.F}</span>
        </span>
        <h3 class="fnext__name" data-testid="do-next-name">{nb.test.title}</h3>
        <p class="small">{nb.test.text} It lights your first node on the Map.</p>
        <a class="btn btn--primary btn--block" href="#/today/checkin" data-testid="do-next-go">Take My First Reading ›</a>
      </section>
    );
  }
  const n = nb.list[0];
  if (!n) {
    return (
      <section class="card fcard" aria-labelledby="dn-h" data-testid="do-next" data-next="none">
        <h2 class="fcard__title" id="dn-h"><Icon d={ICON.spark} size={20} class="icon--accent" />Do Next</h2>
        <p class="small">Every reading behind {nb.short} that the app records is in. Keep them fresh: Map › {nb.short} says when each is due.</p>
        <a class="headlink" href={`#/markers/cap/${nb.capId}`}>Map › {nb.short} ›</a>
      </section>
    );
  }
  return (
    <section class="card fcard" aria-labelledby="dn-h" data-testid="do-next" data-next={n.metric}>
      <span class="fcard__head">
        <h2 class="fcard__title" id="dn-h"><Icon d={ICON.spark} size={20} class="icon--accent" />Do Next</h2>
        <span class={`ftier ftier--${n.tier}`}>{TIER_WORD[n.tier]}</span>
      </span>
      <h3 class="fnext__name" data-testid="do-next-name">{n.name}</h3>
      <p class="small">{n.cat} · {n.catName} → {nb.short}</p>
      <p class="small" data-testid="do-next-why">{nextWhy(n, nb)}</p>
      <span class="btnrow">
        <a class={`btn btn--small ${n.tier === 'F' ? 'btn--primary' : 'btn--soft'}`} href={n.href} data-testid="do-next-go">{n.tier === 'F' ? 'Add It ›' : 'Add It When You Have It ›'}</a>
        <a class="btn btn--small btn--ghost" href={`#/markers/cap/${nb.capId}`} data-testid="do-next-map">Why This One ›</a>
      </span>
    </section>
  );
}
