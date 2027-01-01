import { getDays } from '../utils/dataLoader.js';
import { DEMO, apiFetch } from '../utils/demo.js';

const DEFAULT_TARGETS = {
  home_per_week: 2,
  karting_per_week: 2,
  penalty_rub: 2000,
  penalty_fund: 'Фонд подарков',
};

const DEFAULT_MILESTONES = [
  { weeks: 4, label: 'Гоночные перчатки + подшлемник' },
  { weeks: 8, label: 'Защита рёбер' },
  { weeks: 12, label: 'Свой шлем / блок с тренером' },
];

const WD_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isoWeekFromDate(dateStr) {
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return null;
  const d = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function weekdayLabel(day) {
  if (day?.weekday) return day.weekday;
  if (!day?.date) return '';
  const dt = new Date(`${day.date}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? '' : WD_RU[dt.getDay()];
}

function classifyFallback(act) {
  if (!act || typeof act !== 'object') return 'other';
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

function round1(val) {
  return typeof val === 'number' && Number.isFinite(val) ? +val.toFixed(1) : null;
}

function formatMoneyRub(amount) {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

export function computeSportSnapshot(data) {
  const days = getDays(data || {});
  const state = data?.meta?.sport_state || {};
  const auto = data?.meta?.sport_auto || {};
  const targets = { ...DEFAULT_TARGETS, ...(state.targets || {}) };
  const milestones = Array.isArray(state.milestones) && state.milestones.length
    ? [...state.milestones].sort((a, b) => Number(a.weeks) - Number(b.weeks))
    : DEFAULT_MILESTONES;
  const frozenSet = new Set(Array.isArray(state.frozen_weeks) ? state.frozen_weeks : []);

  const latestDate = days.length ? days[days.length - 1].date : null;
  const weekIso = auto.current_week_iso
    || (days.length ? (days[days.length - 1].week_iso || isoWeekFromDate(latestDate)) : null)
    || isoWeekFromDate(new Date().toISOString().slice(0, 10));

  const weeks = new Map();
  const weightMap = new Map();

  for (const day of days) {
    if (!day?.date) continue;
    const wIso = day.week_iso || isoWeekFromDate(day.date);
    if (wIso) {
      if (!weeks.has(wIso)) {
        weeks.set(wIso, { homeDone: 0, homeDays: [], kartDone: 0, kartDays: [] });
      }
      const bucket = weeks.get(wIso);
      const wd = weekdayLabel(day);
      const acts = Array.isArray(day.garmin?.activities) ? day.garmin.activities : [];
      for (const act of acts) {
        const cat = classifyFallback(act);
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

  // Overlay manual weigh-ins (from Xiaomi S400 fallback / check-ins)
  const manualWeighIns = Array.isArray(state.manual_weigh_ins) ? state.manual_weigh_ins : [];
  for (const w of manualWeighIns) {
    const val = Number(w?.weight_kg);
    if (w?.date && Number.isFinite(val) && val > 0) {
      weightMap.set(w.date, val);
    }
  }

  const curBucket = weeks.get(weekIso) || { homeDone: 0, homeDays: [], kartDone: 0, kartDays: [] };
  const homeDone = curBucket.homeDone || (weeks.size === 0 ? (auto.home_done ?? 0) : 0);
  const homeDays = curBucket.homeDays.length ? curBucket.homeDays : (weeks.size === 0 ? (auto.home_days || []) : []);
  const kartDone = curBucket.kartDone || (weeks.size === 0 ? (auto.karting_done ?? 0) : 0);
  const kartDays = curBucket.kartDays.length ? curBucket.kartDays : (weeks.size === 0 ? (auto.karting_days || []) : []);

  // Compute green streak honoring frozen weeks
  const orderedWeeks = [...new Set([...weeks.keys(), ...frozenSet])]
    .filter((w) => w <= weekIso)
    .sort();
  let greenStreak = 0;
  for (let i = orderedWeeks.length - 1; i >= 0; i -= 1) {
    const w = orderedWeeks[i];
    const bucket = weeks.get(w) || { homeDone: 0 };
    if (frozenSet.has(w)) {
      continue;
    }
    if (bucket.homeDone >= targets.home_per_week) {
      greenStreak += 1;
    } else if (w === weekIso && i === orderedWeeks.length - 1) {
      // Active week hasn't failed yet
      continue;
    } else {
      break;
    }
  }
  if (orderedWeeks.length === 0 && Number.isFinite(auto.green_streak)) {
    greenStreak = auto.green_streak;
  }

  const nextMilestone = milestones.find((m) => Number(m.weeks) > greenStreak)
    || milestones[milestones.length - 1];

  // Weight 7d avg and delta vs preceding 7 entries
  const weightEntries = [...weightMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  let weightAvg7d = null;
  let weightDelta7d = null;
  if (weightEntries.length) {
    const recent = weightEntries.slice(-7).map(([, v]) => v);
    weightAvg7d = round1(recent.reduce((s, v) => s + v, 0) / recent.length);
    const prev = weightEntries.slice(-14, -7).map(([, v]) => v);
    if (prev.length) {
      const prevAvg = prev.reduce((s, v) => s + v, 0) / prev.length;
      weightDelta7d = round1(weightAvg7d - prevAvg);
    }
  } else if (Number.isFinite(auto.weight_7d_avg)) {
    weightAvg7d = round1(auto.weight_7d_avg);
    weightDelta7d = Number.isFinite(auto.weight_delta_7d) ? round1(auto.weight_delta_7d) : null;
  }

  const checkins = Array.isArray(state.checkins)
    ? [...state.checkins].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    : [];
  const latestCheckin = checkins.length ? checkins[checkins.length - 1] : null;

  const penalties = Array.isArray(state.penalties) ? state.penalties : [];
  const unpaidPenaltyTotal = penalties
    .filter((p) => p && !p.paid)
    .reduce((sum, p) => sum + (Number.isFinite(Number(p.amount_rub)) ? Number(p.amount_rub) : 0), 0);

  return {
    weekIso,
    homeDone,
    homeTarget: Number(targets.home_per_week) || 2,
    homeDays,
    kartDone,
    kartTarget: Number(targets.karting_per_week) || 2,
    kartDays,
    greenStreak,
    isFrozen: frozenSet.has(weekIso),
    nextMilestone,
    weightAvg7d,
    weightDelta7d,
    latestCheckin,
    unpaidPenaltyTotal,
    penaltyFund: targets.penalty_fund || 'Фонд подарков',
  };
}

function renderSlots(done, target, dayLabels, colorClass) {
  const total = Math.max(target, done, 1);
  const pills = [];
  for (let i = 0; i < total; i += 1) {
    const isDone = i < done;
    const label = dayLabels[i] || (isDone ? '✓' : '—');
    pills.push(`<span class="sport-slot ${isDone ? `done ${colorClass}` : ''}">${escapeHtml(label)}</span>`);
  }
  return pills.join('');
}

function formatTriad(checkin) {
  if (!checkin) return '—';
  const p = checkin.pullups;
  const d = checkin.dips_or_pushups;
  const l = checkin.leg_raises;
  if (p == null && d == null && l == null) return '—';
  return `${p ?? '—'} / ${d ?? '—'} / ${l ?? '—'}`;
}

export function renderSportPanel(container, data, options = {}) {
  if (!container) return;

  const snap = computeSportSnapshot(data);
  const msTarget = Math.max(1, Number(snap.nextMilestone?.weeks) || 4);
  const msPct = Math.min(100, Math.round((snap.greenStreak / msTarget) * 100));
  const deltaText = snap.weightDelta7d != null
    ? `${snap.weightDelta7d > 0 ? '+' : ''}${snap.weightDelta7d.toFixed(1)} кг`
    : '';
  const deltaClass = snap.weightDelta7d != null
    ? (snap.weightDelta7d <= 0 ? 'good' : 'warn')
    : '';

  const lapValue = snap.latestCheckin?.best_lap_s != null
    ? `${Number(snap.latestCheckin.best_lap_s).toFixed(2)}с`
    : '—';
  const lapMeta = [];
  if (snap.latestCheckin?.lap_delta_s != null) {
    const d = Number(snap.latestCheckin.lap_delta_s);
    lapMeta.push(`Δ ${d > 0 ? '+' : ''}${d.toFixed(2)}с`);
  }
  if (snap.latestCheckin?.track) lapMeta.push(snap.latestCheckin.track);

  const penaltyBadge = snap.unpaidPenaltyTotal > 0
    ? `<span class="sport-penalty">Штраф: ${escapeHtml(formatMoneyRub(snap.unpaidPenaltyTotal))} → ${escapeHtml(snap.penaltyFund)}</span>`
    : '';
  const frozenBadge = snap.isFrozen
    ? '<span class="sport-frozen">Заморозка</span>'
    : '';

  container.className = 'sport-panel';
  container.innerHTML = `
    <div class="sport-card">
      <div class="sport-head">
        <div class="sport-title-group">
          <span class="sport-title">Спорт 2027</span>
          <span class="sport-src">Garmin · План</span>
          ${frozenBadge}
          ${penaltyBadge}
        </div>
        <div class="sport-head-actions">
          <span class="sport-streak" title="Непрерывная серия недель с 2/2 домашними тренировками">🔥 серия: ${snap.greenStreak} нед</span>
          <button type="button" class="sport-checkin-btn" data-sport-toggle>+ Замер</button>
        </div>
      </div>

      <div class="sport-grid">
        <div class="sport-lane">
          <div class="sport-lane-head">
            <span class="sport-lane-name">База дома (Пн/Чт 12:30)</span>
            <span class="sport-lane-count">${snap.homeDone}/${snap.homeTarget}</span>
          </div>
          <div class="sport-slots">
            ${renderSlots(snap.homeDone, snap.homeTarget, snap.homeDays, 'home')}
          </div>
        </div>
        <div class="sport-lane">
          <div class="sport-lane-head">
            <span class="sport-lane-name">Картинг (трек)</span>
            <span class="sport-lane-count">${snap.kartDone}/${snap.kartTarget}</span>
          </div>
          <div class="sport-slots">
            ${renderSlots(snap.kartDone, snap.kartTarget, snap.kartDays, 'kart')}
          </div>
        </div>
      </div>

      <div class="sport-metrics">
        <div class="sport-metric">
          <span class="sm-lbl">Вес 7д</span>
          <span class="sm-val">${snap.weightAvg7d != null ? `${snap.weightAvg7d.toFixed(1)} кг` : '—'}</span>
          <span class="sm-sub ${deltaClass}">${escapeHtml(deltaText || 'ждём S400')}</span>
        </div>
        <div class="sport-metric">
          <span class="sm-lbl">Талия</span>
          <span class="sm-val">${snap.latestCheckin?.waist_cm != null ? `${snap.latestCheckin.waist_cm} см` : '—'}</span>
          <span class="sm-sub">${escapeHtml(snap.latestCheckin?.date || 'раз в 4 нед')}</span>
        </div>
        <div class="sport-metric">
          <span class="sm-lbl">Триада (AMRAP)</span>
          <span class="sm-val">${escapeHtml(formatTriad(snap.latestCheckin))}</span>
          <span class="sm-sub">подтяг / брусья / пресс</span>
        </div>
        <div class="sport-metric">
          <span class="sm-lbl">Лучший круг</span>
          <span class="sm-val">${escapeHtml(lapValue)}</span>
          <span class="sm-sub">${escapeHtml(lapMeta.join(' · ') || 'старт с сер. января')}</span>
        </div>
      </div>

      <div class="sport-reward">
        <div class="sport-reward-head">
          <span>Награда: <b>${escapeHtml(snap.nextMilestone?.label || '—')}</b></span>
          <span class="sport-reward-val">${snap.greenStreak}/${msTarget} нед</span>
        </div>
        <div class="sport-reward-track">
          <div class="sport-reward-fill" style="width:${msPct}%"></div>
        </div>
      </div>

      <form class="sport-form" data-sport-form hidden>
        <div class="sport-form-grid">
          <label>Вес, кг<input name="weight_kg" type="number" step="0.1" min="30" max="250" placeholder="84.2"></label>
          <label>Талия, см<input name="waist_cm" type="number" step="0.5" min="40" max="180" placeholder="92"></label>
          <label>Подтягивания<input name="pullups" type="number" step="1" min="0" max="100" placeholder="5"></label>
          <label>Брусья/отжим.<input name="dips_or_pushups" type="number" step="1" min="0" max="200" placeholder="14"></label>
          <label>Подъём ног<input name="leg_raises" type="number" step="1" min="0" max="200" placeholder="10"></label>
          <label>Круг, сек<input name="best_lap_s" type="number" step="0.01" min="10" max="300" placeholder="34.82"></label>
          <label>Трасса<input name="track" type="text" maxlength="80" placeholder="Маяк"></label>
        </div>
        <div class="sport-form-actions">
          <span class="sport-form-status" data-sport-status></span>
          <button type="button" class="sport-btn-ghost" data-sport-cancel>Отмена</button>
          <button type="submit" class="sport-btn-save">Сохранить</button>
        </div>
      </form>
    </div>
  `;

  if (typeof container.querySelector !== 'function') return;

  const toggleBtn = container.querySelector('[data-sport-toggle]');
  const cancelBtn = container.querySelector('[data-sport-cancel]');
  const form = container.querySelector('[data-sport-form]');
  const statusEl = container.querySelector('[data-sport-status]');

  const closeForm = () => { if (form) form.hidden = true; };
  if (toggleBtn && form) {
    toggleBtn.addEventListener('click', () => {
      form.hidden = !form.hidden;
    });
  }
  if (cancelBtn) {
    cancelBtn.addEventListener('click', closeForm);
  }
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const fd = new FormData(form);
      const checkin = { date: new Date().toISOString().slice(0, 10) };
      for (const field of ['weight_kg', 'waist_cm', 'pullups', 'dips_or_pushups', 'leg_raises', 'best_lap_s']) {
        const raw = String(fd.get(field) || '').trim();
        if (raw !== '') {
          const num = Number(raw);
          if (Number.isFinite(num)) checkin[field] = num;
        }
      }
      const track = String(fd.get('track') || '').trim();
      if (track) checkin.track = track;

      if (statusEl) statusEl.textContent = 'Сохраняю...';

      if (DEMO) {
        data.meta = data.meta || {};
        data.meta.sport_state = data.meta.sport_state || { checkins: [], manual_weigh_ins: [] };
        const state = data.meta.sport_state;
        state.checkins = Array.isArray(state.checkins) ? state.checkins : [];
        const existingIdx = state.checkins.findIndex((c) => c.date === checkin.date);
        if (existingIdx >= 0) state.checkins[existingIdx] = { ...state.checkins[existingIdx], ...checkin };
        else state.checkins.push(checkin);
        if (checkin.weight_kg != null) {
          state.manual_weigh_ins = Array.isArray(state.manual_weigh_ins) ? state.manual_weigh_ins : [];
          state.manual_weigh_ins.push({ date: checkin.date, weight_kg: checkin.weight_kg });
        }
        renderSportPanel(container, data, options);
        return;
      }

      try {
        const res = await apiFetch('/api/sport', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ checkin }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = await res.json();
        data.meta = data.meta || {};
        data.meta.sport_state = payload.state;
        renderSportPanel(container, data, options);
      } catch (err) {
        if (statusEl) statusEl.textContent = `Ошибка: ${err.message}`;
      }
    });
  }
}
