import type { DayEntry, GarminActivity, MetricsPayload, SportCheckin, SportMilestone } from '../types/api';

export function getDays(data: MetricsPayload | null | undefined, lastN?: number): DayEntry[] {
  const map = data?.days;
  if (!map) return [];
  const sorted = Object.values(map)
    .filter((d): d is DayEntry => Boolean(d && typeof d.date === 'string'))
    .sort((a, b) => a.date.localeCompare(b.date));
  return lastN ? sorted.slice(-lastN) : sorted;
}

export function pearson(xs: Array<number | null | undefined>, ys: Array<number | null | undefined>): number | null {
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < xs.length; i += 1) {
    const x = xs[i];
    const y = ys[i];
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      pairs.push([x, y]);
    }
  }
  if (pairs.length < 3) return null;

  const n = pairs.length;
  const mx = pairs.reduce((s, p) => s + p[0], 0) / n;
  const my = pairs.reduce((s, p) => s + p[1], 0) / n;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (const [x, y] of pairs) {
    const dx = x - mx;
    const dy = y - my;
    cov += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  if (vx === 0 || vy === 0) return null;
  return +(cov / Math.sqrt(vx * vy)).toFixed(2);
}

export interface ReadinessDriver {
  key: string;
  label: string;
  r: number;
  n: number;
}

const DRIVER_FACTORS: Array<{ key: string; label: string; get: (d: DayEntry) => number | null | undefined }> = [
  { key: 'sleep', label: 'Сон', get: (d) => d.garmin?.sleep_hours },
  { key: 'steps', label: 'Шаги', get: (d) => d.garmin?.steps },
  { key: 'code', label: 'Код', get: (d) => d.wakatime?.total_h ?? d.schedule?.hours_work },
  { key: 'mood', label: 'Настроение', get: (d) => d.manual?.mood },
  { key: 'rhr', label: 'Пульс покоя', get: (d) => d.garmin?.resting_hr },
];

export function computeReadinessDrivers(
  data: MetricsPayload,
  { window = 30, top = 4 }: { window?: number; top?: number } = {},
): ReadinessDriver[] {
  const days = getDays(data, window);
  const scores = days.map((d) => d.readiness?.score ?? null);
  const drivers: ReadinessDriver[] = [];

  for (const factor of DRIVER_FACTORS) {
    const col = days.map(factor.get);
    const r = pearson(col, scores);
    if (r === null) continue;
    const n = days.filter((d, i) => factor.get(d) != null && scores[i] != null).length;
    drivers.push({ key: factor.key, label: factor.label, r, n });
  }

  return drivers.sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, top);
}

export interface TrendSeries {
  labels: string[];
  mood: Array<number | null>;
  sleep: Array<number | null>;
  energy: Array<number | null>;
}

export function buildTrendSeries(data: MetricsPayload, count = 30): TrendSeries {
  const days = getDays(data, count);
  return {
    labels: days.map((day) => {
      const dt = new Date(`${day.date}T12:00:00`);
      return `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}`;
    }),
    mood: days.map((day) => day.manual?.mood ?? null),
    sleep: days.map((day) => day.garmin?.sleep_hours ?? day.schedule?.hours_sleep ?? null),
    energy: days.map((day) => day.readiness?.energy ?? day.garmin?.body_battery_max ?? null),
  };
}

export interface TrendStat {
  avg: number;
  delta: number;
  dir: 'up' | 'down' | 'flat';
  n: number;
}

export function summarizeTrendSeries(series: TrendSeries): {
  mood: TrendStat | null;
  sleep: TrendStat | null;
  energy: TrendStat | null;
} {
  const stat = (arr: Array<number | null>): TrendStat | null => {
    const v = arr.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
    if (!v.length) return null;
    const avg = v.reduce((a, b) => a + b, 0) / v.length;
    const half = Math.max(1, Math.floor(v.length / 2));
    const firstAvg = v.slice(0, half).reduce((a, b) => a + b, 0) / half;
    const lastAvg = v.slice(-half).reduce((a, b) => a + b, 0) / half;
    const delta = lastAvg - firstAvg;
    const threshold = Math.max(0.01, Math.abs(avg) * 0.02);
    const dir: 'up' | 'down' | 'flat' = Math.abs(delta) < threshold ? 'flat' : delta > 0 ? 'up' : 'down';
    return { avg, delta, dir, n: v.length };
  };

  return {
    mood: stat(series.mood),
    sleep: stat(series.sleep),
    energy: stat(series.energy),
  };
}

