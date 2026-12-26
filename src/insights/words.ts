import type { CardState } from './engine';

/** The state words on every insight card, and on the Skin tile and detail. */
export const STATE_WORD: Record<CardState, string> = {
  win: 'Accomplishment',
  improve: 'To be improved',
  clinician: 'Talk to a clinician',
  steady: 'Steady',
  waiting: 'Waiting for data'
};
