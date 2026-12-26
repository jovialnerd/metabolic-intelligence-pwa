import { useEffect, useState } from 'preact/hooks';
import { displayName } from '../today/greeting';
import { squarePhoto } from '../markers/photo';
import { pack } from '../data/pack-state';
import { stackChoice } from '../data/settings';
import { formatDay, isUndated } from '../markers/dates';
import { useMarkerRows, useProfile } from '../markers/data';
import { kcalCheck, usualDiet } from '../markers/diet';
import { latestByMetric } from '../markers/latest';
import { readingParts } from '../markers/reading';
import { ageOn, saveProfile, type Profile as ProfileT } from '../markers/profile';
import { BODY_HIDDEN_TEXT, bodyHidden } from '../today/weight-energy';
import { DEXA_DEFS, DIET_DEFS } from '../metrics/labs';
import { metric } from '../metrics/registry';
import { activeStack } from '../stack/active';
import { localDay } from '../ui/day';
import { EntryForm } from './EntryForm';
import { useStackRows } from './Stack';

const BODY = ['weight', 'fat_pct', 'visceral_fat', 'muscle_mass', 'fat_free_mass', 'bone_mass', 'pwv', 'bp_systolic', 'bp_diastolic'];

export function Profile({ part }: { part: string }) {
  const rows = useMarkerRows();
  const latest = latestByMetric(rows ?? []);
  if (part === 'body')
    return <EntryForm key="body" title="New body reading" intro="Type the latest reading from the Withings app. A later export of the same day is matched to it." back={['Profile', '#/markers/profile']} source="withings" sourceLabel="Withings (typed)" dateLabel="Date" sections={[{ id: 'body', label: 'Body', fields: BODY }]} csv={['Withings export', '#/markers/import']} latest={latest} />;
  if (part === 'dexa')
    return <EntryForm key="dexa" title="New DEXA scan" intro="Copy from the clinic report, height included (ALMI is lean mass ÷ height²). A real scan replaces the dashboard’s estimates as current." back={['Profile', '#/markers/profile']} source="dexa" sourceLabel="DEXA (typed)" dateLabel="Scan date" sections={[{ id: 'dexa', label: 'DEXA', fields: [...DEXA_DEFS.map((d) => d.id), 'height'] }]} csv={['dexa.csv', '#/markers/import']} latest={latest} />;
  if (part === 'diet')
    return <EntryForm key="diet" title="Usual diet" intro="Daily averages of food only, for example from a 7-day food log. Supplements are counted from the Stack." back={['Profile', '#/markers/profile']} source="diet" sourceLabel="Usual diet (typed)" dateLabel="Averages up to" sections={[{ id: 'diet', label: 'Diet', fields: DIET_DEFS.map((d) => d.id) }]} csv={['nutrition.csv', '#/markers/import']} latest={latest} />;
  return <ProfileHome />;
}

function Stat({ id, latest, label }: { id: string; latest: ReturnType<typeof latestByMetric>; label?: string }) {
  const r = latest.get(id);
  const m = metric(id);
  return (
    <div class={r?.estimate ? 'stat--est' : ''}>
      <b>{r ? readingParts(id, r.value).value : '—'}</b>
      <span>{label ?? `${m.label}${m.unit !== 'index' ? ` ${m.unit}` : ''}`}</span>
    </div>
  );
}

