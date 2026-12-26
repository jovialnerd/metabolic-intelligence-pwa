import { describe, expect, it } from 'vitest';
import type { Session, SleepStagesRow, WorkoutHrRow } from '../../src/data/db';
import {
  backTo,
  bySport,
  clock,
  dayPulse,
  dayStrip,
  firstDay,
  fiveMinute,
  hm,
  lastEight,
  leadOf,
  liveWorkouts,
  minutesInto,
  monthAt,
  monthFrom,
  monthMotion,
  nounOf,
  pulseScale,
  shareCardOf,
  startMonth,
  startWeek,
  usualOf,
  vsKm,
  vsPeak,
  weekAt,
  weekMotion,
  weekSpan,
  workoutKcal,
  workoutsOn
} from '../../src/today/motion';

/**
 * Daily activity from Health Connect (Phase 7, revised 21 December; 1.10.0-alpha.51): distance, or the peak heart rate
 * where a workout has none; your usual by sport. Made-up values shaped like boards 117–121.
 */

let id = 0;
const HIKE = 'polar:Hiking';
const VOLLEY = 'polar:Beach volley';
const GYM = 'polar:Strength training';
const RIDE = 'polar:Cycling';
const w = (date: string, kind: string, o: Partial<Session> = {}): Session => ({ id: ++id, source: 'polar', start: `${date}T10:05:00-05:00`, durationMin: 60, kind, ...o });

// your 9 hikes before today's (the last 8 make 9.4 km), today's, Thursday's and Tuesday's games
const before = [8.1, 9.6, 10.4, 7.9, 8.8, 12.0, 9.4, 9.4, 9.4];
const hikeDays = ['2026-11-14', '2026-11-18', '2026-11-21', '2026-11-28', '2026-12-02', '2026-12-05', '2026-12-09', '2026-12-12', '2026-12-16'];
const peaks = [149, 151, 146, 156, 148, 147, 150, 145];
const volleyDays = ['2026-11-12', '2026-11-19', '2026-11-26', '2026-12-03', '2026-12-08', '2026-12-10', '2026-12-13', '2026-12-15'];
const S: Session[] = [
  ...before.map((km, i) => w(hikeDays[i]!, HIKE, { distanceM: km * 1000, hrMax: 135 + i })),
  ...peaks.map((bpm, i) => w(volleyDays[i]!, VOLLEY, { hrMax: bpm, hrAvg: 125 })),
  w('2026-12-15', GYM, { start: '2026-12-15T18:00:00-05:00', hrMax: 148, durationMin: 65, kcal: 430, kcalKind: 'active', kcalTotal: 520 }),
  w('2026-12-17', VOLLEY, { hrMax: 152, hrAvg: 128, durationMin: 112, kcal: 1010, kcalKind: 'active', kcalTotal: 1150 }),
  w('2026-12-20', HIKE, { distanceM: 11_200, hrMax: 141, hrAvg: 118, durationMin: 125, kcal: 1050, kcalKind: 'active', kcalTotal: 1190, externalId: 'hc:w20' })
];
const live = liveWorkouts(S);

describe('distance, or the peak: the day’s number', () => {
  it('shows the kilometres of a workout with distance, and the peak of one without', () => {
    expect(leadOf(workoutsOn(live, '2026-12-20'))).toMatchObject({ kind: 'km', km: 11.2, count: 1, sport: { name: 'Hiking' } });
    expect(leadOf(workoutsOn(live, '2026-12-17'))).toMatchObject({ kind: 'peak', bpm: 152, sport: { name: 'Beach volley' } });
    expect(leadOf(workoutsOn(live, '2026-12-18'))).toBeNull();
  });

  it('adds up a day’s kilometres; with none, takes the day’s highest peak', () => {
    const two = liveWorkouts([w('2026-12-06', HIKE, { distanceM: 8000 }), w('2026-12-06', RIDE, { start: '2026-12-06T15:00:00-05:00', distanceM: 22_500, hrMax: 160 })]);
    expect(leadOf(workoutsOn(two, '2026-12-06'))).toMatchObject({ kind: 'km', km: 30.5, count: 2, sport: { name: 'Cycling' } });
    // on the 15th, beach volley (145) and strength (148): the higher peak
    expect(leadOf(workoutsOn(live, '2026-12-15'))).toMatchObject({ kind: 'peak', bpm: 148, sport: { name: 'Strength training' } });
  });
});