export function hasTrendData(series: TrendSeries): boolean {
  return [...series.mood, ...series.sleep, ...series.energy].some((v) => v !== null);
}

// ---- Sport 2027 (preserved from ea1be33) ----

const DEFAULT_TARGETS = {
  home_per_week: 2,
  karting_per_week: 2,
  penalty_rub: 2000,
  penalty_fund: 'Фонд подарков',
};

const DEFAULT_MILESTONES: SportMilestone[] = [
  { weeks: 4, label: 'Гоночные перчатки + подшлемник' },
  { weeks: 8, label: 'Защита рёбер' },
  { weeks: 12, label: 'Свой шлем / блок с тренером' },
];

const WD_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

function isoWeekFromDate(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return null;
  const d = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function weekdayLabel(day: DayEntry): string {
  if (day.weekday) return day.weekday;
  const dt = new Date(`${day.date}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? '' : WD_RU[dt.getDay()];
}

function classifyActivity(act: GarminActivity): 'home_strength' | 'karting' | 'other' {
  if (act.category) return act.category;
  const name = String(act.name || act.activityName || '').toLowerCase();
  const type = String(act.type || act.activityType?.typeKey || '').toLowerCase();
  if (/kart|карт|motorsport|racing|автоспорт/.test(name) || /kart|карт|motorsport|racing/.test(type)) {
    return 'karting';
  }
  if (/силов|дома|турник|база|офп|strength|home/.test(name) || /strength_training|calisthenics|hiit|fitness_equipment|pilates/.test(type)) {
    return 'home_strength';
  }
  return 'other';
}

function round1(val: number): number {
  return +val.toFixed(1);
}

export interface SportSnapshot {
  weekIso: string | null;
  homeDone: number;
  homeTarget: number;
  homeDays: string[];
  kartDone: number;
  kartTarget: number;
  kartDays: string[];
  greenStreak: number;
  isFrozen: boolean;
  nextMilestone: SportMilestone;
  weightAvg7d: number | null;
  weightDelta7d: number | null;
  latestCheckin: SportCheckin | null;
  unpaidPenaltyTotal: number;
  penaltyFund: string;
}

export function computeSportSnapshot(data: MetricsPayload): SportSnapshot {
  const days = getDays(data);
  const state = data.meta?.sport_state || {};
  const auto = data.meta?.sport_auto || {};
  const targets = { ...DEFAULT_TARGETS, ...(state.targets || {}) };
  const milestones = state.milestones?.length
    ? [...state.milestones].sort((a, b) => a.weeks - b.weeks)
    : DEFAULT_MILESTONES;
  const frozenSet = new Set(state.frozen_weeks || []);

  const latestDate = days.length ? days[days.length - 1].date : null;
  const weekIso = auto.current_week_iso
    || (days.length ? days[days.length - 1].week_iso || isoWeekFromDate(latestDate) : null)
    || isoWeekFromDate(new Date().toISOString().slice(0, 10));

  const weeks = new Map<string, { homeDone: number; homeDays: string[]; kartDone: number; kartDays: string[] }>();
  const weightMap = new Map<string, number>();

  for (const day of days) {
    if (!day?.date) continue;
    const wIso = day.week_iso || isoWeekFromDate(day.date);
    if (wIso) {
      if (!weeks.has(wIso)) {
        weeks.set(wIso, { homeDone: 0, homeDays: [], kartDone: 0, kartDays: [] });
      }
      const bucket = weeks.get(wIso)!;
      const wd = weekdayLabel(day);
      for (const act of day.garmin?.activities || []) {
        const cat = classifyActivity(act);
        if (cat === 'home_strength') {
          bucket.homeDone += 1;
          if (wd && !bucket.homeDays.includes(wd)) bucket.homeDays.push(wd);
        } else if (cat === 'karting') {
          bucket.kartDone += 1;
          if (wd && !bucket.kartDays.includes(wd)) bucket.kartDays.push(wd);
        }
      }
    }

    const gWeight = Number(day.garmin?.weight_kg);
    if (Number.isFinite(gWeight) && gWeight > 0) {
      weightMap.set(day.date, gWeight);
    }
  }

  for (const w of state.manual_weigh_ins || []) {
    const val = Number(w.weight_kg);
    if (w.date && Number.isFinite(val) && val > 0) {
      weightMap.set(w.date, val);
    }
  }

  const curBucket = (weekIso ? weeks.get(weekIso) : undefined) || {
    homeDone: 0,
    homeDays: [],
    kartDone: 0,
    kartDays: [],
  };

  const homeDone = curBucket.homeDone || (weeks.size === 0 ? auto.home_done ?? 0 : 0);
  const homeDays = curBucket.homeDays.length ? curBucket.homeDays : weeks.size === 0 ? auto.home_days || [] : [];
  const kartDone = curBucket.kartDone || (weeks.size === 0 ? auto.karting_done ?? 0 : 0);
  const kartDays = curBucket.kartDays.length ? curBucket.kartDays : weeks.size === 0 ? auto.karting_days || [] : [];

  const orderedWeeks = [...new Set([...weeks.keys(), ...frozenSet])]
    .filter((w) => !weekIso || w <= weekIso)
    .sort();

  let greenStreak = 0;
  for (let i = orderedWeeks.length - 1; i >= 0; i -= 1) {
    const w = orderedWeeks[i];
    if (frozenSet.has(w)) continue;
    const bucket = weeks.get(w) || { homeDone: 0 };
    if (bucket.homeDone >= targets.home_per_week) {
      greenStreak += 1;
    } else if (w === weekIso && i === orderedWeeks.length - 1) {
      continue;
    } else {
      break;
    }
  }

  if (orderedWeeks.length === 0 && typeof auto.green_streak === 'number' && Number.isFinite(auto.green_streak)) {
    greenStreak = auto.green_streak;
  }

  const nextMilestone = milestones.find((m) => m.weeks > greenStreak) || milestones[milestones.length - 1];

  const weightEntries = [...weightMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  let weightAvg7d: number | null = null;
  let weightDelta7d: number | null = null;
  if (weightEntries.length) {
    const recent = weightEntries.slice(-7).map(([, v]) => v);
    weightAvg7d = round1(recent.reduce((s, v) => s + v, 0) / recent.length);
    const prev = weightEntries.slice(-14, -7).map(([, v]) => v);
    if (prev.length) {
      const prevAvg = prev.reduce((s, v) => s + v, 0) / prev.length;
      weightDelta7d = round1(weightAvg7d - prevAvg);
    }
  } else if (typeof auto.weight_7d_avg === 'number' && Number.isFinite(auto.weight_7d_avg)) {
    weightAvg7d = round1(auto.weight_7d_avg);
    weightDelta7d = typeof auto.weight_delta_7d === 'number' && Number.isFinite(auto.weight_delta_7d)
      ? round1(auto.weight_delta_7d)
      : null;
  }

  const checkins = [...(state.checkins || [])].sort((a, b) => a.date.localeCompare(b.date));
  const latestCheckin = checkins.length ? checkins[checkins.length - 1] : null;

  const unpaidPenaltyTotal = (state.penalties || [])
    .filter((p) => !p.paid)
    .reduce((sum, p) => sum + (Number.isFinite(Number(p.amount_rub)) ? Number(p.amount_rub) : 0), 0);

  return {
    weekIso,
    homeDone,
    homeTarget: targets.home_per_week,
    homeDays,
    kartDone,
    kartTarget: targets.karting_per_week,
    kartDays,
    greenStreak,
    isFrozen: Boolean(weekIso && frozenSet.has(weekIso)),
    nextMilestone,
    weightAvg7d,
    weightDelta7d,
    latestCheckin,
    unpaidPenaltyTotal,
    penaltyFund: targets.penalty_fund,
  };
}
