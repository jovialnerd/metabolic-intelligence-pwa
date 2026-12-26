import { pack } from '../data/pack-state';
import { earlyOf, isLabelled } from '../signals/view';
import { useSignals } from './SkinAge';
import './earlysignal.css';

/**
 * A supplement's early signal on its Library page (Phase 16, board 178; Nova, 25 December; 1.10.0-alpha.75): the
 * Early Signals sheet's row, every build. A label for 3 to 5 independent studies from 2020–2026 pointing one way;
 * "Not yet" for the other items it checked. It never changes the verdict.
 */
export function EarlySignalCard({ id }: { id: string }) {
  const s = useSignals();
  const p = pack.value;
  if (!p || s?.status !== 'ready') return null;
  const e = earlyOf(s.pack, id);
  if (!e) return null;
  const verdict = p.ingredients.find((i) => i.id === id)?.verdict ?? '';
  const studies = e.studies.map((pm, k) => (
    <span key={pm}>{k > 0 && ', '}<a href={`https://pubmed.ncbi.nlm.nih.gov/${pm}/`} target="_blank" rel="noopener noreferrer">{pm}</a></span>
  ));
  const label = isLabelled(e);
  return (
    <section class="card fcard es-card" data-testid="early-signal" aria-labelledby="es-h">
      <span class="fcard__head">
        <h2 class="fcard__title" id="es-h"><EarlyIcon />Early signal</h2>
        <span class={label ? 'es-pill' : 'es-pill es-pill--not'} data-testid="early-direction">{label ? e.direction : 'Not yet'}</span>
      </span>
      {label ? (
        <>
          <p class="es-line">3 to 5 independent studies from 2020–2026 point this way. It never changes the verdict: {verdict.toLowerCase()}.</p>
          <span class="es-nums" data-testid="early-counts">
            <span><b>{e.total}</b>studies 2020–26</span>
            <span><b>{e.recent ?? '—'}</b>from 2024–26</span>
            <span><b>{e.trials ?? '—'}</b>trials</span>
            <span><b>{e.reviews ?? '—'}</b>reviews</span>
          </span>
        </>
      ) : (
        <p class="es-line" data-testid="early-not-yet">
          {e.total === 0 ? 'No independent study from 2020–2026.' : `${e.total} independent stud${e.total === 1 ? 'y' : 'ies'} from 2020–2026.`} An early signal needs 3 to 5 pointing the same way.
        </p>
      )}
      <dl class="es-kv">
        {e.show && <><dt>{label ? 'What they show' : 'What it shows'}</dt><dd>{e.show}</dd></>}
        {label && e.forms && <><dt>Forms studied</dt><dd>{e.forms}</dd></>}
        {label && e.safety && <><dt>Safety</dt><dd>{e.safety}</dd></>}
      </dl>
      {studies.length > 0 && <p class="es-src">Studies (PubMed): {studies}</p>}
    </section>
  );
}

function EarlyIcon() {
  return (
    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" />
    </svg>
  );
}
