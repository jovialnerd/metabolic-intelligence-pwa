import { snapshotObservations } from '../../legacy/values';
import { readConst, type JsValue } from '../../legacy/js-literal';
import { LEGACY_UNITS } from '../../legacy/map';
import type { LegacyKind, LegacySnapshot, ProtocolItem } from '../../legacy/snapshot';
import type { ParsedImport, SourceAdapter } from '../types';

/**
 * The two old dashboards (saved HTML pages), imported once as dated snapshots kept on this
 * device: their saved form values and the reference data in their scripts. The scripts are
 * read as plain data by a literal parser and never run.
 *
 * - "Personalized Cellular Homeostasis Dashboard" (the BioAge dashboard): profile, labs,
 *   DEXA, 63 supplement doses, cell systems, biology text.
 * - "Metabolic Intelligence Dashboard" (June 2026): day plans, RFD protocols, timing rules.
 */

const KINDS: { kind: LegacyKind; title: RegExp; label: string; consts: string[] }[] = [
  {
    kind: 'bioage',
    title: /Personalized Cellular Homeostasis Dashboard/i,
    label: 'BioAge dashboard',
    consts: ['SYSTEMS', 'SUPP_MAP', 'AGING_DATA', 'PERFORMANCE_DATA', 'TIMELINE_DATA', 'VICIOUS_CYCLES']
  },
  {
    kind: 'metabolic',
    title: /Metabolic Intelligence Dashboard/i,
    label: 'Metabolic Intelligence dashboard',
    consts: ['MATCH_DAY', 'TRAINING_DAY', 'REST_DAY', 'QUICK_REF', 'RFD_PROTOCOLS', 'CHANGES', 'SUPERFOODS', 'PATHWAY_TIMING']
  }
];

function kindOf(head: string | undefined): (typeof KINDS)[number] | null {
  const title = /<title>([^<]*)<\/title>/i.exec(head ?? '')?.[1] ?? '';
  return KINDS.find((k) => k.title.test(title)) ?? null;
}

function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m?.[1];
}

/** Form inputs with an id starting "in_", as saved in the page. */
export function readInputs(html: string): LegacySnapshot['inputs'] {
  const out: LegacySnapshot['inputs'] = {};
  for (const m of html.matchAll(/<input\b[^>]*\bid="(in_[A-Za-z0-9_]+)"[^>]*>/g)) {
    const tag = m[0];
    const value = attr(tag, 'value');
    if (value === undefined) continue;
    const def = attr(tag, 'data-default');
    out[m[1]!] = def === undefined ? { value } : { value, default: def };
  }
  return out;
}

function protocolFrom(map: JsValue | undefined, inputs: LegacySnapshot['inputs']): ProtocolItem[] {
  if (!Array.isArray(map)) return [];
  const out: ProtocolItem[] = [];
  for (const s of map) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
    const id = String(s.input ?? '');
    const raw = inputs[id]?.value;
    const dose = raw === undefined ? NaN : Number(raw);
    if (!id || !Number.isFinite(dose)) continue;
    out.push({ inputId: id, name: String(s.name ?? id), category: String(s.cat ?? ''), dose, unit: LEGACY_UNITS[id] ?? 'mg' });
  }
  return out;
}

export const dashboard: SourceAdapter = {
  id: 'dashboard',
  label: 'Old dashboard',

  recognise(src) {
    if (src.kind !== 'csv') return 0;
    return kindOf(src.head) ? 0.95 : 0;
  },

  summarise(src) {
    const k = kindOf(src.head);
    if (k?.kind === 'bioage')
      return {
        title: 'BioAge dashboard',
        lines: [
          'Your BioAge dashboard: profile and body values, lab values, DEXA, 63 supplement doses, cell systems and the biology text.',
          'It is kept on this phone as a dated snapshot, read once; nothing you have entered here is overwritten.'
        ]
      };
    return {
      title: 'Metabolic Intelligence dashboard',
      lines: [
        'Your Metabolic Intelligence dashboard: match-day, training-day and rest-day plans, RFD protocols and its timing rules.',
        'It is kept on this phone as a dated snapshot, read once; nothing you have entered here is overwritten.'
      ]
    };
  },

  async parse(src): Promise<ParsedImport> {
    const name = src.names[0] ?? '';
    const html = await src.readText(name);
    const k = kindOf(html.slice(0, 8192));
    if (!k) throw new Error('Not one of the two dashboards this app reads.');
    const inputs = readInputs(html);
    const consts: Record<string, JsValue> = {};
    const warnings: string[] = [];
    for (const c of k.consts) {
      const r = readConst(html, c);
      if (r.error) warnings.push(`Could not read ${r.error}.`);
      else consts[c] = r.value;
    }
    const protocol = k.kind === 'bioage' ? protocolFrom(consts.SUPP_MAP, inputs) : [];
    const title = /<title>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? k.label;
    const snapshot: LegacySnapshot = { kind: k.kind, title, fileName: src.fileName, importedAt: new Date().toISOString(), inputs, protocol, consts };
    return {
      source: 'dashboard',
      sourceLabel: k.label,
      fileName: src.fileName,
      rowsRead: Object.keys(inputs).length + Object.keys(consts).length,
      observations: snapshotObservations(snapshot),
      sessions: [],
      snapshots: [snapshot],
      skipped: [],
      warnings
    };
  }
};
