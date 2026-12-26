import { useEffect, useMemo, useState } from 'preact/hooks';
import type { SkinCheck } from '../data/db';
import { personalDb } from '../data/personal';
import { setSetting, touch } from '../data/settings';
import { RULES, SRC } from '../insights/rulepack';
import { STATE_WORD } from '../insights/words';
import { formatDay } from '../markers/dates';
import { useSkin } from '../skin/data';
import { SIGN_FMT, SIGN_LABEL, SIGN_STEP } from '../skin/signs';
import { SIGN_STATUS_TEXT, SKIN_PROFILE_KEY, skinState, type SignTrack, type SkinProfile, type SkinState } from '../skin/state';
import { photoOf } from '../skin/store';
import { localDay } from '../ui/day';
import { Icon } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

/**
 * Markers › Bio-age › Skin (F8): where your skin stands against your baseline, your first and latest crops side by
 * side, each sign's last 12 weeks against its band, the weeks' drivers, what to do, and your routine (F10). The same
 * state as the Skin card, the tile in My Focus and the insight card. Weekly checks and the noise session are on the
 * Skin check screen.
 */

const day = (iso: string) => formatDay(iso.slice(0, 10));
const SUN: Record<string, string> = { '0': 'none', lt1: 'under 1 h', '1-3': '1–3 h', '3-6': '3–6 h', gt6: 'over 6 h' };

function Photo({ check, label }: { check: SkinCheck; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    void photoOf(personalDb(), check).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [check.id]);
  return (
    <figure style={{ margin: 0 }}>
      {url ? <img class="skin-crop" src={url} alt={`${label}, ${day(check.date)}`} width={512} height={512} /> : <span class="skin-thumb" style={{ width: '100%', height: 'auto', aspectRatio: '1' }} aria-hidden="true" />}
      <figcaption class="small">{label}, {day(check.date)}</figcaption>
    </figure>
  );
}

/** A sign's last 12 weeks, with its baseline ± smallest change shaded. */
function Spark({ t }: { t: SignTrack }) {
  const pts = t.series;
  if (pts.length < 2) return null;
  const W = 300, H = 56;
  const band: [number, number] | null = t.baseline !== undefined && t.band ? [t.baseline - t.band.step, t.baseline + t.band.step] : null;
  const vals = pts.map((p) => p.v).concat(band ?? []);
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.15 || 0.01;
  const y = (v: number) => 5 + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - 10);
  const x = (i: number) => 6 + (i * (W - 12)) / (pts.length - 1);
  const last = pts[pts.length - 1]!;
  return (
    <svg class="itrend" role="img" aria-label={`${SIGN_LABEL[t.key]}, ${pts.length} checks from ${day(pts[0]!.date)} to ${day(last.date)}${band ? ', against your baseline band' : ''}`} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none">
      {band && <rect class="itrend__band" x="0" y={y(band[1]).toFixed(1)} width={W} height={Math.max(2, y(band[0]) - y(band[1])).toFixed(1)} rx="6" />}
      <polyline class="itrend__line" points={pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')} vector-effect="non-scaling-stroke" />
      <circle class="itrend__dot" cx={x(pts.length - 1).toFixed(1)} cy={y(last.v).toFixed(1)} r="4.5" />
    </svg>
  );
}

