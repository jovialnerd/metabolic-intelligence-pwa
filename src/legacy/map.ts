/**
 * The BioAge dashboard's supplement inputs (SUPP_MAP, 63 items) → v08 ingredient ids.
 * Matched by name against the workbook's ingredient names and v04 names, then checked by
 * hand (e.g. "Cocoa (raw)" → I43 non-alkalised powder, "Fenugreek" 5 g → I23 seed powder).
 */
export const LEGACY_TO_V08: Record<string, string> = {
  in_nmn: 'I19', in_resv: 'I47', in_ptero: 'I48', in_berb: 'I16', in_caakg: 'I26', in_tmg: 'I22', in_spermidine: 'I51',
  in_coq10: 'I33', in_pqq: 'I67', in_alcar: 'I27', in_creatine: 'I01', in_ala: 'I20',
  in_sulfo: 'I09', in_nac: 'I21', in_curcumin: 'I17', in_astax: 'I28', in_egcg: 'I52', in_gse: 'I04', in_vitc: 'I08',
  in_beta_alanine: 'I02', in_benfotiamine: 'I56', in_quercetin: 'I49', in_fisetin: 'I50',
  in_citrulline: 'I03', in_arginine: 'I44', in_beetroot: 'I10', in_ginkgo: 'I54',
  in_ashwa: 'I18', in_rhodiola: 'I30', in_fenugreek: 'I23', in_maca: 'I62', in_ginseng: 'I63', in_zinc: 'I12',
  in_omega3_supp: 'I06', in_vitd: 'I11', in_spirulina: 'I24', in_chlorella: 'I25', in_apigenin: 'I65',
  in_collagen: 'I15', in_taurine: 'I29', in_mag: 'I07',
  in_cocoa: 'I43', in_pomegranate: 'I45', in_acai: 'I64', in_camu: 'I59', in_moringa: 'I53', in_turmeric: 'I61', in_cinnamon: 'I32',
  in_clove: 'I66', in_rosemary: 'I57', in_bilberry: 'I68', in_rutin: 'I31',
  in_glutamine: 'I55', in_theanine: 'I37', in_leucine: 'I46', in_hmb: 'I38', in_glucosamine: 'I58', in_hyaluronic: 'I35', in_msm: 'I36',
  in_lutein: 'I14', in_probiotic: 'I40', in_chromium: 'I60', in_selenium: 'I13'
};

/** Units of the dashboard's dose inputs: milligrams, except where the input says otherwise. */
export const LEGACY_UNITS: Record<string, string> = { in_vitd: 'IU', in_probiotic: 'as entered' };
