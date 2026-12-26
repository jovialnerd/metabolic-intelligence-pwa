import { describe, expect, it } from 'vitest';
import { cleanMorning, dayLine, MORNING_DEFAULT, mondayOf, morningEyebrow, weekLine } from '../../src/today/morning';
import type { ActionLog } from '../../src/today/action-log';

/** The morning card (Opening Today, Option A, boards 157 and 158; 1.10.0-alpha.64). */
describe('the morning card', () => {
  it('greets by the hour, with the first name when it is on', () => {
    expect(morningEyebrow(new Date(2026, 11, 23, 7, 5), 'Nova', true)).toBe('Good morning, Nova · 07:05');
    expect(morningEyebrow(new Date(2026, 11, 23, 13, 30), 'Nova', false)).toBe('Good afternoon · 13:30');
    expect(morningEyebrow(new Date(2026, 11, 23, 19, 0), '  ', true)).toBe('Good evening · 19:00');
  });
  it('names the day and its session', () => {
    expect(dayLine('training', { time: '17:30', min: 60 })).toBe('Training day: 60 min at 17:30');
    expect(dayLine('match', undefined, '10:00')).toBe('Match day: first serve 10:00');
    expect(dayLine('rest')).toBe('Rest day');
    expect(dayLine(null)).toBeNull();
  });
  it('counts the week’s days on plan before today (Nova: the week only, no streak); nothing on a Monday', () => {
    // Wednesday 23 December 2026: Monday and Tuesday have passed
    const on = (status = 'steady') => ({ status, acts: ['a', 'b', 'c'], done: ['a', 'b'] });
    const log = { '2026-12-21': on(), '2026-12-22': { status: 'steady', acts: ['a', 'b', 'c'], done: [] } } as unknown as ActionLog;
    expect(mondayOf('2026-12-23')).toBe('2026-12-21');
    expect(weekLine(log, '2026-12-23')).toBe('1 of 2 days on plan this week');
    expect(weekLine(log, '2026-12-22')).toBe('1 of 1 day on plan this week');
    expect(weekLine(log, '2026-12-21')).toBeNull();
    expect(weekLine({}, '2026-12-27')).toBe('0 of 6 days on plan this week');
  });
  it('keeps what was chosen, and turns the rest on', () => {
    expect(cleanMorning(null)).toEqual(MORNING_DEFAULT);
    expect(cleanMorning({ numbers: false, name: 'x' })).toEqual({ ...MORNING_DEFAULT, numbers: false });
  });
});
