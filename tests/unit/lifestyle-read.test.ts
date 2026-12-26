import { afterEach, describe, expect, it } from 'vitest';
import { personalDb } from '../../src/data/personal';
import { setSetting } from '../../src/data/settings';
import { readAdapterData } from '../../src/lifestyle/read';

/** The database reader behind the input adapter (lifestyle phase 1). Made-up rows only. */
afterEach(async () => {
  for (const t of personalDb().tables) await t.clear();
});

describe('lifestyle reader', () => {
  it('reads live rows of the last 3 years, height whenever typed, answers, profile and goals', async () => {
    const db = personalDb();
    const old = await db.markerLogs.add({ metric: 'ldl', date: '2026-06-01', value: 3.4, unit: 'mmol/L', source: 'lab', tier: 'R' });
    await db.markerLogs.bulkAdd([
      { metric: 'ldl', date: '2026-06-01', value: 3.1, unit: 'mmol/L', source: 'lab', tier: 'R', supersedes: old },
      { metric: 'height', date: '2019-01-01', value: 1.8, unit: 'm', source: 'manual', tier: 'F' },
      { metric: 'weight', date: '2020-01-01', value: 90, unit: 'kg', source: 'withings', tier: 'F' }
    ]);
    await db.sessions.add({ start: '2026-12-20T07:00:00', kind: 'polar:Yoga', durationMin: 30, source: 'polar' });
    await db.lifestyleAnswers.add({ key: 'daylight', value: 40, date: '2026-12-01' });
    await setSetting('profile', { birthDate: '1961-05-04' });
    await setSetting('setup', { picks: ['longevity'], sports: [], polar: [], has: [] });

    const d = await readAdapterData('2026-12-21');
    expect(d.birthDate).toBe('1961-05-04');
    expect(d.goals).toEqual(['Healthy long life', 'No goal set']);
    expect(d.logs.filter((l) => l.metric === 'ldl').map((l) => l.value)).toEqual([3.1]);
    expect(d.logs.some((l) => l.metric === 'height')).toBe(true);
    expect(d.logs.some((l) => l.metric === 'weight')).toBe(false);
    expect(d.sessions).toHaveLength(1);
    expect(d.answers).toHaveLength(1);
  });

  it('works with an empty phone', async () => {
    const d = await readAdapterData('2026-12-21');
    expect(d).toMatchObject({ birthDate: null, ageAt: null, goals: ['No goal set', 'No goal set'], logs: [], sessions: [], answers: [] });
  });
});
