import { useSessionsHr } from '../markers/data';
import { liveRows } from '../import/pipeline';
import { cardioDays, complete, dailyLoad, HR_SETTINGS_HREF, rangeText, shiftDay, strainTolerance, todayRange, vsRange, waiting28 } from '../train/cardio';
import type { DayStatus } from '../today/status';
import { REST_RANGE, type SymptomLevel } from '../today/symptoms';
import { localDay } from '../ui/day';
import { FocusHead } from './FocusCards';
import { Icon, ICON } from './TodayCards';
import { CardioWords, WORD_CLASS } from './cardio-chart';
import './spark.css';
import { InfoButton, InfoRow } from '../ui/InfoSheet';

/** The morning status in words, for the range's reason (1.10.0-alpha.37). */
const WHY: Record<DayStatus, string> = {
  primed: 'a primed day',
  steady: 'a steady day',
  recover: 'a recovery day'
};

/**
 * My Focus · Cardio Load (1.10.0-alpha.35): today's load so far, today's range from your own sessions and this
 * morning's status, and Strain against Tolerance with Polar's word for it (ratio method, no risk claims). The app works
 * the word out itself by Polar's method, so it is labelled that way (1.10.0-alpha.41).
 * 1.10.0-alpha.54 (board 133, Nova's choice): the word as a pill, today so far against today's range as a bar, the last
 * 28 days small on Polar's fixed scale, and the card opens Today › Cardio Load Buildup.
 * 1.10.0-alpha.55 (Nova's choice of 22 December): the frame, and the explanations behind an ⓘ (the range's reason,
 * the word's meaning, what the chart's colours are); the card keeps the numbers. It is a section with one link
 * stretched over it, so the ⓘ is not a button inside a link.
 * Numbers come from the same sessions every screen reads (src/markers/data.ts), so they match Train › Workouts.
 */

export function FocusCardio({ status, unwell }: { status?: DayStatus; unwell?: SymptomLevel | null }) {
  const sh = useSessionsHr();
  if (!sh) return <div class="card fcard fcard--wait" aria-hidden="true" />;
  const today = localDay();
  const live = liveRows(sh.sessions).filter((s) => !s.removed);
  const head = <FocusHead icon={ICON.pulse} tone="tone-pulse" title="Cardio Load" more="Workouts" />;
  const anyLoad = live.some((s) => s.load !== undefined);
  // 1.10.0-alpha.41: workouts with heart rate but no Cardio Load (a setting missing) would count as zero, so the card
  // asks for the settings instead of showing today, Strain, Tolerance and the status from part of your workouts.
  const wait = complete(sh.hr) ? [] : waiting28(sh.waiting, today);
  if (!anyLoad || wait.length) {
    return (
      <a class="card fcard" href={complete(sh.hr) ? '#/train/workouts' : HR_SETTINGS_HREF} data-testid="focus-cardio">
        {complete(sh.hr) ? head : <FocusHead icon={ICON.pulse} tone="tone-pulse" title="Cardio Load" more="Settings" />}
        <span class="small" data-testid="cardio-setup">
          {wait.length
            ? `Cardio Load needs your heart-rate settings. ${wait.length} ${wait.length === 1 ? 'workout' : 'workouts'} in the last 28 days ${wait.length === 1 ? 'has' : 'have'} heart rate but no Cardio Load yet, so today’s number, Strain, Tolerance and the status would read too low.`
            : complete(sh.hr)
              ? 'No workouts with heart rate yet.'
              : 'Cardio Load needs your resting heart rate and weighting curve.'}
        </span>
        {!complete(sh.hr) && <span class="btn btn--small btn--soft" data-testid="cardio-settings">Set Heart-Rate Settings ›</span>}
      </a>
    );
  }
  const soFar = Math.round(dailyLoad(live, today, today).get(today) ?? 0);
  const rest = !!unwell && REST_RANGE.includes(unwell);
  const range = todayRange(live, today, { status: status ?? null, rest, easy: unwell === 'easy' });
  const why = unwell === 'easy' ? 'you noted feeling unwell' : status ? WHY[status] : 'no status until this morning’s check-in';
  const st = strainTolerance(live, today);
  const vs = range ? vsRange(soFar, range) : null;
  // 1.10.0-alpha.69 (Phase 12, Nova's choice): the last 28 days scaled to themselves, beside today's number, with
  // today's range shaded and today's bar marked; the coloured weeks, the range bar and the Buildup line left the card
  const days = cardioDays(live, shiftDay(today, -27), today);
  return (
    <section class="card fcard cl cl-focus icard--mini" aria-labelledby="cardio-h" data-testid="focus-cardio">
      <span class="fcard__head">
        <h2 class="fcard__title" id="cardio-h"><Icon d={ICON.pulse} size={20} class="tone-pulse" />Cardio Load</h2>
        {st && <span class={`cl-pill cl-pill--w cl-pill--sm ${WORD_CLASS[st.word]}`} data-testid="cardio-word"><i aria-hidden="true" />{st.word}</span>}
        <CardInfo range={rest ? 'Rest: you noted feeling unwell this morning.' : range ? `${rangeText(range)}, ${range.step.toLowerCase()} for you; ${why}.` : null} />
      </span>
      <span class="imini">
        <span class="imini__v">
          <b data-testid="cardio-today">{soFar}</b><small>today so far</small>
          <span class="cl-msub small" data-testid="cardio-range">
            {rest
              ? 'Range: rest, as you feel unwell'
              : range
                ? `Range ${rangeText(range)}, ${range.step.toLowerCase()} for you${soFar > 0 ? ` · ${vs === 'in' ? 'in it' : `${vs} it`}` : ''}`
                : 'A range after 3 workouts with heart rate'}
          </span>
        </span>
        <MiniDays days={days} range={rest ? null : range} />
      </span>
      {st ? (
        <span class="imini__foot cl-sv" data-testid="cardio-strain">
          <span><i class="cl-k-str" aria-hidden="true" />Strain <b>{Math.round(st.strain)}</b></span>
          <span><i class="cl-k-tol" aria-hidden="true" />Tolerance <b>{Math.round(st.tolerance)}</b></span>
        </span>
      ) : (
        <span class="imini__foot" data-testid="cardio-status">Needs 3 workouts in 28 days for Polar’s word.</span>
      )}
      <a class="cl-stretch" href="#/today/cardio" data-testid="cardio-open"><span class="sr-only">Cardio Load Buildup</span></a>
    </section>
  );
}

