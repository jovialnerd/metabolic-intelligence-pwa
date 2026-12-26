import { bioAgeEntries, dexaStatus, kdmStatus, phenoAgeStatus, type DexaStatus, type MethodResult } from '../markers/bioage';
import { lazyPart } from '../app/lazy';
import { BioAgePanel } from './BioAgePanel';
import { formatDay, isUndated } from '../markers/dates';
import { useMarkerRows, useProfile } from '../markers/data';
import { ageOn } from '../markers/profile';
import { metric } from '../metrics/registry';
import { localDay } from '../ui/day';
import { MapHead } from './MapHead';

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

const yrs = (x: number) => x.toFixed(1);

function DexaMethod({ d }: { d: DexaStatus }) {
  const who = (t: number | null) => (t === null ? '' : ` T-score ${t.toFixed(1)}: WHO ${tScoreCategory(t)}.`);
  const [pill, cls, text] =
    d.status === 'measured'
      ? [`${yrs(d.result.age)} y`, 'pill--ok', `Scan ${formatDay(d.scanDate)}, ALMI ${d.almi.toFixed(2)} kg/m².${who(d.tScore)}`]
      : d.status === 'incomplete'
        ? [`LOCKED · ${d.have}/${d.need}`, 'pill--warn', `Needs these from one scan (${formatDay(d.scanDate!)}): ${d.missing.join(', ')}.${who(d.tScore)}`]
        : d.status === 'needs-profile'
          ? ['NEEDS PROFILE', 'pill--info', d.why]
          : ['NEEDS A DXA SCAN', 'pill--info', 'The dashboard’s DEXA values were estimated from the body scan, so they don’t count. Enter a real scan in Profile › DEXA.'];
  return (
    <div class="method" data-testid="method-dexa">
      <div class="method__top">
        <b>DEXA · dashboard 3-pillar model</b>
        <span class={`pill ${cls}`}>{pill}</span>
      </div>
      {d.status === 'measured' && (
        <div class="pillars" data-testid="dexa-pillars">
          <span><b>{yrs(d.result.boneAge)}</b> bone · 35%</span>
          <span><b>{yrs(d.result.muscleAge)}</b> muscle · 40%</span>
          <span><b>{yrs(d.result.adiposeAge)}</b> adipose · 25%</span>
        </div>
      )}
      <p class="small">{text}</p>
      {d.status === 'measured' && (
        <p class="small">
          Weighted {yrs(d.result.rawAge)} y, then pulled {Math.round(d.result.anchorWeight * 100)}% toward your calendar age, as in the dashboard. A heuristic: its slopes and weights have no published validation, so read it as a trend between your own scans, not as a measured biological age.
        </p>
      )}
    </div>
  );
}

/** The Vascular age card: an estimate from the scale and cuff, loaded with the insight engine. */
const Vascular = lazyPart(() => import('./InsightCards').then((m) => m.VascularBioAge));
/** The Skin card (staging only, until Skin's Phase 3 passes), under Vascular age. */
const Skin = import.meta.env.MODE === 'staging' ? lazyPart(() => import('./InsightCards').then((m) => m.SkinBioAge)) : null;

export function BioAge() {
  const rows = useMarkerRows();
  const profile = useProfile();
  if (!rows || !profile) return <main class="screen" aria-busy="true"><MapHead current="bio" /></main>;
  const today = localDay();
  const age = ageOn(profile, today);
  const pheno = phenoAgeStatus(rows, profile, today);
  const kdm = kdmStatus(rows, profile, today);
  const dexa = dexaStatus(rows, profile, today);
  const entries = bioAgeEntries(rows, profile, today);
  const rule = 'Each method shows a value only when every input it needs is a real measurement; defaults, estimates and supplement points never count.';
  const need = [...new Set([...(pheno.status === 'incomplete' ? pheno.missing : []), ...(kdm.status === 'incomplete' ? kdm.missing : [])])].filter((x) => x !== metric('bp_systolic').label);
  return (
    <main class="screen" data-testid="map-bioage">
      <MapHead current="bio" />
      <div class="tabhead tabhead--sub">
        <h2 data-testid="bioage-heading">Biological Age</h2>
      </div>

      {entries.length > 0 ? (
        <BioAgePanel entries={entries} calendar={age} eyebrow="Your results">
          <p class="small">
            {rule}
            {!profile.birthDate && profile.ageAt && <> Age from your dashboard; <a href="#/markers/profile">add your birth date</a> for the exact age at each draw.</>}
          </p>
        </BioAgePanel>
      ) : (
        <section class="agecard">
          <div>
            <span>Calendar</span>
            <b data-testid="calendar-age">{age === null ? '—' : Math.floor(age)}</b>
          </div>
          <p>
            {age === null ? <>Add your birth date in <a href="#/markers/profile">Profile</a>.</> : rule}
            {!profile.birthDate && profile.ageAt && age !== null && <> Age from your dashboard; <a href="#/markers/profile">add your birth date</a> for the exact age at each draw.</>}
          </p>
        </section>
      )}

      <section class="card">
        <Method name="PhenoAge · Levine 2018" result={pheno} testid="method-phenoage" />
        <Method name="KDM · CALERIE men (Belsky 2018)" result={kdm} testid="method-kdm" />
        <DexaMethod d={dexa} />
        <div class="method">
          <div class="method__top"><b>Domain composite</b><span class="pill pill--grey">NOT CARRIED OVER</span></div>
          <p class="small">The dashboard’s own heuristic, with no published source; its fitness age floored at 18.</p>
        </div>
        <div class="method">
          <div class="method__top"><b>Methylation proxy</b><span class="pill pill--alert">REMOVED</span></div>
          <p class="small">Labelled TruAge in the dashboard, but it moved with supplement points; it is not a lab clock.</p>
        </div>
      </section>

      <Vascular />

      {Skin && <Skin />}

      {need.length > 0 && (
        <a class="btn btn--primary btn--block" href="#/markers/lab" data-testid="next-draw">
          Next blood draw: add {need.join(', ')}
        </a>
      )}
      <p class="small note">PhenoAge: Levine et al., Aging 2018, doi:10.18632/aging.101414. KDM: Klemera &amp; Doubal 2006 with the CALERIE men’s parameters (Belsky et al., J Gerontol A 2018, doi:10.1093/gerona/glx096). DEXA: the BioAge dashboard’s own formula, ported unchanged; only its thresholds (WHO T-score, EWGSOP2 low ALMI) are published. Shown to discuss with a clinician, not as a diagnosis.</p>
    </main>
  );
}