function ProfileHome() {
  const rows = useMarkerRows();
  const profile = useProfile();
  const stackRows = useStackRows();
  const [draft, setDraft] = useState<ProfileT | null>(null);
  const [saved, setSaved] = useState(false);
  const [photoError, setPhotoError] = useState('');
  useEffect(() => {
    if (profile && draft === null) setDraft(profile);
  }, [profile]);
  if (!rows || !profile || !draft) return <main class="screen" />;
  const latest = latestByMetric(rows);
  const diet = usualDiet(rows);
  const check = kcalCheck(diet);
  const weight = latest.get('weight');
  const protein = diet.values.diet_protein;
  const p = pack.value;
  const omegaSupp = p ? activeStack(p, stackChoice.value, stackRows, localDay()).find((i) => /omega-3|fish oil/i.test(i.ingredient.name)) : undefined;
  const alm = latest.get('dexa_alm');
  const height = latest.get('height');
  const almi = alm && height ? alm.value / (height.value * height.value) : null;
  const dexaEstimates = [...latest.values()].some((r) => r.metric.startsWith('dexa_') && r.estimate);
  const bodyDate = weight ? formatDay(weight.date) : null;
  // 1.10.0-alpha.40: under 18, or while weight and energy drop together, weight, body composition and calories stay off.
  const hidden = bodyHidden(rows, localDay(), ageOn(profile, localDay()));
  const basis =
    diet.basis === 'days' ? `average of ${diet.days} day${diet.days === 1 ? '' : 's'} to ${formatDay(diet.last!)}` : diet.basis === 'entered' ? (diet.source === 'dashboard' ? 'from your BioAge dashboard, undated' : `entered ${formatDay(diet.last!)}`) : 'nothing entered yet';

  async function savePersonal() {
    if (!draft) return;
    const name = displayName(draft.name);
    const next: ProfileT = { ...(name ? { name } : {}), ...(draft.photo ? { photo: draft.photo } : {}), ...(draft.birthDate ? { birthDate: draft.birthDate } : {}), ...(draft.sex ? { sex: draft.sex } : {}), ...(!draft.birthDate && profile?.ageAt ? { ageAt: profile.ageAt } : {}) };
    await saveProfile(next);
    setSaved(true);
  }

  return (
    <main class="screen">
      <header class="screen-head">
        <a class="backlink" href="#/markers">‹ Markers</a>
        <h1>Profile &amp; inputs</h1>
        <p>Kept on this phone only.</p>
      </header>

      <section class="card" data-testid="personal">
        <div class="card__head"><b class="eyebrow">You</b></div>
        <label class="field">
          <span>What should I call you?</span>
          <input type="text" value={draft.name ?? ''} maxLength={30} autocomplete="given-name" placeholder="First name or nickname" onInput={(e) => { setSaved(false); setDraft({ ...draft, name: (e.currentTarget as HTMLInputElement).value }); }} data-testid="name" />
        </label>
        <p class="small">Optional. Used only for the greeting on Today.</p>
        <div class="field">
          <span>Photo (optional)</span>
          <div class="photo-row">
            <span class="avatar avatar--small" aria-hidden="true">{draft.photo ? <img src={draft.photo} alt="" /> : (draft.name?.trim().charAt(0).toUpperCase() || '·')}</span>
            <label class="btn btn--small btn--soft">
              {draft.photo ? 'Change photo' : 'Choose a photo'}
              <input type="file" accept="image/*" class="sr-only" data-testid="photo" onChange={async (e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (!f) return; try { const photo = await squarePhoto(f); setSaved(false); setPhotoError(''); setDraft({ ...draft, photo }); } catch (err) { setPhotoError(err instanceof Error ? err.message : String(err)); } }} />
            </label>
            {draft.photo && <button type="button" class="linkbtn" onClick={() => { setSaved(false); setDraft({ ...draft, photo: undefined }); }} data-testid="photo-remove">Remove</button>}
          </div>
          {photoError ? <p class="small" role="alert">{photoError}</p> : <p class="small">Shrunk to a small square and kept on this phone only.</p>}
        </div>
        <label class="field">
          <span>Birth date (needed for bio-age)</span>
          <input type="date" value={draft.birthDate ?? ''} max={localDay()} onInput={(e) => { setSaved(false); setDraft({ ...draft, birthDate: (e.currentTarget as HTMLInputElement).value || undefined }); }} data-testid="birth-date" />
        </label>
        {!draft.birthDate && profile.ageAt && <p class="small">Until then: age {profile.ageAt.age} from your BioAge dashboard ({formatDay(profile.ageAt.on)}).</p>}
        <div class="field">
          <span>Sex (KDM and PhenoAge reference data are sex-specific)</span>
          <div class="choice" role="group" aria-label="Sex">
            {(['male', 'female'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={draft.sex === s} onClick={() => { setSaved(false); setDraft({ ...draft, sex: s }); }} data-testid={`sex-${s}`}>{s === 'male' ? 'Male' : 'Female'}</button>
            ))}
          </div>
        </div>
        <button class="btn btn--block" onClick={() => void savePersonal()} data-testid="save-personal">{saved ? 'Saved' : 'Save'}</button>
      </section>

      <section class="card">
        <div class="card__head"><b class="eyebrow">Body</b><span class="tier-label tier-label--F">F home</span></div>
        <div class="stats">
          {!hidden && <Stat id="weight" latest={latest} label="weight kg" />}
          {!hidden && <Stat id="fat_pct" latest={latest} label="% body fat" />}
          {!hidden && <Stat id="visceral_fat" latest={latest} label="visceral" />}
          {!hidden && <Stat id="muscle_mass" latest={latest} label="muscle kg" />}
          <Stat id="pwv" latest={latest} label="PWV m/s" />
          <div><b>{latest.get('bp_systolic') ? `${Math.round(latest.get('bp_systolic')!.value)}/${Math.round(latest.get('bp_diastolic')?.value ?? NaN) || '—'}` : '—'}</b><span>BP</span></div>
          <Stat id="hr_night" latest={latest} label="night HR" />
          <Stat id="vo2max_fitness_test" latest={latest} label="VO₂max" />
        </div>
        <p class="small">{hidden ? <span data-testid="profile-body-hidden">{BODY_HIDDEN_TEXT[hidden]}</span> : bodyDate ? `Weight ${bodyDate}.` : 'No weigh-in yet.'} <a href="#/markers/profile/body">New reading</a></p>
      </section>

      <section class="card" data-testid="diet">
        <div class="card__head"><b class="eyebrow">Usual Diet · Daily Average</b><span class="small">feeds Stack totals</span></div>
        <div class="stats">
          {(['diet_protein', 'diet_carbs', 'diet_fat', 'diet_fibre'] as const).map((id) => (
            <div key={id}><b>{diet.values[id] !== undefined ? `${Math.round(diet.values[id]!)} g` : '—'}</b><span>{metric(id).label.toLowerCase()}</span></div>
          ))}
        </div>
        <p class="small">{basis}{!hidden && diet.values.diet_kcal !== undefined ? ` · ${Math.round(diet.values.diet_kcal)} kcal entered` : ''}</p>
        {!hidden && protein !== undefined && weight && <p class="small ink">Protein {(protein / weight.value).toFixed(2)} g per kg body weight ({Number(weight.value.toFixed(1))} kg).</p>}
        {!hidden && check && (
          <p class="alertbox" data-testid="kcal-check">
            <b>Check:</b> these macros make about {Math.round(check.fromMacros).toLocaleString()} kcal (4 per g of protein and carbohydrate, 9 per g of fat), not the {Math.round(check.entered).toLocaleString()} entered.
          </p>
        )}
        {omegaSupp && (diet.values.diet_epa_dha ?? 0) > 0 && (
          <p class="alertbox alertbox--amber">EPA + DHA from food is {diet.values.diet_epa_dha} g and the Stack adds {omegaSupp.ingredient.name}. Check the food figure leaves out the capsules, so nothing counts twice.</p>
        )}
        <p class="small">In the Stack’s upper-limit totals: vitamin C, zinc and selenium (their limits cover food and supplements). Magnesium and EPA + DHA limits cover supplements only.</p>
        <a class="btn btn--small" href="#/markers/profile/diet">Edit averages</a>
      </section>

      <section class="card" data-testid="dexa">
        <div class="card__head"><b class="eyebrow">DEXA</b><span class="tier-label tier-label--S">S specialty{dexaEstimates ? ' · estimates' : ''}</span></div>
        <div class="stats">
          <Stat id="dexa_bmd_spine" latest={latest} label="spine BMD g/cm²" />
          <Stat id="dexa_t_score" latest={latest} label="T-score" />
          {!hidden && <div class={alm?.estimate ? 'stat--est' : ''}><b>{almi !== null ? almi.toFixed(2) : '—'}</b><span>ALMI kg/m²</span></div>}
          {!hidden && <Stat id="dexa_vat" latest={latest} label="VAT kg" />}
        </div>
        <p class="small">{dexaEstimates ? 'Grey values were estimated from the body scan. Enter a real scan to replace them.' : latest.get('dexa_t_score') ? `Scan ${formatDay(latest.get('dexa_t_score')!.date)}.` : 'No scan yet.'} <a href="#/markers/profile/dexa">New scan</a></p>
      </section>

      <section class="card">
        <div class="rows">
          <a class="row link" href="#/stack/audit">Supplement doses → Protocol audit ›</a>
          <a class="row link" href="#/markers/values">Lab values → Map › Your Values ›</a>
          {[...latest.values()].some((r) => isUndated(r.date)) && <span class="row small">Values marked undated came from your BioAge dashboard; a dated value replaces each as current.</span>}
        </div>
      </section>
    </main>
  );
}