/** The card's 28 days, as bars scaled to the highest of them; today's range shaded; today's bar in the load colour. */
function MiniDays({ days, range }: { days: readonly { day: string; load: number }[]; range: { lo: number; hi: number | null } | null }) {
  const W = 150;
  const H = 56;
  const top = Math.max(1, ...days.map((d) => d.load), range ? (range.hi ?? range.lo) : 0) * 1.08;
  const y = (v: number) => H - 3 - (v / top) * (H - 8);
  const bw = W / days.length;
  return (
    <svg class="spark cl-mini" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`Cardio Load, the last ${days.length} days, highest ${Math.round(Math.max(...days.map((d) => d.load)))}`} data-testid="cardio-mini">
      {range && <rect class="cl-mband" x="0" y={y(range.hi ?? top).toFixed(1)} width={W} height={Math.max(2, y(range.lo) - y(range.hi ?? top)).toFixed(1)} rx="4" />}
      <line class="cl-mbase" x1="0" x2={W} y1={H - 3} y2={H - 3} />
      {days.map((d, i) => d.load > 0 && <rect key={d.day} class={i === days.length - 1 ? 'cl-mtoday' : 'cl-mbar'} x={(i * bw + bw * 0.2).toFixed(1)} y={y(d.load).toFixed(1)} width={(bw * 0.6).toFixed(1)} height={Math.max(2, H - 3 - y(d.load)).toFixed(1)} rx="1.5" />)}
      {days.at(-1)!.load <= 0 && <circle class="cl-mtoday" cx={((days.length - 0.5) * bw).toFixed(1)} cy={H - 3} r="2.5" />}
    </svg>
  );
}

/** The card's ⓘ (1.10.0-alpha.55, Nova's choice): what its numbers mean, moved off the card. */
function CardInfo({ range }: { range: string | null }) {
  return (
    <InfoButton label="About this card" title="Cardio Load today" testid="cardio-info">
      <ul class="info-list cl">
        <InfoRow mark={<Icon d={ICON.pulse} size={18} class="tone-pulse" />} name="Today so far">The Cardio Load of today’s workouts so far.</InfoRow>
        <InfoRow mark={<i class="cl-k-range" />} name="Today’s range">
          From this morning’s check-in and your own workouts of the last 90 days: a primed day high, a steady day medium, a recovery day very low; feeling unwell, very low or rest. The mark on the bar is today so far.
          {range && <span class="cl-why" data-testid="cardio-why"> Today: {range}</span>}
        </InfoRow>
      </ul>
      <CardioWords />
      <p class="info-note">The small chart is your last 28 days, scaled to the highest of them, with today’s range shaded; Cardio Load Buildup shows two years on one scale. The words are Polar’s method, worked out on your phone: how your last 7 days compare with your last 28, nothing more.</p>
    </InfoButton>
  );
}

