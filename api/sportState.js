import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';

export const DEFAULT_SPORT_STATE = {
  targets: {
    home_per_week: 2,
    karting_per_week: 2,
    penalty_rub: 2000,
    penalty_fund: 'Фонд подарков',
  },
  milestones: [
    { weeks: 4, label: 'Гоночные перчатки + подшлемник' },
    { weeks: 8, label: 'Защита рёбер' },
    { weeks: 12, label: 'Свой шлем / блок с тренером' },
  ],
  checkins: [],
  penalties: [],
  frozen_weeks: [],
  manual_weigh_ins: [],
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_SPORT_STATE));
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function sanitizeText(value, maxLen = 200) {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim();
  return text ? text.slice(0, maxLen) : undefined;
}

function upsertByKey(list, key, entry) {
  const idx = list.findIndex((item) => item && item[key] === entry[key]);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...entry };
  } else {
    list.push(entry);
  }
  list.sort((a, b) => String(a[key] || '').localeCompare(String(b[key] || '')));
}

export function loadSportState(filePath) {
  const base = cloneDefaults();
  if (!filePath || !existsSync(filePath)) return base;

  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf-8'));
    if (!raw || typeof raw !== 'object') return base;
    return {
      targets: { ...base.targets, ...(raw.targets && typeof raw.targets === 'object' ? raw.targets : {}) },
      milestones: Array.isArray(raw.milestones) && raw.milestones.length ? raw.milestones : base.milestones,
      checkins: Array.isArray(raw.checkins) ? raw.checkins : [],
      penalties: Array.isArray(raw.penalties) ? raw.penalties : [],
      frozen_weeks: Array.isArray(raw.frozen_weeks) ? raw.frozen_weeks : [],
      manual_weigh_ins: Array.isArray(raw.manual_weigh_ins) ? raw.manual_weigh_ins : [],
    };
  } catch {
    return base;
  }
}

export function saveSportState(filePath, state) {
  const dir = dirname(filePath);
  if (dir && !existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
}

export function applySportUpdate(currentState, body = {}) {
  const next = loadSportState(null);
  Object.assign(next, JSON.parse(JSON.stringify(currentState || next)));

  if (body.checkin && typeof body.checkin === 'object') {
    const c = body.checkin;
    const date = sanitizeText(c.date, 20) || new Date().toISOString().slice(0, 10);
    const entry = { date };
    const numericFields = [
      'waist_cm',
      'pullups',
      'dips_or_pushups',
      'leg_raises',
      'best_lap_s',
      'lap_delta_s',
      'weight_kg',
    ];
    for (const field of numericFields) {
      const val = toFiniteNumber(c[field]);
      if (val !== undefined) entry[field] = val;
    }
    const track = sanitizeText(c.track, 80);
    const note = sanitizeText(c.note, 240);
    if (track) entry.track = track;
    if (note) entry.note = note;

    upsertByKey(next.checkins, 'date', entry);

    if (entry.weight_kg !== undefined) {
      upsertByKey(next.manual_weigh_ins, 'date', {
        date,
        weight_kg: entry.weight_kg,
      });
    }
  }

  if (body.weigh_in && typeof body.weigh_in === 'object') {
    const w = body.weigh_in;
    const date = sanitizeText(w.date, 20) || new Date().toISOString().slice(0, 10);
    const weight_kg = toFiniteNumber(w.weight_kg);
    if (weight_kg !== undefined && weight_kg > 0) {
      const entry = { date, weight_kg };
      const body_fat_pct = toFiniteNumber(w.body_fat_pct);
      if (body_fat_pct !== undefined) entry.body_fat_pct = body_fat_pct;
      upsertByKey(next.manual_weigh_ins, 'date', entry);
    }
  }

  if (body.penalty && typeof body.penalty === 'object') {
    const p = body.penalty;
    const week_iso = sanitizeText(p.week_iso, 16);
    if (week_iso) {
      const missed = toFiniteNumber(p.missed);
      const amount_rub = toFiniteNumber(p.amount_rub);
      const entry = { week_iso };
      if (missed !== undefined) entry.missed = Math.max(0, Math.round(missed));
      if (amount_rub !== undefined) entry.amount_rub = Math.max(0, Math.round(amount_rub));
      if (typeof p.paid === 'boolean') entry.paid = p.paid;
      const note = sanitizeText(p.note, 200);
      if (note) entry.note = note;
      upsertByKey(next.penalties, 'week_iso', entry);
    }
  }

  if (body.freeze_week) {
    const weekIso = typeof body.freeze_week === 'string'
      ? sanitizeText(body.freeze_week, 16)
      : sanitizeText(body.freeze_week.week_iso, 16);
    if (weekIso) {
      const remove = typeof body.freeze_week === 'object' && body.freeze_week.active === false;
      const set = new Set(next.frozen_weeks);
      if (remove) {
        set.delete(weekIso);
      } else {
        set.add(weekIso);
      }
      next.frozen_weeks = [...set].sort();
    }
  }

  if (body.targets && typeof body.targets === 'object') {
    const allowed = ['home_per_week', 'karting_per_week', 'penalty_rub'];
    for (const k of allowed) {
      const v = toFiniteNumber(body.targets[k]);
      if (v !== undefined && v >= 0) next.targets[k] = v;
    }
    const fund = sanitizeText(body.targets.penalty_fund, 80);
    if (fund) next.targets.penalty_fund = fund;
  }

  if (Array.isArray(body.milestones) && body.milestones.length) {
    const cleaned = body.milestones
      .map((m) => ({
        weeks: toFiniteNumber(m?.weeks),
        label: sanitizeText(m?.label, 120),
      }))
      .filter((m) => m.weeks !== undefined && m.weeks > 0 && m.label)
      .sort((a, b) => a.weeks - b.weeks);
    if (cleaned.length) next.milestones = cleaned;
  }

  return next;
}
