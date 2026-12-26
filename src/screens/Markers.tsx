import { subparam, subroute } from '../app/router';
import { lazyPart, lazyScreen } from '../app/lazy';
import { BioAge } from './BioAge';
import { Inputs, LabEntry } from './Inputs';
import { Profile } from './Profile';

// The import flow and its adapters load on first use (1.10.0-alpha.50), so the start-up bundle stays within budget.
const Import = lazyPart(() => import('./Import').then((m) => m.Import));

const VascularDetail = lazyScreen(() => import('./InsightCards').then((m) => m.VascularDetail));
/** Skin check (staging builds): camera, quality gates, weekly checks and the noise session; loads the face model only here. */
const SkinCheck = lazyScreen(() => import('./SkinCheck').then((m) => m.SkinCheck));
/** Skin (staging builds): where your skin stands, side by side, the signs, your weeks and routine. */
const SkinDetail = lazyScreen(() => import('./SkinDetail').then((m) => m.SkinDetail));
/** The 20 systems: opened now and then, so they load on first visit. */
const Systems = lazyScreen(() => import('./Systems').then((m) => m.Systems));
// Map (navigation build 3, 1.10.0-alpha.43): its lenses, the capacities and the categories load on first visit.
const mapChunk = () => import('./Map');
const MapHome = lazyScreen(() => mapChunk().then((m) => m.MapHome));
const MapCaps = lazyScreen(() => mapChunk().then((m) => m.MapCaps));
const MapCap = lazyScreen(() => mapChunk().then((m) => m.MapCap));
const MapCats = lazyScreen(() => mapChunk().then((m) => m.MapCats));
const MapCategory = lazyScreen(() => mapChunk().then((m) => m.MapCategory));
const MapBody = lazyScreen(() => mapChunk().then((m) => m.MapBody));
/** Add › Skin AGE reading (1.10.0-alpha.75, board 177). */
const SkinAgeEntry = lazyScreen(() => import('./SkinAge').then((m) => m.SkinAgeEntry));
/** Map › Your Values (the Markers tab before 1.10.0-alpha.43): one level down now, so it loads on first visit. */
const MarkerValues = lazyScreen(() => import('./Values').then((m) => m.MarkerValues));

export function Markers() {
  switch (subroute.value) {
    case 'import': return <Import />;
    case 'inputs': return <Inputs />;
    case 'lab': return <LabEntry />;
    case 'skinage': return <SkinAgeEntry />;
    case 'profile': return <Profile part={subparam.value} />;
    case 'systems': return <Systems />;
    case 'values': return <MarkerValues />;
    case 'caps': return <MapCaps />;
    case 'cap': return <MapCap />;
    case 'cats': return <MapCats />;
    case 'cat': return <MapCategory />;
    case 'body': return <MapBody />;
    case 'bioage': return subparam.value === 'vascular' ? <VascularDetail /> : subparam.value === 'skin' ? <SkinDetail /> : subparam.value === 'skin-check' ? <SkinCheck /> : <BioAge />;
    default: return <MapHome />;
  }
}
