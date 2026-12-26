import { useEffect, useState } from 'preact/hooks';
import { subparam } from '../app/router';
import type { DoseTaken, NutritionDay } from '../data/db';
import { personalDb } from '../data/personal';
import { getSetting, setSetting } from '../data/settings';
import { ageOn, profile } from '../markers/profile';
import { pdfBytes, type PdfBlock } from '../share/pdf';
import { defaultOpts, fileName, FOOT, summaryBlocks, type ShareOpts, type SharePeriod, type ShareWho } from '../share/summary';
import { briefingOn } from '../today/history';
import { localDay } from '../ui/day';
import { useHistory } from './history-data';
import { bodyHidden } from '../today/weight-energy';
import './phase6d.css';

/** You › Share a summary (Phase 6, build D, 1.10.0-alpha.39; board 114): the member's choice, each time. */
export const SHARE_COUNT_KEY = 'share.count';

const TICKS: [keyof ShareOpts, string, string][] = [
  ['food', 'Food and stack', 'What you ate and took, as logged'],
  ['body', 'Body measures', 'Weight and scans'],
  ['stress', 'Stress items', 'From your check-ins'],
  ['weekly', 'Weekly health check', 'Problems you logged on Mondays'],
  ['notes', 'Your notes', 'What you typed in check-ins']
];

export function Share() {
  const h = useHistory();
  const [o, setO] = useState<ShareOpts>(() => defaultOpts(subparam.value === 'medical' ? 'medical' : 'coach'));
  const [extra, setExtra] = useState<{ doses: DoseTaken[]; nutrition: NutritionDay[] } | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  useEffect(() => {
    const db = personalDb();
    void Promise.all([db.doseLog.toArray(), db.nutritionLog.toArray()]).then(([doses, nutrition]) => setExtra({ doses, nutrition }));
  }, []);
  const today = localDay();
  const who = (w: ShareWho) => setO({ ...defaultOpts(w), days: o.days, food: o.food, body: o.body, stress: o.stress, notes: o.notes });
  let blocks: PdfBlock[] | null = null;
  const hidden = h ? bodyHidden(h.rows, today, ageOn(profile.value, today)) : null;
  if (h && extra) {
    const age = ageOn(profile.value, today);
    const under18 = age !== null && age >= 0 && age < 18;
    const name = profile.value.name?.trim();
    blocks = summaryBlocks({ today, ...(name ? { name } : {}), brief: (d) => briefingOn(h.parts, d, { checkIns: h.checkIns, under18 }), log: h.log, checkIns: h.checkIns, rows: h.rows, efforts: h.parts.efforts, sessions: h.parts.sessions ?? [], doses: extra.doses, nutrition: extra.nutrition }, { ...o, body: o.body && !hidden });
  }
  const share = async () => {
    if (!blocks) return;
    const title = (blocks[0] as { text: string }).text;
    const bytes = pdfBytes(blocks, FOOT, title);
    const file = new File([bytes], fileName(today, o.who), { type: 'application/pdf' });
    void getSetting<number>(SHARE_COUNT_KEY, 0).then((n) => setSetting(SHARE_COUNT_KEY, n + 1));
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title });
        setSent('Sent from your share sheet.');
        return;
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') { setSent('Not sent.'); return; }
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setSent('Saved as a PDF on this device. Send it from your files.');
  };
  return (
    <main class="screen" data-testid="share">
      <a class="backlink" href="#/you">‹ You</a>
      <header class="screen-head">
        <h1>Share a Summary</h1>
        <p>Your choice, each time. Nothing leaves this phone until you pick who.</p>
      </header>
      <section class="card">
        <h2>Who Is It For?</h2>
        <div class="who">
          <button type="button" aria-pressed={o.who === 'coach'} onClick={() => who('coach')} data-testid="share-coach"><b>Coach</b><span>Availability, load, status by day</span></button>
          <button type="button" aria-pressed={o.who === 'medical'} onClick={() => who('medical')} data-testid="share-medical"><b>Medical staff</b><span>Adds symptoms, health checks, trends</span></button>
        </div>
        <div class="choice choice--3" role="group" aria-label="Period" style="margin-top:12px">
          {([7, 14, 28] as SharePeriod[]).map((d) => (
            <button key={d} type="button" aria-pressed={o.days === d} onClick={() => setO({ ...o, days: d })} data-testid={`share-days-${d}`}>{d === 28 ? '4 weeks' : `${d} days`}</button>
          ))}
        </div>
      </section>
      <section class="card">
        <h2>Only If You Tick</h2>
        {TICKS.map(([k, b, s]) => {
          const off = k === 'body' && !!hidden;
          return (
            <label key={k} class="tick">
              <b>{b}</b>
              <span class="small">{off ? (hidden === 'youth' ? 'Off under 18' : 'Off while weight and energy drop together') : s}</span>
              <input type="checkbox" disabled={off} checked={!off && (o[k] as boolean)} onChange={(e) => setO({ ...o, [k]: (e.target as HTMLInputElement).checked })} data-testid={`share-tick-${k}`} />
            </label>
          );
        })}
      </section>
      <section class="card">
        <div class="card__head"><h2>Preview</h2><span class="pill pill--grey">PDF</span></div>
        {blocks ? <Preview blocks={blocks} /> : <div class="fcard--wait" aria-hidden="true" />}
      </section>
      <button type="button" class="btn btn--primary btn--block" disabled={!blocks} onClick={() => void share()} data-testid="share-pdf">Share as PDF ›</button>
      {sent && <p class="small" role="status" data-testid="share-sent">{sent}</p>}
      <p class="small" style="text-align:center">Your phone’s share sheet sends it. The file is made on this phone; no link or copy is kept anywhere else.</p>
    </main>
  );
}

function Preview({ blocks }: { blocks: PdfBlock[] }) {
  return (
    <div class="pdfprev" data-testid="share-preview">
      {blocks.map((b, i) =>
        b.kind === 'title' ? <h3 key={i}>{b.text}</h3>
          : b.kind === 'sub' ? <span key={i} class="small">{b.text}</span>
            : b.kind === 'section' ? <p key={i} class="pdfprev__sec">{b.text}</p>
              : b.kind === 'row' ? <div key={i} class="pdfprev__row"><span>{b.label}</span><span>{b.text}</span></div>
                : <p key={i}>{b.text}</p>
      )}
      <div class="pdfprev__foot">{FOOT}</div>
    </div>
  );
}