function Signs({ s }: { s: SkinState }) {
  return (
    <section class="card fcard" data-testid="skin-signs-card">
      <span class="fcard__title"><HeadIcon f="age" />The Four Signs</span>
      <ul class="skin-list">
        {s.signs.map((t) => (
          <li key={t.key} data-testid={`sign-${t.key}`} style={{ display: 'block' }}>
            <span class="fcard__head"><b>{SIGN_LABEL[t.key]}</b><span class={`ichip ichip--${t.status === 'worse' ? 'improve' : t.status === 'better' ? 'win' : t.status === 'steady' ? 'steady' : 'waiting'}`}>{SIGN_STATUS_TEXT[t.status]}</span></span>
            <span class="small">
              {t.latest !== undefined ? `Now ${SIGN_FMT[t.key](t.latest)}` : 'No value yet'}
              {t.baseline !== undefined ? ` · baseline ${SIGN_FMT[t.key](t.baseline)}` : ''}
              {t.band?.keep ? ` · smallest change ${SIGN_STEP[t.key](t.band.step)}` : ''}
            </span>
            {t.status === 'dropped' && <span class="small skin-why">Not followed: {t.band!.why}.</span>}
            {t.status !== 'dropped' && <Spark t={t} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Drivers({ checks }: { checks: SkinCheck[] }) {
  const withTaps = checks.filter((c) => c.drivers).slice(0, 8);
  return (
    <section class="card fcard" data-testid="skin-drivers-card">
      <span class="fcard__title"><HeadIcon f="age" />Your Weeks</span>
      {withTaps.length === 0 ? <span class="small">No weekly taps yet: they are asked after each check.</span> : (
        <ul class="skin-list">
          {withTaps.map((c) => {
            const d = c.drivers!;
            const parts = [d.sun ? `sun ${SUN[d.sun]}` : '', d.spfDays !== undefined ? `SPF ${d.spfDays} of 7 days` : '', d.symptoms.join(', ')].filter(Boolean);
            return <li key={c.id}><span class="small"><b>{day(c.date)}</b> · {parts.join(' · ') || 'skipped'}</span></li>;
          })}
        </ul>
      )}
    </section>
  );
}

type Opt<K extends keyof SkinProfile> = { key: K; label: string; options: [NonNullable<SkinProfile[K]>, string][] };
const yes: [boolean, string][] = [[true, 'Yes'], [false, 'No']];
const ROUTINE = [
  { key: 'retinoid', label: 'A retinoid at night', options: yes } as Opt<'retinoid'>,
  { key: 'vitaminC', label: 'A vitamin C serum', options: yes } as Opt<'vitaminC'>,
  { key: 'acids', label: 'Acids (AHA or BHA)', options: yes } as Opt<'acids'>,
  { key: 'spf', label: 'Sunscreen', options: [['daily', 'Every day'], ['sun', 'Sun days'], ['rarely', 'Rarely']] } as Opt<'spf'>,
  { key: 'smoking', label: 'Smoking', options: [['no', 'No'], ['former', 'Former'], ['yes', 'Yes']] } as Opt<'smoking'>,
  { key: 'type', label: 'Skin type', options: [['dry', 'Dry'], ['normal', 'Normal'], ['oily', 'Oily'], ['combination', 'Mixed']] } as Opt<'type'>
];

function Routine({ profile }: { profile: SkinProfile }) {
  const [p, setP] = useState<SkinProfile>(profile);
  const [saved, setSaved] = useState(false);
  useEffect(() => setP(profile), [profile]);
  const set = (k: keyof SkinProfile, v: unknown) => { setSaved(false); setP({ ...p, [k]: p[k] === v ? undefined : v }); };
  const save = async () => {
    const clean = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined));
    await setSetting(SKIN_PROFILE_KEY, clean);
    touch();
    setSaved(true);
  };
  return (
    <section class="card fcard" data-testid="skin-routine">
      <span class="fcard__title"><HeadIcon f="age" />Your Routine</span>
      <span class="small">Asked once; change it any time. It shapes what the card suggests, never the signs.</span>
      {ROUTINE.map((r) => (
        <div class="field" key={r.key}>
          <span id={`routine-${r.key}`}>{r.label}</span>
          <div class={`choice choice--${r.options.length}`} role="group" aria-labelledby={`routine-${r.key}`}>
            {(r.options as [unknown, string][]).map(([v, l]) => (
              <button key={l} type="button" aria-pressed={p[r.key] === v} onClick={() => set(r.key, v)} data-testid={`routine-${r.key}-${String(v)}`}>{l}</button>
            ))}
          </div>
        </div>
      ))}
      <button class="btn btn--primary btn--block" type="button" onClick={() => void save()} data-testid="routine-save">Save my routine</button>
      {saved && <p class="small" role="status" data-testid="routine-saved">Saved. The suggestions now use it.</p>}
    </section>
  );
}

export function SkinDetail() {
  const d = useSkin();
  const today = localDay();
  const s = useMemo(() => (d ? skinState(d.checks, d.session, d.profile, today) : null), [d, today]);
  const r = RULES.skin;
  return (
    <main class="screen" data-testid="skin-detail">
      <header class="subhead">
        <a class="iconbtn" href="#/markers/bioage" aria-label="Back to Bio-age"><Icon d="M15 5l-7 7 7 7" size={22} /></a>
      </header>
      <h1 class="picktitle">Skin</h1>
      {!d || !s ? <div class="card fcard fcard--wait" aria-busy="true" /> : (
        <>
          <p class="idetail__state">
            <span class={`ichip ichip--${s.card}`} data-testid="skin-state">{STATE_WORD[s.card]}</span>
            <span class="small" data-testid="skin-headline">{s.headline}</span>
          </p>
          <section class={`card fcard${s.stale ? ' icard--stale' : ''}`} data-testid="skin-summary">
            <span class="icard__detail">{s.detail}</span>
            <a class="btn btn--primary btn--block" href="#/markers/bioage/skin-check" data-testid="skin-take">Take this week’s check</a>
            <span class="icard__foot"><span>Next check: <b>{s.nextCheck}</b></span><span>{s.latest ? `Last check ${day(s.latest.date)}` : 'No check yet'}</span></span>
          </section>
          {s.first && s.latest && s.first.id !== s.latest.id && (
            <section class="card fcard" data-testid="skin-side-by-side">
              <span class="fcard__title"><HeadIcon f="age" />Side by Side</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <Photo check={s.first} label="First check" />
                <Photo check={s.latest} label="Latest" />
              </div>
              <span class="small">The same aligned crop each week, so the same patch of skin sits in the same place.</span>
            </section>
          )}
          <Signs s={s} />
          <Drivers checks={d.checks} />
          {s.actions.length > 0 && (
            <section class="card fcard" data-testid="skin-actions">
              <span class="icard__todo"><span class="eyebrow">What to do</span><ol>{s.actions.map((a) => <li key={a}>{a}</li>)}</ol></span>
            </section>
          )}
          <Routine profile={d.profile} />
          <section class="card fcard">
            <span class="fcard__title"><HeadIcon f="evidence" />Why It Matters</span>
            <span class="icard__why">{r.why}</span>
            <span class="ievidence">
              <span class="ievidence__tier">{r.evidence} evidence</span>
              {r.sources.map((x, i) => <span key={x.url}>{i > 0 && ' · '}<a href={x.url} target="_blank" rel="noopener noreferrer">{x.label}</a></span>)}
            </span>
            <span class="small">Not part of your biological age. A skin age estimate shows only if it passes its test on your own dated photos (<a href={SRC.leeSkin.url} target="_blank" rel="noopener noreferrer">phone grading</a> is rough).</span>
          </section>
          <a class="card fcard" href="#/markers/bioage/skin-check" data-testid="skin-to-checks">
            <span class="fcard__head"><span class="fcard__title"><HeadIcon f="age" />Your Noise and Every Check</span><span aria-hidden="true">›</span></span>
            <span class="small">{s.count} {s.count === 1 ? 'check' : 'checks'} so far{d.session ? `, noise measured ${day(d.session.startedAt)}` : ', noise not measured yet'}.</span>
          </a>
        </>
      )}
    </main>
  );
}
