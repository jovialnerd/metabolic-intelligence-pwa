import { describe, expect, it } from 'vitest';
import { readConst } from '../../src/legacy/js-literal';
import { dashPlans, matchIngredient, parseBullets, parseClock, parseMeal, parsePiece, slotKind, splitBullet } from '../../src/legacy/dayplan';
import { activeStack } from '../../src/stack/active';
import { buildDayPlan, DEFAULT_ANCHORS, nextWindow, type PlanInput } from '../../src/today/dayplan';
import { FOOD, FOOD_SOURCES, playLines, proteinDay, proteinMeal } from '../../src/today/food';
import { METABOLIC_HTML } from './import-fixtures';
import { pack } from './pack';

const consts = Object.fromEntries(['TRAINING_DAY', 'MATCH_DAY', 'REST_DAY'].map((c) => [c, readConst(METABOLIC_HTML, c).value]));
const dash = dashPlans({ consts }, pack);
const active = activeStack(pack, { mode: 'full', gate: true }, [], '2026-12-10');
const base = (over: Partial<PlanInput>): PlanInput => ({ type: 'training', anchors: DEFAULT_ANCHORS, active, pack, weightKg: 82, ...over });
const win = (plan: ReturnType<typeof buildDayPlan>, label: string) => plan.windows.find((w) => w.label === label);
const ids = (plan: ReturnType<typeof buildDayPlan>, label: string) => win(plan, label)?.entries.map((e) => e.id) ?? [];

describe('dashboard day plans (parser)', () => {
  it('reads slot labels and clock times as the dashboard writes them', () => {
    expect(slotKind('WAKING')).toBe('wake');
    expect(slotKind('BREAK FAST')).toBe('breakfast');
    expect(slotKind('PRE-WORKOUT')).toBe('pre');
    expect(slotKind('1HR PRE')).toBe('final');
    expect(slotKind('POST-WO')).toBe('post');
    expect(slotKind('PRE-SLEEP')).toBe('winddown');
    expect(slotKind('MATCH')).toBe('activity');
    expect(slotKind('DAILY TOTALS: lots')).toBeNull();
    expect(parseClock('6:30 AM')).toBe('06:30');
    expect(parseClock('3:30 PM')).toBe('15:30');
    expect(parseClock('12:00 PM')).toBe('12:00');
    expect(parseClock('10:00-12:00')).toBe('10:00');
  });
  it('tidies the usual meal and drops notes', () => {
    expect(parseMeal('2 OATS BOWLS + berries\n→ ~20g protein\n\n★ COOKING: none')).toBe('2 oats bowls + berries → ~20g protein');
    expect(parseMeal('— NO SOLID FOOD —\nHydration only')).toBe('No solid food; hydration only');
    expect(parseMeal('— FASTED —\n(no food yet)')).toBe('Fasted (no food yet)');
  });
  it('splits bullets into items, keeping qualified doses together', () => {
    expect(parseBullets('MORNING:\n• A 1g\n  (more)\n★ B 2g ★\n★ HEADER:\n• C')).toEqual(['A 1g (more)', 'B 2g ★', 'C']);
    expect(splitBullet('Benfotiamine 300mg · Rosemary 300mg')).toEqual(['Benfotiamine 300mg', 'Rosemary 300mg']);
    expect(splitBullet('Rutin 250mg + Hesperidin 500mg ★')).toEqual(['Rutin 250mg', 'Hesperidin 500mg ★']);
    expect(splitBullet('Vitamin D3 4000IU + K2 200mcg (MK-7)')).toEqual(['Vitamin D3 4000IU', 'K2 200mcg (MK-7)']);
    expect(splitBullet('Omega-3 2g EPA + 1g DHA')).toEqual(['Omega-3 2g EPA + 1g DHA']);
    expect(parsePiece('Omega-3 2g EPA + 1g DHA')).toMatchObject({ name: 'Omega-3', dose: '2 g EPA + 1 g DHA' });
    expect(parsePiece('BEETROOT 8-10g verified ★ (DOUBLED)')).toMatchObject({ name: 'Beetroot', dose: '8–10 g', note: '' });
    expect(parsePiece('Glutamine 15-20g ★ (IF HEAT ≥30°C)')).toMatchObject({ dose: '15–20 g', note: 'If heat ≥30°C' });
    expect(parsePiece('K2 200mcg (MK-7)')).toMatchObject({ dose: '200 µg' });
    expect(parsePiece('Quercetin 500mg ★ All stages + senolytic')?.note).toBe(''); // claims are left out
    expect(parsePiece('Creatine actively trapping ✓')).toBeNull();
    expect(parsePiece('Optional: easily digestible carbs')).toBeNull();
    expect(parsePiece('Maca 2g (optional — weak evidence)')).toMatchObject({ optional: true, note: 'Optional' });
  });
  it('matches names to v08 ingredients, or none', () => {
    expect(matchIngredient('nmn', pack)?.id).toBe('I19');
    expect(matchIngredient('l-citrulline-malate', pack)?.id).toBe('I03');
    expect(matchIngredient('beetroot-maintenance-dose', pack)?.id).toBe('I10');
    expect(matchIngredient('mg-glycinate', pack)?.id).toBe('I07');
    expect(matchIngredient('mg-l-threonate', pack)).toBeUndefined();
    expect(matchIngredient('glutathione', pack)).toBeUndefined();
  });
  it('reads the three plans from a snapshot; totals rows and L-arginine notes are skipped', () => {
    expect(dash.training?.map((s) => s.kind)).toEqual(['wake', 'breakfast', 'pre', 'activity', 'afternoon', 'winddown']);
    expect(dash.training?.[5]?.items.map((i) => i.key)).toEqual(['mg-l-threonate']);
    expect(dash.match).toHaveLength(3);
    expect(dash.rest?.[0]?.clock).toBe('10:00');
    expect(dashPlans(null, pack)).toEqual({});
  });
});

