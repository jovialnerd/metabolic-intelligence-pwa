import { describe, expect, it } from 'vitest';
import { titleCase } from '../../src/ui/title';

describe('card titles in title case (1.10.0-alpha.27)', () => {
  it.each([
    ['Core metabolic capacities', 'Core Metabolic Capacities'],
    ['8 capacities', '8 Capacities'],
    ['Values in your BioAge dashboard', 'Values in Your BioAge Dashboard'],
    ['Daily totals vs upper limit', 'Daily Totals vs Upper Limit'],
    ['In this stack · grade A · B · C', 'In This Stack · Grade A · B · C'],
    ['What to measure, and what has moved', 'What to Measure, and What Has Moved'],
    ['How’s your body feeling?', 'How’s Your Body Feeling?'],
    ['Heart-rate zones', 'Heart-Rate Zones'],
    ['Check-in undone', 'Check-In Undone'],
    ['Aerobic capacity (VO₂max)', 'Aerobic Capacity (VO₂max)'],
    ['hs-CRP', 'hs-CRP'],
    ['Inputs: what is due', 'Inputs: What Is Due'],
    ['Profile & inputs', 'Profile & Inputs'],
    ['Age 25 · You · your age', 'Age 25 · You · Your Age'],
    ['Sign in', 'Sign In'],
    ['A day to remember', 'A Day to Remember'],
    ['Monthly field tests · tier F', 'Monthly Field Tests · Tier F'],
    ['Today’s plan', 'Today’s Plan'],
    ['Withings’ own estimate', 'Withings’ Own Estimate'],
    ['Blood pressure', 'Blood Pressure'],
    ['Supplement doses (stack.csv)', 'Supplement Doses (stack.csv)'],
    ['e.g. a test', 'e.g. a Test']
  ])('%s → %s', (a, b) => expect(titleCase(a)).toBe(b));

  it('is idempotent', () => {
    for (const t of ['Core Metabolic Capacities', 'Values in Your BioAge Dashboard', 'Heart-Rate Zones']) expect(titleCase(t)).toBe(t);
  });
});
