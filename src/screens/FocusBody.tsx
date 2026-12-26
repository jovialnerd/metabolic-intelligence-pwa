import { addDays } from '../train/plan';
import { formatDay } from '../markers/dates';
import { useMarkerRows } from '../markers/data';
import { history as rowsOf, latestByMetric } from '../markers/latest';
import { readingParts } from '../markers/reading';
import { ageOn, profile } from '../markers/profile';
import { fatFreePoints, metricPoints, type Hist } from '../insights/history';
import type { Point } from '../insights/engine';
import { BODY_HIDDEN_TEXT, bodyHidden } from '../today/weight-energy';
import { localDay } from '../ui/day';
import { ICON, Icon } from './TodayCards';
import { useInsights } from './InsightCards';
import { Spark, SRow } from './Spark';
import { STATE_WORD } from '../insights/words';

const line = (pts: Point[]): Hist | null => (pts.length >= 2 ? { kind: 'line', pts } : null);

/** Today's Body card (its own chunk since 1.10.0-alpha.40, with the under-18 and weight-and-energy rule). */
/**
 * Body Composition (Phase 13, boards 171–172; Nova, 24 December; 1.10.0-alpha.71): weight with its last 8 readings
 * and its 30-day change, then five rows from the scale, each with its value and graph: body fat, visceral fat index
 * (with the Visceral Fat card's state), muscle mass, fat-free mass (weight minus fat mass where the scale sends none,
 * as Withings defines it) and bone mass. `tab` is Map › Body's copy, which gives every row its day.
 */
export function FocusBody({ tab }: { tab?: boolean }) {
  const rows = useMarkerRows();
  const ins = useInsights();
  if (!rows) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const today = localDay();
  const hidden = bodyHidden(rows, today, ageOn(profile.value, today));
  if (hidden) {
    return (
      <section class="card fcard" data-testid="focus-body" data-hidden={hidden} aria-labelledby="fbody-h">
        <span class="fcard__title" id="fbody-h"><Icon d={ICON.person} size={20} class="tone-teal" />Body Composition</span>
        <span class="small" data-testid="body-hidden">{BODY_HIDDEN_TEXT[hidden]}</span>
      </section>
    );
  }
  const latest = latestByMetric(rows);
  const w = latest.get('weight');
  let change: number | null = null;
  if (w) {
    const from = addDays(w.date.slice(0, 10), -30);
    const past = rowsOf(rows, 'weight').filter((r) => r.date.slice(0, 10) >= from && r.date.slice(0, 10) < w.date.slice(0, 10));
    const first = past[past.length - 1];
    if (first) change = w.value - first.value;
  }
  const ffm = fatFreePoints(rows);
  const ffmLast = ffm.pts[ffm.pts.length - 1];
  const ffmOwn = latest.get('fat_free_mass');
  const day = (d?: string) => (d && (tab || d.slice(0, 10) !== w?.date.slice(0, 10)) ? formatDay(d) : '');
  const vis = latest.get('visceral_fat');
  const visCard = ins.ready ? ins.byId('visceral') : null;
  const items: { id: string; name: string; metric: string; value?: number; date?: string; pts: Point[]; unit: string; note?: string; dot?: string }[] = [
    { id: 'fat', name: 'Body fat', metric: 'fat_pct', value: latest.get('fat_pct')?.value, date: latest.get('fat_pct')?.date, pts: metricPoints(rows, 'fat_pct'), unit: '%' },
    {
      id: 'visceral', name: 'Visceral fat index', metric: 'visceral_fat', value: vis?.value, date: vis?.date, pts: metricPoints(rows, 'visceral_fat'), unit: '',
      ...(visCard && vis ? { dot: visCard.state } : {})
    },
    { id: 'muscle', name: 'Muscle mass', metric: 'muscle_mass', value: latest.get('muscle_mass')?.value, date: latest.get('muscle_mass')?.date, pts: metricPoints(rows, 'muscle_mass'), unit: 'kg' },
    {
      id: 'ffm', name: 'Fat-free mass', metric: 'fat_free_mass', value: ffmOwn?.value ?? ffmLast?.v, date: ffmOwn?.date ?? ffmLast?.date, pts: ffm.pts, unit: 'kg',
      ...(ffm.derived ? { note: 'weight minus fat mass' } : {})
    },
    { id: 'bone', name: 'Bone mass', metric: 'bone_mass', value: latest.get('bone_mass')?.value, date: latest.get('bone_mass')?.date, pts: metricPoints(rows, 'bone_mass'), unit: 'kg' }
  ];
  const empty = !w && items.every((i) => i.value === undefined);
  const wPts = metricPoints(rows, 'weight');
  const wHist = line(wPts);
  return (
    <section class={`card fcard${empty ? '' : ' srows'}`} data-testid="focus-body" aria-labelledby="fbody-h">
      <span class="fcard__head">
        <span class="fcard__title" id="fbody-h">
          <Icon d={ICON.person} size={20} class="tone-teal" />
          Body Composition
        </span>
        <a class="fcard__more" href="#/markers/profile/body">{w ? formatDay(w.date) : 'New reading'} ›</a>
      </span>
      {empty ? (
        <span class="small">No scale readings yet</span>
      ) : (
        <>
          {w && (
            <span class="imini">
              <span class="imini__v">
                <span data-testid="focus-weight"><b>{readingParts('weight', w.value).value}</b><small> kg</small></span>
                {change !== null && (
                  <span class="bc-change" data-testid="body-change">
                    {change > 0 ? '+' : change < 0 ? '−' : ''}
                    {Math.abs(change).toFixed(1)} kg in 30 days
                  </span>
                )}
              </span>
              {wHist && <Spark h={wHist} label={`Weight: the last ${wPts.length} readings`} />}
            </span>
          )}
          {items.map((i) => {
            const d = day(i.date);
            const note = [i.dot ? STATE_WORD[i.dot as keyof typeof STATE_WORD] : '', i.note ?? '', d].filter(Boolean).join(' · ') || (i.value === undefined ? 'No reading yet' : '');
            return (
              <SRow
                key={i.id}
                testid={`body-${i.id}`}
                name={i.name}
                {...(note ? { note } : {})}
                {...(i.dot ? { dot: i.dot } : {})}
                {...(i.value !== undefined ? { value: readingParts(i.metric, i.value).value } : {})}
                {...(i.unit && i.value !== undefined ? { unit: i.unit } : {})}
                hist={line(i.pts)}
              />
            );
          })}
        </>
      )}
    </section>
  );
}

