import { addDays, mondayOf, weekdayOf } from '../train/plan';

/** The week a review opens on: this week, except on Monday, when last week has just ended. */
export function defaultReviewMonday(today: string): string {
  const mon = mondayOf(today);
  return weekdayOf(today) === 'mon' ? addDays(mon, -7) : mon;
}

export const reviewKey = (mon: string) => `review.${mon}`;
