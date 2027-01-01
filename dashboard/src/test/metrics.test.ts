import { describe, expect, it } from 'vitest';
import {
  buildTrendSeries,
  computeReadinessDrivers,
  computeSportSnapshot,
  pearson,
  summarizeTrendSeries,
} from '../lib/metrics';
import type { MetricsPayload } from '../types/api';

describe('metrics helpers', () => {
  it('computes pearson correlation and handles small/flat inputs', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBe(1);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBe(-1);
    expect(pearson([1, 2], [2, 4])).toBeNull();
    expect(pearson([5, 5, 5], [1, 2, 3])).toBeNull();
  });

  it('computes readiness drivers sorted by |r|', () => {
    const data: MetricsPayload = {
      days: {
        '2026-12-01': { date: '2026-12-01', readiness: { score: 60 }, garmin: { sleep_hours: 6, steps: 5000 } },
        '2026-12-02': { date: '2026-12-02', readiness: { score: 70 }, garmin: { sleep_hours: 7, steps: 7000 } },
        '2026-12-03': { date: '2026-12-03', readiness: { score: 80 }, garmin: { sleep_hours: 8, steps: 6000 } },
        '2026-12-04': { date: '2026-12-04', readiness: { score: 90 }, garmin: { sleep_hours: 9, steps: 6500 } },
      },
    };
    const drivers = computeReadinessDrivers(data);
    expect(drivers[0].key).toBe('sleep');
    expect(drivers[0].r).toBe(1);
  });

  it('builds and summarizes trend series', () => {
    const data: MetricsPayload = {
      days: {
        '2026-12-01': { date: '2026-12-01', manual: { mood: 3 }, garmin: { sleep_hours: 6.5, body_battery_max: 60 } },
        '2026-12-02': { date: '2026-12-02', manual: { mood: 5 }, garmin: { sleep_hours: 8.5, body_battery_max: 80 } },
      },
    };
    const series = buildTrendSeries(data, 7);
    const summary = summarizeTrendSeries(series);
    expect(summary.mood?.avg).toBe(4);
    expect(summary.mood?.dir).toBe('up');
    expect(summary.sleep?.avg).toBe(7.5);
    expect(summary.energy?.avg).toBe(70);
  });

  it('computes Sport 2027 snapshot with streak, freeze, penalties, and weight delta', () => {
    const data: MetricsPayload = {
      days: {
        '2026-12-14': {
          date: '2026-12-14',
          week_iso: '2026-W51',
          weekday: 'Пн',
          garmin: { activities: [{ name: 'Силовая дома', category: 'home_strength' }], weight_kg: 84.5 },
        },
        '2026-12-17': {
          date: '2026-12-17',
          week_iso: '2026-W51',
          weekday: 'Чт',
          garmin: { activities: [{ name: 'База дома', category: 'home_strength' }], weight_kg: 84.3 },
        },
        '2026-12-28': {
          date: '2026-12-28',
          week_iso: '2026-W53',
          weekday: 'Пн',
          garmin: {
            activities: [
              { name: 'База дома', category: 'home_strength' },
              { name: 'Картинг', category: 'karting' },
            ],
            weight_kg: 83.2,
          },
        },
      },
      meta: {
        sport_auto: { current_week_iso: '2026-W53' },
        sport_state: {
          frozen_weeks: ['2026-W52'],
          penalties: [{ week_iso: '2026-W50', amount_rub: 2000, paid: false }],
          checkins: [{ date: '2026-12-28', waist_cm: 91, pullups: 6, dips_or_pushups: 15, leg_raises: 12 }],
        },
      },
    };

    const snap = computeSportSnapshot(data);
    expect(snap.homeDone).toBe(1);
    expect(snap.kartDone).toBe(1);
    expect(snap.greenStreak).toBe(1);
    expect(snap.unpaidPenaltyTotal).toBe(2000);
    expect(snap.latestCheckin?.waist_cm).toBe(91);
  });
});
