/** The signals pack (tools/build-signals.mjs, schema/signals.schema.json; 1.10.0-alpha.75). Texts as the workbook wrote them. */
export interface SkinBand {
  from: number;
  to: number;
  source: string | null;
  n: number | null;
  mean: number | null;
  sd: number | null;
  /** "Rating possible…" for 18 to 70; "Show only, no rating…" or "No comparison…" outside. */
  use: string | null;
}
export interface EarlySignal {
  id: string;
  /** "Early signal: mixed", or "Below 3", "No independent trial". */
  signal: string;
  direction: string | null;
  total: number;
  recent: number | null;
  older: number | null;
  trials: number | null;
  reviews: number | null;
  show: string | null;
  forms: string | null;
  safety: string | null;
  /** PubMed IDs of the studies that count. */
  studies: string[];
}
export interface SignalsPack {
  schema: 1;
  pack: string;
  source: { workbook: string; sha256: string };
  counts: Record<string, number>;
  /** Skin AGE reading: average = slope × age + start; the bands by age; the guide (without "What it predicts"). */
  skin: { slope: number; start: number; bands: SkinBand[]; guide: Array<{ label: string; text: string }> };
  early: EarlySignal[];
}
