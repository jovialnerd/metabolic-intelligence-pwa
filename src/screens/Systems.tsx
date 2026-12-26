import { formatDay } from '../markers/dates';
import { useMarkerRows, useProfile } from '../markers/data';
import { ageOn } from '../markers/profile';
import { AgeRefLine } from './AgeRef';
import { localDay } from '../ui/day';
import { latestByMetric } from '../markers/latest';
import { MEASURABLE, SPECIALTY, UNMEASURED } from '../markers/systems';
import { metric } from '../metrics/registry';
import { SubHead } from './MainHead';

export function Systems() {
  const rows = useMarkerRows();
  const latest = latestByMetric(rows ?? []);
  const profile = useProfile();
  const age = profile ? ageOn(profile, localDay()) : null;
  return (
    <main class="screen" data-testid="map-systems">
      <SubHead back="#/markers" crumb="Map › Cell Systems" label="Map" />
      <header class="screen-head">
        <h1>Cell Systems</h1>
        <p>The 20 systems from your BioAge dashboard, by what can measure them. Each name opens its page in Library.</p>
      </header>

      <section class="card" data-testid="systems-measurable">
        <h2 class="eyebrow eyebrow--teal">Measurable Now · Lab or Home</h2>
        <div class="rows">
          {MEASURABLE.map((s) => {
            const r = s.markers?.map((id) => latest.get(id)).find(Boolean);
            const m = r ? metric(r.metric) : null;
            return (
              <div class="row row--tall" key={s.id}>
                <span class="label label--stack">
                  <b><a href={`#/library/system/${s.id}`}>{s.name}</a></b>
                  <span class="small">
                    {r && m ? `${m.label} · ${formatDay(r.date)}${r.estimate ? ' · estimate' : ''}` : `Not measured yet: ${s.markers?.map((id) => metric(id).label).join(' or ')}${s.test ? `, or ${s.test}` : ''}`}
                  </span>
                  {r && <AgeRefLine metricId={r.metric} age={age} />}
                </span>
                <span class={`value${r?.estimate ? ' value--est' : ''}`}>
                  {r && m ? <>{Number(r.value.toFixed(m.decimals))} <span class="small">{m.unit}</span></> : <span class="small">—</span>}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section class="card">
        <h2 class="eyebrow eyebrow--amber">Specialty Tests Only</h2>
        <div class="chips">
          {SPECIALTY.map((s) => (
            <a class="chip chip--specialty" key={s.id} href={`#/library/system/${s.id}`}>
              {s.name}
              <span class="small">{s.test}</span>
            </a>
          ))}
        </div>
        <h2 class="eyebrow">No Human Marker Yet</h2>
        <div class="chips">
          {UNMEASURED.map((s) => (
            <a class="chip chip--grey" key={s.id} href={`#/library/system/${s.id}`}>{s.name}</a>
          ))}
        </div>
      </section>

      <p class="small note">
        The dashboard’s 0–100 scores are not carried over: 15 of the 20 sat at the 100 cap, and the points came from supplement doses rather than measurements. Each system shows its measured signal instead; the evidence linking ingredients to each area is in the data pack (Library › Evidence map).
      </p>
    </main>
  );
}
