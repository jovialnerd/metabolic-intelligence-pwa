/**
 * Crisis lines (1.10.0-alpha.40), checked December 2026: Canada and the US 988 (call or text; 988.ca, PHAC); UK and
 * Ireland Samaritans 116 123; Australia Lifeline 13 11 14; New Zealand 1737 (call or text). Elsewhere, the local
 * emergency number.
 */
/** The crisis line by the phone's region; the local emergency number elsewhere. */
export function crisisLine(lang = 'en'): string {
  const region = (lang.split('-')[1] ?? '').toUpperCase();
  const lines: Record<string, string> = { CA: 'call or text 988', US: 'call or text 988', GB: 'call Samaritans on 116 123', IE: 'call Samaritans on 116 123', AU: 'call Lifeline on 13 11 14', NZ: 'call or text 1737' };
  return `If you ever have thoughts of harming yourself, ${lines[region] ?? 'call your local emergency number'} now.`;
}
