/** Whether this build carries the lifestyle pack (staging builds only, 1.10.0-alpha.59); no engine code is loaded. */
export const hasLifestyle = (): boolean => __LIFESTYLE__ !== null;

/** Answer keys (src/lifestyle/inputs.ts has their meaning), here so Inbox can tell what is due without the engine. */
export const SAFETY_ANSWERS = ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin'] as const;
export const HABIT_ANSWERS = ['smoke', 'vape', 'daylight', 'screens', 'upf', 'veg', 'waist'] as const;
export const CHECKIN_ANSWERS = ['phq2', 'gad2', 'lonely'] as const;
/** The habits check and the check-in come back every 30 days once the safety check is done (Inbox, boards 143–144). */
export const MONTH_DAYS = 30;

/** Days since any of these keys was last answered (null: never). */
export function sinceAnswered(answers: readonly { key: string; date: string }[], keys: readonly string[], today: string): number | null {
  const last = answers.filter((a) => keys.includes(a.key)).map((a) => a.date).sort().pop();
  if (!last) return null;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000);
}

/** What the Playbook asks for this month: nothing until the safety check is done. */
export function playbookDue(answers: readonly { key: string; date: string }[], today: string): { habits: boolean; checkin: boolean } {
  if (!SAFETY_ANSWERS.every((k) => answers.some((a) => a.key === k))) return { habits: false, checkin: false };
  const due = (keys: readonly string[]) => {
    const d = sinceAnswered(answers, keys, today);
    return d === null || d >= MONTH_DAYS;
  };
  return { habits: due(HABIT_ANSWERS), checkin: due(CHECKIN_ANSWERS) };
}
