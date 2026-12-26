import { describe, expect, it } from 'vitest';
import { buildAlerts, type AlertInput } from '../../src/today/alerts';

const none: AlertInput = { limits: [], backupDue: false, lastBackup: null, inputsDue: [], persist: 'persisted', updateWaiting: false, newerPack: null, review: null };

describe('warnings and notifications', () => {
  it('nothing waiting: no rows (and a pack still loading counts as no flag)', () => {
    expect(buildAlerts(none)).toEqual([]);
    expect(buildAlerts({ ...none, limits: null })).toEqual([]);
  });
  it('every kind, most urgent first, each leading where it is fixed', () => {
    const a = buildAlerts({ limits: ['Vitamin D', 'Zinc'], backupDue: true, lastBackup: '2 Nov 2026', inputsDue: ['Polar watch', 'Withings Body Scan', 'Lab results'], persist: 'not-persisted', updateWaiting: true, newerPack: 'v09', review: 'sun' });
    expect(a.map((x) => [x.id, x.tone])).toEqual([['limits', 'act'], ['backup', 'watch'], ['inputs', 'watch'], ['persist', 'watch'], ['update', 'info'], ['pack', 'info'], ['review', 'info']]);
    expect(a[0]).toEqual({ id: 'limits', tone: 'act', title: 'Stack: 2 nutrients over their upper limit', sub: 'Vitamin D and Zinc', href: '#/stack/builder' });
    expect(a[1]!.sub).toBe('Last backup 2 Nov 2026');
    expect(a[2]).toMatchObject({ title: '3 inputs due', sub: 'Polar watch, Withings Body Scan and Lab results', href: '#/markers/inputs' });
    expect(a[4]!.href).toBeUndefined(); // the Update button does it
    expect(a[6]!.title).toBe('Your Sunday review is ready');
  });
  it('words for one item, a first backup and Monday', () => {
    const a = buildAlerts({ ...none, limits: ['Magnesium'], backupDue: true, inputsDue: ['Polar watch'], review: 'mon' });
    expect(a.map((x) => x.title)).toEqual(['Stack: 1 nutrient over its upper limit', 'Backup due', '1 input due', 'Last week’s review is waiting']);
    expect(a[1]!.sub).toMatch(/^No backup yet/);
  });
});
