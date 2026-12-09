import { kdmStatus, phenoAgeStatus, type MethodResult } from '../markers/bioage';
import { formatDay, isUndated } from '../markers/dates';
import { useMarkerRows, useProfile } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { ageOn } from '../markers/profile';
import { metric } from '../metrics/registry';
import { localDay } from './CheckIn';
import { MarkersNav } from './Markers';

/**
 * WHO categories for a DXA T-score: normal at −1.0 or above, low bone mass (osteopenia)
 * between −1.0 and −2.5, osteoporosis at −2.5 or below. WHO Technical Report Series 843
 * (1994); for men they apply from age 50.
 */
function tScoreCategory(t: number): string {
  return t >= -1 ? 'normal range' : t > -2.5 ? 'low bone mass' : 'osteoporosis range';
}

function Method({ name, result, testid }: { name: string; result: MethodResult; testid: string }) {
  const [status, cls, text] =
    result.status === 'measured'
      ? [`${result.age.toFixed(1)} y`, 'pill--ok', `All ${result.need} inputs from one blood draw (${formatDay(result.drawDate)}${isUndated(result.drawDate) ? ', from your dashboard' : ''}).`]
      : result.status === 'incomplete'
        ? [`LOCKED · ${result.have}/${result.need}`, 'pill--warn', `Needs real lab values from one draw. Missing or default: ${result.missing.join(', ')}.`]
        : ['NEEDS PROFILE', 'pill--info', result.why];
  return (
    <div class="method" data-testid={testid}>
      <div class="method__top">
        <b>{name}</b>
        <span class={`pill ${cls}`}>{status}</span>
      </div>
      <p class="small">{text}</p>
    </div>
  );
}

export function BioAge() {
  const rows = useMarkerRows();
  const profile = useProfile();
  if (!rows || !profile) return <main class="screen" />;
  const today = localDay();
  const age = ageOn(profile, today);
  const pheno = phenoAgeStatus(rows, profile, today);
  const kdm = kdmStatus(rows, profile, today);
  const latest = latestByMetric(rows);
  const t = latest.get('dexa_t_score');
  const realScan = [...latest.values()].some((r) => r.metric.startsWith('dexa_') && !r.estimate);
  const need = [...new Set([...(pheno.status === 'incomplete' ? pheno.missing : []), ...(kdm.status === 'incomplete' ? kdm.missing : [])])].filter((x) => x !== metric('bp_systolic').label);
  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Biological age</h1>
      </header>
      <MarkersNav current="bioage" />

      <section class="agecard">
        <div>
          <span>Calendar</span>
          <b data-testid="calendar-age">{age === null ? '—' : Math.floor(age)}</b>
        </div>
        <p>
          {age === null ? <>Add your birth date in <a href="#/markers/profile">Profile</a>.</> : 'Each method shows a value only when every input it needs is a real measurement; defaults, estimates and supplement points never count.'}
          {!profile.birthDate && profile.ageAt && age !== null && <> Age from your dashboard; <a href="#/markers/profile">add your birth date</a> for the exact age at each draw.</>}
        </p>
      </section>

      <section class="card">
        <Method name="PhenoAge · Levine 2018" result={pheno} testid="method-phenoage" />
        <Method name="KDM · CALERIE men (Belsky 2018)" result={kdm} testid="method-kdm" />
        <div class="method" data-testid="method-dexa">
          <div class="method__top">
            <b>DEXA bone and muscle</b>
            <span class={`pill ${realScan ? 'pill--ok' : 'pill--info'}`}>{realScan ? 'SCAN ON FILE' : 'NEEDS A DXA SCAN'}</span>
          </div>
          <p class="small">
            {realScan && t && !t.estimate
              ? `T-score ${t.value.toFixed(1)} (${formatDay(t.date)}): WHO ${tScoreCategory(t.value)}. No published DEXA-age formula is used, so no age is shown.`
              : 'The dashboard’s DEXA values were estimated from the body scan. Enter a real scan in Profile › DEXA.'}
          </p>
        </div>
        <div class="method">
          <div class="method__top"><b>Domain composite</b><span class="pill pill--grey">NOT CARRIED OVER</span></div>
          <p class="small">The dashboard’s own heuristic, with no published source; its fitness age floored at 18.</p>
        </div>
        <div class="method">
          <div class="method__top"><b>Methylation proxy</b><span class="pill pill--alert">REMOVED</span></div>
          <p class="small">Labelled TruAge in the dashboard, but it moved with supplement points; it is not a lab clock.</p>
        </div>
      </section>

      {need.length > 0 && (
        <a class="btn btn--primary btn--block" href="#/markers/lab" data-testid="next-draw">
          Next blood draw: add {need.join(', ')}
        </a>
      )}
      <p class="small note">PhenoAge: Levine et al., Aging 2018, doi:10.18632/aging.101414. KDM: Klemera &amp; Doubal 2006 with the CALERIE men’s parameters (Belsky et al., J Gerontol A 2018, doi:10.1093/gerona/glx096). Shown to discuss with a clinician, not as a diagnosis.</p>
    </main>
  );
}
