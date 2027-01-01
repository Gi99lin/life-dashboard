import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySportUpdate, DEFAULT_SPORT_STATE, loadSportState, saveSportState } from '../sportState.js';

test('loadSportState returns defaults when file is missing', () => {
  const state = loadSportState(join(tmpdir(), 'non-existent-sport-state-2027.json'));
  assert.equal(state.targets.home_per_week, 2);
  assert.equal(state.targets.penalty_rub, 2000);
  assert.equal(state.targets.penalty_fund, 'Фонд подарков');
  assert.equal(state.milestones.length, 3);
  assert.deepEqual(state.checkins, []);
});

test('applySportUpdate upserts checkin, weigh_in, penalty, and freeze_week', () => {
  let state = applySportUpdate(DEFAULT_SPORT_STATE, {
    checkin: {
      date: '2027-01-04',
      waist_cm: 92,
      pullups: 5,
      dips_or_pushups: 14,
      leg_raises: 10,
      best_lap_s: 34.82,
      lap_delta_s: 1.4,
      weight_kg: 84.5,
      track: 'Маяк',
    },
    penalty: {
      week_iso: '2027-W02',
      missed: 1,
      amount_rub: 2000,
      paid: false,
    },
    freeze_week: '2027-W05',
  });

  assert.equal(state.checkins.length, 1);
  assert.equal(state.manual_weigh_ins.length, 1);
  assert.equal(state.penalties[0].amount_rub, 2000);
  assert.deepEqual(state.frozen_weeks, ['2027-W05']);

  // Update same date and remove freeze
  state = applySportUpdate(state, {
    checkin: { date: '2027-01-04', pullups: 6 },
    penalty: { week_iso: '2027-W02', paid: true },
    freeze_week: { week_iso: '2027-W05', active: false },
  });

  assert.equal(state.checkins.length, 1);
  assert.equal(state.checkins[0].pullups, 6);
  assert.equal(state.checkins[0].waist_cm, 92);
  assert.equal(state.penalties[0].paid, true);
  assert.deepEqual(state.frozen_weeks, []);
});

test('saveSportState persists and reloads JSON', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sport-state-test-'));
  const filePath = join(dir, 'sport_state.json');
  try {
    const updated = applySportUpdate(DEFAULT_SPORT_STATE, {
      weigh_in: { date: '2027-01-05', weight_kg: 84.1, body_fat_pct: 21.0 },
    });
    saveSportState(filePath, updated);
    const loaded = loadSportState(filePath);
    assert.deepEqual(loaded.manual_weigh_ins, [{ date: '2027-01-05', weight_kg: 84.1, body_fat_pct: 21.0 }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