describe('your usual, by sport', () => {
  it('is the middle of the sport’s 8 workouts before the day, once there are 3', () => {
    expect(usualOf(live, HIKE, '2026-12-20', 'km')).toEqual({ value: 9.4, n: 8 });
    expect(usualOf(live, VOLLEY, '2026-12-17', 'peak')).toEqual({ value: 149, n: 8 }); // 148.5, to the nearest beat
    expect(usualOf(live, HIKE, '2026-11-21', 'km')).toBeNull(); // two before it
    expect(usualOf(live, HIKE, '2026-11-28', 'km')).toEqual({ value: 9.6, n: 3 });
    // the day itself and later days are not part of it
    expect(usualOf(live, HIKE, '2026-12-21', 'km')!.value).toBe(9.4);
  });

  it('says the difference in words, never as a percentage', () => {
    const u = usualOf(live, HIKE, '2026-12-20', 'km');
    expect(vsKm(11.2, 'Hiking', u)).toBe('1.8 km more than your usual hike, 9.4');
    expect(vsKm(8.0, 'Hiking', u)).toBe('1.4 km less than your usual hike, 9.4');
    expect(vsKm(9.42, 'Hiking', u)).toBe('The same as your usual hike, 9.4');
    expect(vsKm(5, 'Other outdoor', { value: 6, n: 3 })).toBe('1.0 km less than your usual for Other outdoor, 6.0');
    expect(vsKm(5, 'Hiking', null)).toBe('Your usual shows after 3 hikes');
    expect(vsPeak(152, { value: 149, n: 8 })).toBe('3 above your usual peak, 149');
    expect(vsPeak(140, { value: 149, n: 8 })).toBe('9 below your usual peak, 149');
    expect(vsPeak(149, { value: 149, n: 8 })).toBe('The same as your usual peak, 149');
    expect(vsPeak(150, null)).toBe('Your usual peak shows after 3 workouts of this sport');
    expect(['Hiking', 'Road cycling', 'Jogging', 'Walking', 'Beach volley'].map(nounOf)).toEqual(['hike', 'ride', 'run', 'walk', null]);
  });
});

describe('today’s strip (board 117)', () => {
  const stages: SleepStagesRow[] = [{ key: 'hc:n20', date: '2026-12-20', start: '2026-12-19T23:52:00-05:00', segs: [[0, 3600, 'l'], [3600, 9000, 'd'], [9000, 26_280, 'r']] }];
  const curve: WorkoutHrRow = { key: 'hc:w20', start: '2026-12-20T10:05:00-05:00', step: 5, bpm: Array.from({ length: 125 * 12 }, (_, i) => Math.round(100 + 41 * Math.exp(-(((i - 700) / 80) ** 2)))) };

  it('holds last night from midnight, and today’s workout with its distance and curve', () => {
    const s = dayStrip('2026-12-20', stages, new Map(), new Map(), S, [curve]);
    expect(s.sleep[0]).toEqual({ from: 0, to: 52, stage: 'l' });
    expect(s.sleep.at(-1)!.to).toBeCloseTo(430, 6); // waking at 07:10
    expect(s.workouts).toHaveLength(1);
    const h = s.workouts[0]!;
    expect([h.from, h.to, h.name, h.km, h.hrMax, h.hrAvg]).toEqual([605, 730, 'Hiking', 11.2, 141, 118]);
    expect(h.hr).toHaveLength(125);
    expect(h.peakAt).toBeCloseTo(605 + 58, 6);
    expect(workoutKcal(s.workouts)).toEqual({ all: 1190, active: 1050 });
  });

  it('reads stored local times and formats hours', () => {
    expect(minutesInto('2026-12-20', '2026-12-19T23:52:00-05:00')).toBe(-8);
    expect(clock(-8)).toBe('23:52');
    expect(hm(438)).toBe('7 h 18');
  });
});

