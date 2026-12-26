import { signal } from '@preact/signals';
import { MainHead } from './MainHead';

/**
 * Map (navigation build 3, 1.10.0-alpha.43; design boards 95 and 96): one tab for what Health Score, Body, Bio-age,
 * Markers, Systems, Metabolism and Network showed apart, seen through four lenses. The header is the one of Today
 * and Plan (picture, title, bell), then the lenses.
 */

export type MapLens = 'cap' | 'cats' | 'bio' | 'body';

const LENSES: readonly [MapLens, string, string][] = [
  ['cap', 'Capacities', '#/markers'],
  ['cats', 'Categories', '#/markers/cats'],
  ['bio', 'Bio-age', '#/markers/bioage'],
  ['body', 'Body', '#/markers/body']
];

/**
 * Where a category page was opened from, for its breadcrumb and Back: a capacity's id, or "cats" for the
 * Categories lens. Set by the screen that lists categories; a page opened from anywhere else picks a default.
 */
export const mapFrom = signal<string | null>(null);

export function MapHead({ current }: { current: MapLens }) {
  return (
    <>
      <MainHead title="Map" />
      <nav class="segmented segmented--links maplenses" aria-label="Map lenses" data-testid="map-lenses">
        {LENSES.map(([id, label, href]) => (
          <a key={id} href={href} aria-current={current === id ? 'page' : undefined} data-testid={`lens-${id}`}>{label}</a>
        ))}
      </nav>
    </>
  );
}

/** "Map › Athletic Drive": where you are inside a lens; every step but the last is a link. */
export function MapCrumb({ steps }: { steps: readonly [label: string, href?: string][] }) {
  return (
    <p class="mapcrumb" data-testid="map-crumb">
      {steps.map(([label, href], i) => (
        <span key={label}>
          {i > 0 && <span aria-hidden="true"> › </span>}
          {href && i < steps.length - 1 ? <a href={href}>{label}</a> : <b>{label}</b>}
        </span>
      ))}
    </p>
  );
}
