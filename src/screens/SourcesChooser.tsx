import { useEffect, useState } from 'preact/hooks';
import './Onboarding.css';
import { answerOffer, loadSources, saveSources, storedFrom, type SourcesData } from '../app/hcsync';
import { dataVersion } from '../data/settings';
import { appName, countWords, HC_KINDS, leader, offers, type HcChoice, type HcKind } from '../import/sources/hc-choice';

/**
 * One source for each kind of data (design board 60): onboarding's step after Allow access, and Markers › Inputs ›
 * Health Connect. Each kind lists the apps that have sent it, with the one that sent the most marked; "Don't use"
 * brings nothing of that kind in. Loaded only inside the Android app.
 */

function useSources(): SourcesData | null {
  const [d, setD] = useState<SourcesData | null>(null);
  useEffect(() => {
    void loadSources().then(setD);
  }, [dataVersion.value]);
  return d;
}

export function SourcesEditor({ onSaved, saveLabel = 'Save', busy = false }: { onSaved?: () => void; saveLabel?: string; busy?: boolean }) {
  const d = useSources();
  const [choice, setChoice] = useState<HcChoice | null>(null);
  const [saved, setSaved] = useState(false);
  const [leaving, setLeaving] = useState<{ kind: HcKind; from: string; to: string; n: number }[]>([]);
  useEffect(() => {
    if (d && !choice) setChoice(d.choice);
  }, [d]);
  // What a change takes out: the old app's records for that kind, brought in through Health Connect.
  useEffect(() => {
    if (!d || !choice) return;
    let live = true;
    const moved = HC_KINDS.filter((k) => choice[k.id] !== d.choice[k.id] && d.choice[k.id] !== 'most' && d.choice[k.id] !== 'none');
    void Promise.all(moved.map(async (k) => ({ kind: k.id, from: d.choice[k.id], to: choice[k.id], n: await storedFrom(k.id, d.choice[k.id]) }))).then((l) => live && setLeaving(l.filter((x) => x.n > 0)));
    return () => { live = false; };
  }, [d, choice]);
  if (!d || !choice) return <div class="card" aria-busy="true" />;
  const set = (k: HcKind, v: string) => {
    setSaved(false);
    setChoice({ ...choice, [k]: v });
  };
  return (
    <div class="ob-sources" data-testid="sources-editor">
      {HC_KINDS.map((k) => {
        const seen = Object.entries(d.tally[k.id] ?? {}).sort((a, b) => b[1] - a[1]);
        const cur = choice[k.id];
        const apps = seen.map(([o]) => o);
        if (cur !== 'most' && cur !== 'none' && !apps.includes(cur)) apps.push(cur);
        const lead = leader(d.tally, k.id);
        const name = `src-${k.id}`;
        return (
          <fieldset key={k.id} class="card ob-kind" data-testid={`kind-${k.id}`}>
            <legend>{k.title}</legend>
            <span class="small">{k.lets}</span>
            {apps.map((o) => (
              <label key={o} class="ob-opt">
                <input type="radio" name={name} checked={cur === o} onChange={() => set(k.id, o)} data-testid={`src-${k.id}-${o}`} />
                <span>
                  <b>{appName(o)}</b>
                  <span class="small">{d.tally[k.id]?.[o] ? `${countWords(k.id, d.tally[k.id]![o]!)} since you connected` : 'No records yet'}</span>
                </span>
                {o === lead && apps.length > 1 && <span class="pill pill--ok">Most data</span>}
              </label>
            ))}
            {(cur === 'most' || !seen.length) && (
              <label class="ob-opt">
                <input type="radio" name={name} checked={cur === 'most'} onChange={() => set(k.id, 'most')} data-testid={`src-${k.id}-most`} />
                <span>
                  <b>The app with the most data</b>
                  <span class="small">{seen.length ? 'Taken at the next sync.' : 'No app has shared this yet; the first to share the most is used.'}</span>
                </span>
              </label>
            )}
            <label class="ob-opt">
              <input type="radio" name={name} checked={cur === 'none'} onChange={() => set(k.id, 'none')} data-testid={`src-${k.id}-none`} />
              <span>
                <b>Don’t use</b>
                <span class="small">{k.without}</span>
              </span>
            </label>
          </fieldset>
        );
      })}
      <p class="small ob__note">An app that starts writing to Health Connect later is offered once, the next time you sync. A changed source brings its older records in at the next sync.</p>
      {leaving.length > 0 && (
        <p class="small ob__note" role="status" data-testid="sources-leaving">
          {leaving.map((l) => `${appName(l.from)}’s ${countWords(l.kind, l.n)} brought in through Health Connect will be taken out, so nothing is counted twice${l.to === 'none' ? '' : `; ${appName(l.to)}’s come in at the next sync`}.`).join(' ')} They stay in Health Connect.
        </p>
      )}
      <button type="button" class="btn btn--primary btn--block" disabled={busy} onClick={() => void saveSources(choice).then(() => { setSaved(true); onSaved?.(); })} data-testid="sources-save">{saveLabel}</button>
      {saved && !onSaved && <p class="small" role="status" data-testid="sources-saved">Saved. The next sync follows it.</p>}
    </div>
  );
}

/** Apps that started writing a kind later, offered once each. */
export function SourceOffers() {
  const d = useSources();
  if (!d) return null;
  const list = offers(d.src, d.tally, d.offered);
  if (!list.length) return null;
  return (
    <ul class="small ob-offers" data-testid="source-offers">
      {list.map((o) => {
        const kind = HC_KINDS.find((k) => k.id === o.kind)!;
        const cur = d.choice[o.kind];
        return (
          <li key={`${o.kind}:${o.origin}`} data-testid={`offer-${o.kind}`}>
            <b>{appName(o.origin)}</b> also shares {kind.title.toLowerCase()} ({countWords(o.kind, o.count)}). Using it takes out what {appName(cur)} sent through Health Connect for this kind.{' '}
            <button type="button" class="btn btn--small" onClick={() => void answerOffer(o.kind, o.origin, true)}>Use {appName(o.origin)}</button>{' '}
            <button type="button" class="btn btn--small btn--outline" onClick={() => void answerOffer(o.kind, o.origin, false)}>Keep {appName(cur)}</button>
          </li>
        );
      })}
    </ul>
  );
}
