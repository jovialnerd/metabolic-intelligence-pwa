import { useMarkerRows } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { ageOn, profile } from '../markers/profile';
import { FOOD, proteinMeal } from '../today/food';
import { sessionFor } from '../today/plan-store';
import { weekdayOf } from '../train/plan';
import { localDay } from '../ui/day';
import { usePlanFor } from './DayPlan';
import { sportGoal, useTodayData } from './TodayCards';
import { BAND_G, BAND_LINE, bandOf, portionsFor } from '../today/fuel';
import './actions.css';
import { HeadIcon } from '../ui/head-icons';

/** Plan › Day: fuel by the day's work (Phase 6, build C, 1.10.0-alpha.38; board 108). The rules are in src/today/fuel.ts. */

export function FuelCards() {
  const today = localDay();
  const data = useTodayData();
  const { plan, type, settings, ready } = usePlanFor(today);
  const rows = useMarkerRows();
  if (!ready || !plan) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const b = data.b;
  const age = ageOn(profile.value, today);
  const youth = age !== null && age >= 0 && age < 18;
  const kg = !youth && rows ? latestByMetric(rows).get('weight')?.value ?? null : null;
  const session = type === 'training' ? sessionFor(settings, weekdayOf(today)) : null;
  const { band, stepped } = bandOf(b, type, session?.min ?? null);
  const p = portionsFor(band, sportGoal());
  const at = (id: string) => plan.windows.find((w) => w.id === id || w.merged.includes(id as never))?.time;
  const meals: [string, number, string | undefined][] = [['Breakfast', p[0], at('breakfast')], ['Lunch', p[1], at('lunch') ?? at('prematch')], ['Before', p[2], session ? '1–4 h' : undefined], ['Dinner', p[3], at('dinner')]];
  const g = BAND_G[band];
  // The third serving: after the session when that is its own window; else mid-afternoon, else before bed.
  const dinner = at('dinner');
  const own = (t: string | undefined) => (t && t !== dinner ? t : undefined);
  const post = session ? own(at('post')) : undefined;
  const third: [string, string, string] = post
    ? [post, 'After the session', 'Within a couple of hours']
    : own(at('afternoon'))
      ? [own(at('afternoon'))!, 'Afternoon', 'Milk, skyr or a shake']
      : [own(at('winddown')) ?? '', 'Before bed', 'Milk, skyr or cottage cheese'];
  const protein: [string, string, string][] = [
    [at('breakfast') ?? '', 'Breakfast', 'Eggs, yogurt or tofu'],
    [at('lunch') ?? at('prematch') ?? '', 'Lunch', 'Fish, chicken, beans'],
    third,
    [dinner ?? '', session && !post ? 'Dinner, after the session' : 'Dinner', 'Meat, fish, tofu or lentils']
  ];
  protein.sort((x, y) => (x[0] && y[0] ? x[0].localeCompare(y[0]) : 0));
  return (
    <>
      <section class="card fcard" data-testid="fuel" aria-labelledby="fuel-h">
        <span class="fcard__head"><span class="fcard__title" id="fuel-h"><HeadIcon f="food" />Carbohydrate, in Portions</span><span class="pill pill--grey" data-testid="fuel-band">{band === 'light' ? 'Light' : band === 'moderate' ? 'Moderate' : 'High'} day</span></span>
        {stepped && <span class="small" data-testid="fuel-stepped">The briefing moved today to an easy day, so fuel steps down.</span>}
        <span class="fuel" data-testid="fuel-portions">
          {meals.map(([l, n, t]) => (
            <span key={l} class={l === 'Before' && n ? 'on' : undefined}>
              <b>{n}</b>
              {l}
              {t && <em>{t}</em>}
            </span>
          ))}
        </span>
        <span class="small">
          A portion is a fist of cooked rice, pasta or potatoes, or two slices of bread. {BAND_LINE[band]}
          {session && session.min > 60 && band !== 'light' ? ` Past 60 min: ${FOOD.carbsPlay[0]} to ${FOOD.carbsPlay[1]} g an hour, as a drink or fruit.` : ''}
        </span>
        <span class="small" data-testid="fuel-grams">
          {youth
            ? 'Under 18, portions only: no grams, weight or calories. Eat to your hunger on top.'
            : `The band: ${g[0]} to ${g[1]} g per kg a day${kg ? `, about ${Math.round(g[0] * kg)} to ${Math.round(g[1] * kg)} g at your ${Math.round(kg)} kg` : ''} (ACSM/AND/DC 2016). Never lower to hit a weight; staff plan any low days.`}
        </span>
      </section>
      <section class="card fcard" data-testid="protein4">
        <span class="fcard__head"><span class="fcard__title"><HeadIcon f="food" />Protein, Four Times</span><span class="fcard__more">{kg ? proteinMeal(kg).replace('Protein ', 'about ') + ' each' : 'a palm-sized portion each'}</span></span>
        <ul class="plain small">{protein.map(([t, l, s]) => <li key={l}><b>{t ? `${t} · ` : ''}{l}</b>: {s}</li>)}</ul>
      </section>
    </>
  );
}

/** Under the timed stack: the briefing times what you take, and adds nothing. */
export function NewToStack() {
  return (
    <section class="card fcard" data-testid="new-to-stack">
      <span class="fcard__title"><HeadIcon f="stack" />New to Your Stack?</span>
      <span class="small">The briefing times what you already take. Anything new goes past your staff first; certified products reduce the anti-doping risk, they don’t remove it.</span>
      <a class="btn btn--small btn--soft" href="#/you/share" data-testid="ask-staff">Ask My Staff ›</a>
      <span class="small" data-testid="food-source">Food values come from the app’s food workbook (USDA values); the source and version stay with each value.</span>
    </section>
  );
}
