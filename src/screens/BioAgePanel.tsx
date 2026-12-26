import { titleCase } from '../ui/title';
import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { lazyPart } from '../app/lazy';
import type { MarkerLog } from '../data/db';
import { bioAgeEntries, deltaText, type BioAgeEntry } from '../markers/bioage';
import { useMarkerRows, useProfile } from '../markers/data';
import { formatDay } from '../markers/dates';
import { ageOn } from '../markers/profile';
import { localDay } from '../ui/day';
import { Icon } from './TodayCards';

const HOURGLASS = 'M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2';

/** "PhenoAge and KDM: 9 Dec 2026 · DEXA: 9 Dec 2026, heuristic" (no source words since 1.10.0-alpha.67). */
function sources(entries: BioAgeEntry[]): string {
  const groups = new Map<string, BioAgeEntry[]>();
  for (const e of entries) {
    const k = `${e.kind}|${e.date}|${e.heuristic}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return [...groups.values()]
    .map((g) => `${g.map((e) => e.name).join(' and ')}: ${formatDay(g[0]!.date)}${g[0]!.heuristic ? ', heuristic' : ''}`)
    .join(' · ');
}

function tone(delta: number): string {
  return Math.abs(delta) < 0.5 ? 'btile__delta btile__delta--same' : delta < 0 ? 'btile__delta' : 'btile__delta btile__delta--old';
}

/** My Focus: the Vascular age tile, loaded on first use (it brings the vascular model, outside the start-up bundle). */
const VTile = lazyPart<{ rows: MarkerLog[] }>(() => import('./VascularTile').then((m) => m.VascularTile));
/** Staging only, until Skin's Phase 3 passes: the Skin tile beside them. */
const STile = import.meta.env.MODE === 'staging' ? lazyPart(() => import('./SkinTile').then((m) => m.SkinTile)) : null;

/** Each method's age as a large tile, with its difference from calendar age; in My Focus, vascular age beside them. */
/**
 * `compact` (My Focus): factual data only, with each tile's source and date; the sources and method notes stay on the
 * Bio-age tab and in Markers › Bio-age.
 */
export function BioAgePanel({ entries, calendar, eyebrow, link, rows, compact, children }: { entries: BioAgeEntry[]; calendar: number | null; eyebrow: string; link?: boolean; rows?: MarkerLog[]; compact?: boolean; children?: ComponentChildren }) {
  const labs = entries.filter((e) => !e.heuristic);
  const younger = labs.length > 0 && labs.every((e) => e.delta <= -0.5);
  return (
    <section class="card bio" aria-labelledby="bio-h" data-testid="bioage-card">
      <div class="card__head">
        <span class="eyebrow bio__eyebrow"><Icon d={HOURGLASS} size={16} />{titleCase(eyebrow)}</span>
        {link && <a class="headlink" href="#/markers/bioage" data-testid="bioage-link">Details ›</a>}
      </div>
      <h2 id="bio-h">{younger ? 'Your Blood Work Reads Younger Than Your Years' : 'Your Biological Age'}</h2>
      {calendar !== null && (
        <p class="bio__cal">Calendar age <b data-testid="bio-calendar">{calendar.toFixed(1)}</b></p>
      )}
      <div class="btiles">
        {entries.map((e) => (
          <div key={e.id} class={`btile btile--${e.id}`} data-testid={`bio-${e.id}`}>
            <span class="btile__name">{e.name}</span>
            <span class="btile__age">{e.age.toFixed(1)}<small> y</small></span>
            <span class={tone(e.delta)}>{deltaText(e.delta)}</span>
            {e.heuristic && <span class="btile__note">heuristic</span>}
            {compact && <span class="btile__note">{formatDay(e.date)}</span>}
          </div>
        ))}
        {rows && <VTile rows={rows} />}
        {rows && STile && <STile />}
      </div>
      {!compact && <p class="small">{sources(entries)}. Differences use your age on each date.</p>}
      {!compact && children}
    </section>
  );
}

/** Today: the same tiles, shown once any method has a value; `empty` shows a short card before that. */
export function BioAgeCard({ empty, compact }: { empty?: boolean; compact?: boolean }) {
  const rows = useMarkerRows();
  const profile = useProfile();
  const today = localDay();
  const entries = useMemo(() => (rows && profile ? bioAgeEntries(rows, profile, today) : []), [rows, profile, today]);
  if (!profile || entries.length === 0) {
    if (!empty) return null;
    if (!rows || !profile) return <div class="card fcard fcard--wait fcard--short" aria-hidden="true" />;
    return (
      <a class="card fcard" href="#/markers/bioage" data-testid="bioage-empty">
        <span class="fcard__head">
          <span class="fcard__title"><Icon d={HOURGLASS} size={20} class="tone-sleep" />Biological Age</span>
          <span class="fcard__more">Details ›</span>
        </span>
        <span class="small">{compact ? 'No method has a value yet' : 'No method has the measured values it needs yet. Map › Bio-age lists what each one is missing.'}</span>
      </a>
    );
  }
  return <BioAgePanel entries={entries} calendar={ageOn(profile, today)} eyebrow="Biological age" link rows={rows ?? undefined} compact={compact} />;
}
