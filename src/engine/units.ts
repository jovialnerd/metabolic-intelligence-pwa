/**
 * Unit conversions for lab values. The app stores SI units; reports in
 * conventional units are converted on entry or import.
 * Factors: molar masses (creatinine 113.12 g/mol → 88.4; glucose 180.16 g/mol → 18.016;
 * urea nitrogen 28.014 g/mol → 2.8 for BUN mg/dL → urea mmol/L) and 1 g/dL = 10 g/L.
 */
export const albuminGdlToGl = (gdl: number) => gdl * 10;
export const albuminGlToGdl = (gl: number) => gl / 10;
export const creatinineMgdlToUmol = (mgdl: number) => mgdl * 88.4;
export const creatinineUmolToMgdl = (umol: number) => umol / 88.4;
export const glucoseMgdlToMmol = (mgdl: number) => mgdl / 18.016;
export const glucoseMmolToMgdl = (mmol: number) => mmol * 18.016;
export const crpMgLToMgDl = (mgL: number) => mgL / 10;
export const bunMgdlToUreaMmol = (mgdl: number) => mgdl / 2.8;
