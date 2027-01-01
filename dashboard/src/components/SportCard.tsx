import { useState, type FormEvent } from 'react';
import type { MetricsPayload, SportCheckin, SportState } from '../types/api';
import { computeSportSnapshot } from '../lib/metrics';
import { postSportCheckin } from '../lib/api';

interface SportCardProps {
  data: MetricsPayload;
  onStateUpdated: (nextState: SportState) => void;
}

function formatMoneyRub(amount: number): string {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

function formatTriad(checkin: SportCheckin | null): string {
  if (!checkin) return '—';
  const { pullups, dips_or_pushups, leg_raises } = checkin;
  if (pullups == null && dips_or_pushups == null && leg_raises == null) return '—';
  return `${pullups ?? '—'} / ${dips_or_pushups ?? '—'} / ${leg_raises ?? '—'}`;
}

function renderSlots(done: number, target: number, labels: string[], kind: 'home' | 'kart') {
  const total = Math.max(target, done, 1);
  return Array.from({ length: total }, (_, idx) => {
    const isDone = idx < done;
    const text = labels[idx] || (isDone ? '✓' : '—');
    return (
      <span
        key={idx}
        className={`sport-slot${isDone ? ` sport-slot--${kind}` : ''}`}
      >
        {text}
      </span>
    );
  });
}

export function SportCard({ data, onStateUpdated }: SportCardProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const snap = computeSportSnapshot(data);
  const msTarget = Math.max(1, snap.nextMilestone.weeks || 4);
  const msPct = Math.min(100, Math.round((snap.greenStreak / msTarget) * 100));

  const deltaText =
    snap.weightDelta7d != null
      ? `${snap.weightDelta7d > 0 ? '+' : ''}${snap.weightDelta7d.toFixed(1)} кг`
      : '';
  const deltaClass =
    snap.weightDelta7d != null
      ? snap.weightDelta7d <= 0
        ? 'sport-kpi-sub--good'
        : 'sport-kpi-sub--warn'
      : '';

  const lapValue =
    snap.latestCheckin?.best_lap_s != null
      ? `${snap.latestCheckin.best_lap_s.toFixed(2)}с`
      : '—';
  const lapMeta: string[] = [];
  if (snap.latestCheckin?.lap_delta_s != null) {
    const d = snap.latestCheckin.lap_delta_s;
    lapMeta.push(`Δ ${d > 0 ? '+' : ''}${d.toFixed(2)}с`);
  }
  if (snap.latestCheckin?.track) lapMeta.push(snap.latestCheckin.track);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    const checkin: SportCheckin = { date: new Date().toISOString().slice(0, 10) };

    const numericFields: Array<keyof Omit<SportCheckin, 'date' | 'track' | 'note'>> = [
      'weight_kg',
      'waist_cm',
      'pullups',
      'dips_or_pushups',
      'leg_raises',
      'best_lap_s',
    ];
    for (const field of numericFields) {
      const raw = String(fd.get(field) || '').trim();
      if (raw !== '') {
        const num = Number(raw);
        if (Number.isFinite(num)) checkin[field] = num;
      }
    }
    const track = String(fd.get('track') || '').trim();
    if (track) checkin.track = track;

    setSubmitting(true);
    setStatus('Сохраняю...');
    try {
      const nextState = await postSportCheckin(checkin);
      onStateUpdated(nextState);
      setStatus('Сохранено');
      setFormOpen(false);
      form.reset();
    } catch (err) {
      setStatus(`Ошибка: ${err instanceof Error ? err.message : 'не удалось сохранить'}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card" aria-label="Спорт 2027">
      <div className="sport-head">
        <div className="sport-title-group">
          <h2 className="card-title">Спорт 2027</h2>
          <span className="source-tag">Garmin · План</span>
          {snap.isFrozen && <span className="pill-badge pill-badge--warn">Заморозка</span>}
          {snap.unpaidPenaltyTotal > 0 && (
            <span className="pill-badge pill-badge--down">
              Штраф: {formatMoneyRub(snap.unpaidPenaltyTotal)} → {snap.penaltyFund}
            </span>
          )}
        </div>

        <div className="sport-actions">
          <span className="sport-streak" title="Серия недель с выполненным планом дома">
            серия: {snap.greenStreak} нед
          </span>
          <button
            type="button"
            className="btn-secondary"
            aria-expanded={formOpen}
            onClick={() => {
              setStatus('');
              setFormOpen((open) => !open);
            }}
          >
            + Замер
          </button>
        </div>
      </div>

      <div className="sport-lanes">
        <div className="sport-lane">
          <div className="sport-lane-head">
            <span className="sport-lane-name">База дома (Пн/Чт)</span>
            <span className="sport-lane-count num">
              {snap.homeDone}/{snap.homeTarget}
            </span>
          </div>
          <div className="sport-slots">{renderSlots(snap.homeDone, snap.homeTarget, snap.homeDays, 'home')}</div>
        </div>

        <div className="sport-lane">
          <div className="sport-lane-head">
            <span className="sport-lane-name">Картинг (трек)</span>
            <span className="sport-lane-count num">
              {snap.kartDone}/{snap.kartTarget}
            </span>
          </div>
          <div className="sport-slots">{renderSlots(snap.kartDone, snap.kartTarget, snap.kartDays, 'kart')}</div>
        </div>
      </div>

      <div className="sport-kpis">
        <div className="sport-kpi">
          <span className="sport-kpi-label">Вес 7д</span>
          <span className="sport-kpi-val num">
            {snap.weightAvg7d != null ? `${snap.weightAvg7d.toFixed(1)} кг` : '—'}
          </span>
          <span className={`sport-kpi-sub ${deltaClass}`}>{deltaText || 'нет взвешиваний'}</span>
        </div>

        <div className="sport-kpi">
          <span className="sport-kpi-label">Талия</span>
          <span className="sport-kpi-val num">
            {snap.latestCheckin?.waist_cm != null ? `${snap.latestCheckin.waist_cm} см` : '—'}
          </span>
          <span className="sport-kpi-sub">{snap.latestCheckin?.date || 'раз в 4 нед'}</span>
        </div>

        <div className="sport-kpi">
          <span className="sport-kpi-label">Триада (AMRAP)</span>
          <span className="sport-kpi-val num">{formatTriad(snap.latestCheckin)}</span>
          <span className="sport-kpi-sub">подтяг / брусья / пресс</span>
        </div>

        <div className="sport-kpi">
          <span className="sport-kpi-label">Лучший круг</span>
          <span className="sport-kpi-val num">{lapValue}</span>
          <span className="sport-kpi-sub">{lapMeta.join(' · ') || 'нет данных'}</span>
        </div>
      </div>

      <div>
        <div className="sport-reward-head">
          <span>
            Награда: <strong>{snap.nextMilestone.label}</strong>
          </span>
          <span className="mono">
            {snap.greenStreak}/{msTarget} нед
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${msPct}%` }} />
        </div>
      </div>

      {formOpen && (
        <form className="sport-form" onSubmit={handleSubmit}>
          <div className="sport-form-grid">
            <label className="field">
              <span>Вес, кг</span>
              <input name="weight_kg" type="number" step="0.1" min="30" max="250" placeholder="83.2" />
            </label>
            <label className="field">
              <span>Талия, см</span>
              <input name="waist_cm" type="number" step="0.5" min="40" max="180" placeholder="91" />
            </label>
            <label className="field">
              <span>Подтягивания</span>
              <input name="pullups" type="number" step="1" min="0" max="100" placeholder="6" />
            </label>
            <label className="field">
              <span>Брусья / отжим.</span>
              <input name="dips_or_pushups" type="number" step="1" min="0" max="200" placeholder="15" />
            </label>
            <label className="field">
              <span>Подъём ног</span>
              <input name="leg_raises" type="number" step="1" min="0" max="200" placeholder="12" />
            </label>
            <label className="field">
              <span>Круг, сек</span>
              <input name="best_lap_s" type="number" step="0.01" min="10" max="300" placeholder="34.82" />
            </label>
            <label className="field">
              <span>Трасса</span>
              <input name="track" type="text" maxLength={80} placeholder="Маяк" />
            </label>
          </div>
          <div className="sport-form-footer">
            <span className="sport-status" role="status">
              {status}
            </span>
            <button type="button" className="btn-secondary" onClick={() => setFormOpen(false)}>
              Отмена
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              Сохранить
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