describe('food targets', () => {
  it('scales by weight and says g/kg without one', () => {
    expect(proteinMeal(82)).toBe('Protein 25–33 g');
    expect(proteinMeal(null)).toBe('Protein 0.3–0.4 g/kg');
    expect(proteinDay(82)).toBe('Protein ≈ 115–164 g today');
    expect(playLines(82, '14:30')).toEqual([
      'Carbs 30–60 g per hour of play; up to 90 g/h past 2.5 h',
      'Next match within 8 h: carbs about 82–98 g an hour for up to 4 h after each match',
      'Sodium in drinks if play runs past 2 h, or you sweat heavily or salty',
      'Drink to thirst; 0.4–0.8 L an hour suits most',
      'A second caffeine dose only before 14:30'
    ]);
  });
  it('keeps a checked DOI with every source', () => {
    expect(Object.values(FOOD_SOURCES).map((s) => s.doi)).toEqual(['10.1249/MSS.0000000000000852', '10.3390/nu17030498', '10.1007/s13668-024-00554-8']);
    expect(FOOD.carbsPlay).toEqual([30, 60]);
  });
});

describe('day plan engine', () => {
  it('training day, 17:30 session: beetroot pre-loads, caffeine is skipped before bed, recovery meal and dinner merge', () => {
    const plan = buildDayPlan(base({ session: { time: '17:30', min: 90 } }));
    expect(plan.windows.map((w) => `${w.time} ${w.label}`)).toEqual(['07:30 Breakfast', '12:30 Lunch', '15:00 Pre-load', '17:30 Session', '19:15 Recovery dinner', '21:45 Wind-down']);
    expect(ids(plan, 'Pre-load')).toEqual(['I10']);
    expect(plan.skipped).toEqual([{ id: 'I69', name: 'Caffeine 200 mg', why: '16:30 is within 8 h of your 22:30 bedtime (the data pack: none within 8 h of bedtime; the sleep studies point to about 9 h).' }]);
    const rd = win(plan, 'Recovery dinner')!;
    expect(rd.merged).toEqual(['dinner']);
    expect(rd.note).toBe('Recovery meal and dinner merged: they fall within 45 min');
    expect(rd.food).toEqual(['Protein 25–33 g and carbs to refill']);
    expect(ids(plan, 'Recovery dinner')).toEqual(expect.arrayContaining(['I05', 'I06', 'I11', 'I33']));
    expect(ids(plan, 'Wind-down')).toEqual(expect.arrayContaining(['I21'])); // NAC, away from training
    expect(plan.moved.some((m) => m.startsWith('NAC'))).toBe(true);
    expect(plan.chips).toEqual(['Session 17:30 · 90 min', 'Bed 22:30', 'Protein ≈ 115–164 g today']);
    expect(win(plan, 'Lunch')?.food).toEqual(['Protein 25–33 g, plus carbs for the session']);
  });
  it('training day, 08:00 session: caffeine is kept, and breakfast moves after the session', () => {
    const plan = buildDayPlan(base({ session: { time: '08:00', min: 90 } }));
    expect(plan.skipped).toEqual([]);
    expect(plan.windows.map((w) => `${w.time} ${w.label}`)).toEqual(['06:30 Pre-session', '08:00 Session', '09:45 Breakfast and recovery meal', '12:30 Lunch', '19:30 Dinner', '21:45 Wind-down']);
    expect(ids(plan, 'Pre-session')).toEqual(['I10', 'I69']);
  });
  it('match day, 12:00 first serve: lunch items move, caffeine an hour before, a cut-off for a second dose', () => {
    const plan = buildDayPlan(base({ type: 'match', firstServe: '12:00' }));
    expect(plan.windows.map((w) => `${w.time} ${w.label}`)).toEqual(['07:30 Breakfast', '09:00 Pre-match meal', '11:00 Final hour', '11:35 Warm-up and weigh-in', '12:00 Between matches', 'After Post-match recovery', '19:30 Dinner', '21:45 Wind-down']);
    expect(ids(plan, 'Pre-match meal')).toEqual(['I10']);
    expect(ids(plan, 'Final hour')).toEqual(['I69']);
    expect(ids(plan, 'Post-match recovery')).toEqual(expect.arrayContaining(['I05', 'I02']));
    expect(ids(plan, 'Dinner')).toEqual(expect.arrayContaining(['I12', 'I17', 'I23', 'I32']));
    expect(plan.moved[0]).toBe('No lunch window before a 12:00 first serve: Beta-Alanine to post-match, Zinc Picolinate to dinner, Curcumin to dinner, Fenugreek Seeds Powder to dinner, Ceylon Cinnamon Powder to dinner.');
    expect(plan.caffeineUntil).toBe('14:30');
    expect(win(plan, 'Between matches')?.food.at(-1)).toBe('A second caffeine dose only before 14:30');
    expect(win(plan, 'Post-match recovery')?.food[1]).toMatch(/125–150%/);
    // beta-alanine: half at breakfast, half after play
    expect(win(plan, 'Breakfast')?.entries.find((e) => e.id === 'I02')?.dose).toBe('2 g');
  });
  it('match day, late first serve: a lunch window comes back', () => {
    const plan = buildDayPlan(base({ type: 'match', firstServe: '17:00' }));
    expect(plan.windows.some((w) => w.label === 'Lunch')).toBe(true);
    expect(plan.moved.some((m) => m.startsWith('No lunch'))).toBe(false);
    expect(plan.skipped.map((s) => s.id)).toEqual(['I69']); // 16:00 is within 8 h of 22:30
  });
  it('rest day: caffeine and beetroot off, whey with lunch; the eating window is optional', () => {
    const plan = buildDayPlan(base({ type: 'rest' }));
    expect(plan.skipped.map((s) => s.id)).toEqual(['I10', 'I69']);
    expect(plan.windows.map((w) => `${w.time} ${w.label}`)).toEqual(['07:30 Breakfast', '13:00 Lunch', '19:00 Dinner', '21:45 Wind-down']);
    expect(ids(plan, 'Lunch')).toContain('I05');
    const fasted = buildDayPlan(base({ type: 'rest', fast: { on: true, breakFast: '11:00', lastMeal: '18:00' }, recoveryCount: 2 }));
    expect(fasted.windows.map((w) => `${w.time} ${w.label}`)).toEqual(['11:00 Break-fast', '14:30 Lunch', '15:00 Recovery', '18:00 Last meal', '21:45 Wind-down']);
    expect(fasted.chips[0]).toBe('Eating 11:00–18:00');
  });
  it('your choices per day type win: beetroot back on a rest day, caffeine off on a match day', () => {
    const rest = buildDayPlan(base({ type: 'rest', overrides: { I10: 'lunch' } }));
    expect(ids(rest, 'Lunch')).toContain('I10');
    expect(rest.skipped.map((s) => s.id)).toEqual(['I69']);
    const match = buildDayPlan(base({ type: 'match', firstServe: '12:00', overrides: { I69: 'off' } }));
    expect(match.skipped).toEqual([{ id: 'I69', name: 'Caffeine 200 mg', why: 'Off on match days in Stack › Timing.' }]);
    expect(match.caffeineUntil).toBeNull();
  });
  it('dashboard items: only those the stack does not cover, tagged against v08', () => {
    const plan = buildDayPlan(base({ session: { time: '10:00', min: 90 }, dash: dash.training! }));
    const wake = win(plan, 'On waking')!;
    expect(wake.entries.map((e) => [e.name, e.dose, e.tag])).toEqual([
      ['NMN', '250 mg', 'Dashboard · no grade · not in your stack'], // pack v10: NMN has no usable 2024–26 grade
      ['TMG', '500 mg', 'Dashboard · grade B · held out by the NSF gate']
    ]);
    expect(wake.meal).toBe('Fasted');
    expect(wake.mealFrom).toBe('dashboard');
    const all = plan.windows.flatMap((w) => w.entries);
    expect(all.find((e) => e.name === 'Mg L-Threonate')?.tag).toBe('Dashboard · not in the data pack');
    expect(all.some((e) => e.id === 'dash:omega-3' || e.id === 'dash:caffeine')).toBe(false); // the stack covers them
    expect(plan.covered).toBeGreaterThanOrEqual(2);
    expect(all.find((e) => e.name === 'Maca')).toMatchObject({ optional: true, why: 'Optional' });
    expect(plan.windows.find((w) => w.id === 'breakfast')?.meal).toBe('2 oats bowls + berries → ~20g protein');
    // your own note wins over the dashboard's
    const mine = buildDayPlan(base({ session: { time: '10:00', min: 90 }, dash: dash.training!, meals: { breakfast: 'Porridge' } }));
    expect(mine.windows.find((w) => w.id === 'breakfast')).toMatchObject({ meal: 'Porridge', mealFrom: 'you' });
  });
  it('dashboard afternoon items move to lunch when an evening session leaves no afternoon', () => {
    const plan = buildDayPlan(base({ session: { time: '17:30', min: 90 }, dash: dash.training! }));
    expect(ids(plan, 'Lunch')).toContain('dash:quercetin');
    expect(plan.moved).toContain('Dashboard afternoon items move to lunch: 4 h after the session would fall after bedtime.');
  });
  it('dashboard caffeine and beetroot follow the same day rules', () => {
    const core = activeStack(pack, { mode: 'core', gate: true }, [], '2026-12-10');
    const match = buildDayPlan(base({ type: 'match', firstServe: '18:00', active: core, dash: dash.match! }));
    expect(match.windows.flatMap((w) => w.entries).some((e) => e.id === 'dash:small-caffeine')).toBe(false);
    const rest = buildDayPlan(base({ type: 'rest', active: core, dash: dash.rest! }));
    expect(rest.windows.flatMap((w) => w.entries).some((e) => e.id.includes('beetroot'))).toBe(false);
    expect(ids(rest, 'Lunch')).toContain('dash:ginkgo');
  });
  it('without a weight, food lines use g/kg', () => {
    const plan = buildDayPlan(base({ weightKg: null }));
    expect(win(plan, 'Lunch')?.food[0]).toBe('Protein 0.3–0.4 g/kg, plus carbs for the session');
  });
  it('the next window is the first unfinished one from now', () => {
    const plan = buildDayPlan(base({}));
    expect(nextWindow(plan, 12 * 60 + 50, () => false)?.label).toBe('Lunch'); // 20 min late still counts
    expect(nextWindow(plan, 13 * 60 + 30, () => false)?.label).toBe('Pre-load');
    expect(nextWindow(plan, 23 * 60, () => false)?.label).toBe('Breakfast');
    expect(nextWindow(plan, 13 * 60, (w) => w.label !== 'Wind-down')?.label).toBe('Wind-down');
  });
});
