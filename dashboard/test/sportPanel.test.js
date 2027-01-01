import { describe, expect, it } from 'vitest';
import { computeSportSnapshot, renderSportPanel } from '../src/components/SportPanel.js';

describe('SportPanel', () => {
  it('computes weekly counts, frozen-preserving streak, weight delta, milestone, and penalties', () => {
    const data = {
      days: {
        // 2026-W52 (before frozen W53): 2 home workouts
        '2026-12-21': {
          date: '2026-12-21', weekday: 'Пн', week_iso: '2026-W52',
          garmin: { weight_kg: 85.0, activities: [{ category: 'home_strength' }] },
        },
        '2026-12-24': {
          date: '2026-12-24', weekday: 'Чт', week_iso: '2026-W52',
          garmin: { weight_kg: 84.8, activities: [{ category: 'home_strength' }] },
        },
        // 2026-W53: frozen (0 workouts, must NOT break streak)
        '2026-12-28': {
          date: '2026-12-28', weekday: 'Пн', week_iso: '2026-W53',
          garmin: { weight_kg: 84.6, activities: [] },
        },
        // 2027-W01: 2 home workouts + 1 karting
        '2027-01-04': {
          date: '2027-01-04', weekday: 'Пн', week_iso: '2027-W01',
          garmin: { weight_kg: 84.2, activities: [{ category: 'home_strength' }] },
        },
        '2027-01-06': {
          date: '2027-01-06', weekday: 'Ср', week_iso: '2027-W01',
          garmin: { weight_kg: 84.0, activities: [{ category: 'karting' }] },
        },
        '2027-01-07': {
          date: '2027-01-07', weekday: 'Чт', week_iso: '2027-W01',
          garmin: { weight_kg: 83.8, activities: [{ category: 'home_strength' }] },
        },
      },
      meta: {
        sport_state: {
          frozen_weeks: ['2026-W53'],
          penalties: [
            { week_iso: '2026-W51', amount_rub: 2000, paid: false },
            { week_iso: '2026-W50', amount_rub: 2000, paid: true },
          ],
          checkins: [
            { date: '2027-01-07', waist_cm: 91, pullups: 5, dips_or_pushups: 14, leg_raises: 10, best_lap_s: 34.82, lap_delta_s: 1.4, track: 'Маяк' },
          ],
        },
      },
    };

    const snap = computeSportSnapshot(data);
    expect(snap.weekIso).toBe('2027-W01');
    expect(snap.homeDone).toBe(2);
    expect(snap.homeDays).toEqual(['Пн', 'Чт']);
    expect(snap.kartDone).toBe(1);
    expect(snap.kartDays).toEqual(['Ср']);
    expect(snap.greenStreak).toBe(2);
    expect(snap.nextMilestone.weeks).toBe(4);
    expect(snap.weightAvg7d).toBeCloseTo(84.4, 1);
    expect(snap.unpaidPenaltyTotal).toBe(2000);
    expect(snap.penaltyFund).toBe('Фонд подарков');

    const container = { className: '', innerHTML: '' };
    renderSportPanel(container, data);
    expect(container.innerHTML).toContain('Спорт 2027');
    expect(container.innerHTML).toContain('2/2');
    expect(container.innerHTML).toContain('1/2');
    expect(container.innerHTML).toContain('91 см');
    expect(container.innerHTML).toContain('5 / 14 / 10');
    expect(container.innerHTML).toContain('34.82с');
    expect(container.innerHTML).toContain('Фонд подарков');
    expect(container.innerHTML).toContain('Гоночные перчатки + подшлемник');
    expect(container.innerHTML).not.toContain('NaN');
    expect(container.innerHTML).not.toContain('undefined');
  });

  it('renders cleanly with empty data without NaN or undefined', () => {
    const container = { className: '', innerHTML: '' };
    renderSportPanel(container, { days: {}, meta: {} });
    expect(container.className).toBe('sport-panel');
    expect(container.innerHTML).toContain('Спорт 2027');
    expect(container.innerHTML).toContain('0/2');
    expect(container.innerHTML).toContain('ждём S400');
    expect(container.innerHTML).not.toContain('NaN');
    expect(container.innerHTML).not.toContain('undefined');
  });
});
