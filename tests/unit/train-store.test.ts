import { beforeEach, describe, expect, it } from 'vitest';
import { personalDb } from '../../src/data/personal';
import { getSetting, setSetting } from '../../src/data/settings';
import { dayType } from '../../src/train/plan';
import { loadTrain, migrateDays, removeMatch, setDayType, upsertMatch } from '../../src/train/store';

beforeEach(async () => {
  await personalDb().settings.clear();
});

describe('match days: one store for Today and Train', () => {
  it('Today › Match saves a match for the date; Train edits the same entry', async () => {
    await setDayType('2026-12-10', 'match');
    let t = await loadTrain();
    expect(t.matches).toEqual([{ date: '2026-12-10', firstServe: '10:00' }]);
    expect(dayType('2026-12-10', t)).toBe('match');
    await upsertMatch({ date: '2026-12-10', firstServe: '18:00' }); // Train › Match day
    t = await loadTrain();
    expect(t.matches).toEqual([{ date: '2026-12-10', firstServe: '18:00' }]);
    await setDayType('2026-12-10', 'match'); // pressing Match again keeps the first serve
    expect((await loadTrain()).matches[0]!.firstServe).toBe('18:00');
  });
  it('Training or Rest from Today removes that date’s match; the usual week again clears both', async () => {
    await upsertMatch({ date: '2026-12-10', firstServe: '18:00' });
    await upsertMatch({ date: '2026-12-12', firstServe: '09:00' });
    await setDayType('2026-12-10', 'rest');
    let t = await loadTrain();
    expect(t.matches.map((m) => m.date)).toEqual(['2026-12-12']);
    expect(dayType('2026-12-10', t)).toBe('rest');
    await setDayType('2026-12-10', null);
    t = await loadTrain();
    expect(t.dayFor).toBeNull();
    expect(dayType('2026-12-10', t)).toBeNull();
  });
  it('saving a match for a date with a training or rest change wins over it; a moved date replaces the old one', async () => {
    await setDayType('2026-12-12', 'training');
    await upsertMatch({ date: '2026-12-12', firstServe: '09:00' });
    let t = await loadTrain();
    expect(t.dayFor).toBeNull();
    expect(dayType('2026-12-12', t)).toBe('match');
    await upsertMatch({ date: '2026-12-13', firstServe: '09:00' }, '2026-12-12');
    t = await loadTrain();
    expect(t.matches.map((m) => m.date)).toEqual(['2026-12-13']);
    await removeMatch('2026-12-13');
    expect((await loadTrain()).matches).toEqual([]);
  });
  it('migrates v1.6.0 data: the single match and a match set from Today both land in the list', async () => {
    await setSetting('train.match', { date: '2026-12-12', firstServe: '18:00' });
    await setSetting('plan.dayFor', { date: '2026-12-10', type: 'match', firstServe: '10:00' });
    const before = await loadTrain(); // read time already agrees
    expect(before.matches.map((m) => `${m.date} ${m.firstServe}`)).toEqual(['2026-12-10 10:00', '2026-12-12 18:00']);
    await migrateDays();
    expect(await getSetting('train.matches', null)).toEqual([{ date: '2026-12-10', firstServe: '10:00' }, { date: '2026-12-12', firstServe: '18:00' }]);
    expect(await getSetting('plan.dayFor', 'x')).toBeNull();
    await migrateDays(); // nothing left to do
    expect((await loadTrain()).matches).toHaveLength(2);
  });
});
