import { formatDay } from '../markers/dates';
import { useMarkerRows } from '../markers/data';
import { latestByMetric } from '../markers/latest';
import { MEASURABLE, SPECIALTY, UNMEASURED } from '../markers/systems';
import { metric } from '../metrics/registry';
import { MarkersNav } from './Markers';

export function Systems() {
  const rows = useMarkerRows();
  const latest = latestByMetric(rows ?? []);
  return (
    <main class="screen">
      <header class="screen-head">
        <h1>Cell systems</h1>
        <p>The 20 systems from your BioAge dashboard, by what can measure them.</p>
      </header>
      <MarkersNav current="systems" />

      <section class="card" data-testid="systems-measurable">
        <h2 class="eyebrow eyebrow--teal">Measurable now · lab or home</h2>
        <div class="rows">
          {MEASURABLE.map((s) => {
            const r = s.markers?.map((id) => latest.get(id)).find(Boolean);
            const m = r ? metric(r.metric) : null;
            return (
              <div class="row row--tall" key={s.id}>
                <span class="label label--stack">
                  <b>{s.name}</b>
                  <span class="small">
                    {r && m ? `${m.label} · ${formatDay(r.date)}${r.estimate ? ' · estimate' : ''}` : `Not measured yet: ${s.markers?.map((id) => metric(id).label).join(' or ')}${s.test ? `, or ${s.test}` : ''}`}
                  </span>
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
        <h2 class="eyebrow eyebrow--amber">Specialty tests only</h2>
        <div class="chips">
          {SPECIALTY.map((s) => (
            <span class="chip chip--specialty" key={s.id}>
              {s.name}
              <span class="small">{s.test}</span>
            </span>
          ))}
        </div>
        <h2 class="eyebrow">No human marker yet</h2>
        <div class="chips">
          {UNMEASURED.map((s) => (
            <span class="chip chip--grey" key={s.id}>{s.name}</span>
          ))}
        </div>
      </section>

      <p class="small note">
        The dashboard’s 0–100 scores are not carried over: 15 of the 20 sat at the 100 cap, and the points came from supplement doses rather than measurements. Each system shows its measured signal instead; the evidence linking ingredients to each area is in data pack v08 (Library › Evidence map, coming in v0.5).
      </p>
    </main>
  );
}