describe('the week, the month and by sport (boards 118–120)', () => {
  const asleep = new Map([['2026-12-14', 25_320], ['2026-12-20', 26_280]]);

  it('counts Monday to today: kilometres, peaks, and days without a workout', () => {
    const wk = weekMotion('2026-12-20', S, asleep)!;
    expect(wk.mon).toBe('2026-12-14');
    expect(wk.days.map((d) => (d.lead ? (d.lead.kind === 'km' ? `${d.lead.km} km` : `peak ${d.lead.bpm}`) : null))).toEqual([null, 'peak 148', '9.4 km', 'peak 152', null, null, '11.2 km']);
    expect(wk.days.at(-1)!.today).toBe(true);
    expect(wk.totals).toEqual({ km: 20.6, far: 2, count: 5, minutes: 60 + 65 + 60 + 112 + 125, kcal: { all: 520 + 1150 + 1190, active: 430 + 1010 + 1050 } });
    expect(wk.sleepAvgS).toBe((25_320 + 26_280) / 2);
  });

  it('shows last week while this week has no workout yet, and nothing with neither', () => {
    const wk = weekMotion('2026-12-21', S, new Map())!;
    expect([wk.mon, wk.last]).toEqual(['2026-12-14', true]);
    expect(weekMotion('2027-02-01', S, new Map())).toBeNull();
  });

  it('marks the month’s days with distance or peak, week by week up to today', () => {
    const m = monthMotion('2026-12-20', S, asleep)!;
    expect(m.lead).toBe(1); // 1 December 2026 is a Tuesday
    const c = (day: number) => m.cells[day - 1]!;
    expect(c(2).lead).toMatchObject({ kind: 'km', km: 8.8 });
    expect(c(3).lead).toMatchObject({ kind: 'peak', bpm: 156 });
    expect(c(20)).toMatchObject({ today: true, lead: { kind: 'km', km: 11.2 } });
    expect(c(21)).toMatchObject({ later: true, lead: null });
    expect(m.totals.km).toBe(60.2);
    expect(m.weeks.map((x) => [x.label, x.km, x.count])).toEqual([['1–6 Dec', 20.8, 3], ['7–13 Dec', 18.8, 5], ['14–20 Dec', 20.6, 5]]);
    expect(m.weeks.reduce((a, x) => a + x.count, 0)).toBe(m.totals.count);
  });

  it('groups the month by sport, with the same usual as the tiles', () => {
    const g = bySport('2026-12-20', S);
    expect(g.distance.map((r) => [r.name, r.count, r.km, r.usual?.value])).toEqual([['Hiking', 6, 60.2, 9.4]]);
    expect(g.peak.map((r) => [r.name, r.count, r.highest, r.usual?.value])).toEqual([['Beach volley', 6, 156, 149], ['Strength training', 1, 148, undefined]]);
    const eight = lastEight(S, HIKE, 'km');
    expect(eight.points.map((p) => p.value)).toEqual([10.4, 7.9, 8.8, 12.0, 9.4, 9.4, 9.4, 11.2]);
    expect(eight.usual).toEqual(usualOf(live, HIKE, '2026-12-20', 'km'));
  });
});

describe('the dial and the week’s heart-rate lane (boards 122, 123, 127; 1.10.0-alpha.52)', () => {
  it('draws heart rate in 5-minute steps that keep each step’s highest, so the peak survives', () => {
    const hr: [number, number][] = [[600, 100], [601, 104], [602, 141], [603, 120], [604, 118], [605, 119], [609, 125], [610, 90]];
    expect(fiveMinute(hr)).toEqual([[600, 141], [605, 125], [610, 90]]);
    expect(fiveMinute([])).toEqual([]);
  });

  it('takes each day’s highest-peak workout, with its average when there is one', () => {
    const ws = [
      { kind: GYM, name: 'Strength training', start: '2026-12-15T18:00:00', minutes: 52, km: null, hrMax: 136, hrAvg: 112 },
      { kind: VOLLEY, name: 'Beach volley', start: '2026-12-15T20:00:00', minutes: 95, km: null, hrMax: 158, hrAvg: 128 }
    ];
    expect(dayPulse(ws)).toEqual({ w: ws[1], peak: 158, avg: 128 });
    expect(dayPulse([{ ...ws[0]!, hrAvg: undefined }])).toEqual({ w: { ...ws[0]!, hrAvg: undefined }, peak: 136, avg: null });
    expect(dayPulse([{ kind: HIKE, name: 'Hiking', start: '2026-12-16T10:00:00', minutes: 120, km: 9.4 }])).toBeNull();
  });

  it('sets a scale in steps of 20 that holds every bar and usual, with room above the highest peak', () => {
    // the reference week: peaks 158, 136, 157; averages 128, 112, 129; usual peaks 149 and 138
    expect(pulseScale([158, 128, 149, 136, 112, 138, 157, 129, 149])).toEqual({ lo: 100, hi: 180, grid: [100, 120, 140, 160, 180] });
    expect(pulseScale([152, 128, 149])).toEqual({ lo: 120, hi: 180, grid: [120, 140, 160, 180] });
    // never below 40, and at least 40 bpm tall
    expect(pulseScale([50, 44])).toEqual({ lo: 40, hi: 80, grid: [40, 60, 80] });
  });
});

describe('swiping between days, weeks and months, and the week to share (1.10.0-alpha.53)', () => {
  const asleep = new Map([['2026-12-14', 25_320], ['2026-12-20', 26_280]]);

  it('goes back as far as the first stored workout or night, and no further', () => {
    expect(firstDay(S, asleep)).toBe('2026-11-12');
    expect(firstDay(S, new Map([['2026-11-01', 25_000]]))).toBe('2026-11-01');
    expect(firstDay([], new Map())).toBeNull();
    expect(backTo('2026-12-21', '2026-11-12', 'day')).toBe(-39);
    expect(backTo('2026-12-21', '2026-11-12', 'week')).toBe(-6); // 9 November to 21 December
    expect(backTo('2026-12-21', '2026-11-12', 'month')).toBe(-1);
    expect(backTo('2027-01-04', '2026-11-12', 'month')).toBe(-2);
    expect(backTo('2026-12-21', null, 'week')).toBe(0);
    expect(backTo('2026-12-21', '2026-12-21', 'day')).toBe(0);
  });

  it('builds any week by its distance from this one, with the same numbers as before', () => {
    expect(startWeek('2026-12-20', S, asleep)).toBe(0);
    expect(startWeek('2026-12-21', S, new Map())).toBe(-1);
    expect(startWeek('2027-02-01', S, new Map())).toBeNull();
    const last = weekAt('2026-12-21', -1, S, asleep);
    expect([last.mon, last.last]).toEqual(['2026-12-14', true]);
    expect(last).toEqual(weekMotion('2026-12-21', S, asleep));
    const two = weekAt('2026-12-21', -2, S, asleep);
    expect([two.mon, two.last, two.days.some((d) => d.today || d.later)]).toEqual(['2026-12-07', false, false]);
    expect(two.totals.count).toBe(5); // 8, 9, 10, 12 and 13 December
    expect(weekSpan('2026-12-28')).toBe('28 Dec–3 Jan');
  });

  it('builds any month by its distance from this one', () => {
    expect(monthFrom('2026-12-21', -1)).toBe('2026-11');
    expect(monthFrom('2026-01-05', -1)).toBe('2025-12');
    expect(monthFrom('2026-01-05', -13)).toBe('2024-12');
    expect(startMonth('2026-12-20', S, asleep)).toBe(0);
    expect(startMonth('2027-01-01', S, asleep)).toBe(-1);
    const nov = monthAt('2026-12-21', -1, S, asleep);
    expect([nov.month, nov.cells.length, nov.cells.some((c) => c.today || c.later)]).toEqual(['2026-11', 30, false]);
    expect(nov.totals.count).toBe(7); // hikes on 14, 18, 21 and 28 November; games on 12, 19 and 26
    expect(monthAt('2026-12-20', 0, S, asleep)).toEqual(monthMotion('2026-12-20', S, asleep));
  });

  it('puts only the week’s numbers and dates on the share card', () => {
    const c = shareCardOf(weekAt('2026-12-20', 0, S, asleep));
    expect(c).toEqual({
      span: '14–20 Dec',
      big: '20.6',
      unit: 'km',
      sub: '7 h 02 moving · peak 152 · 2,490 active kcal',
      days: [
        { label: 'M 14', peak: null, avg: null, km: null, rest: true, later: false },
        { label: 'T 15', peak: 148, avg: null, km: null, rest: false, later: false }, // the gym session, without an average, beat the game's 145
        { label: 'W 16', peak: 143, avg: null, km: 9.4, rest: false, later: false },
        { label: 'T 17', peak: 152, avg: 128, km: null, rest: false, later: false },
        { label: 'F 18', peak: null, avg: null, km: null, rest: true, later: false },
        { label: 'S 19', peak: null, avg: null, km: null, rest: true, later: false },
        { label: 'S 20', peak: 141, avg: 118, km: 11.2, rest: false, later: false }
      ]
    });
    // a week without distance leads with its workouts
    const v = shareCardOf(weekAt('2026-12-14', -1, S.filter((x) => x.kind !== HIKE), new Map()));
    expect([v.big, v.unit]).toEqual(['3', 'workouts']);
    expect(JSON.stringify(c)).not.toMatch(/polar|hc:|externalId|source/);
  });
});
