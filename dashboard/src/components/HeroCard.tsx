import type { MetricsPayload } from '../types/api';
import { getDays } from '../lib/metrics';
import { Sparkline } from './Sparkline';

const FACTORS = [
  { key: 'sleep', label: 'Сон', color: 'var(--aqua)' },
  { key: 'energy', label: 'Энергия', color: 'var(--accent)' },
  { key: 'calm', label: 'Спокойствие', color: 'var(--yellow)' },
  { key: 'hrv', label: 'HRV', color: 'var(--blue)' },
] as const;

function statusLabel(score: number | null | undefined): string {
  if (score == null) return 'Нет данных за день';
  if (score >= 75) return 'Готов к нагрузке';
  if (score >= 55) return 'В норме';
  return 'Нужен отдых';
}

function statusDesc(score: number | null | undefined): string {
  if (score == null) return 'Сбор обновится после прохода коллектора.';
  if (score >= 75) return 'Восстановление стабильное — можно держать высокий темп.';
  if (score >= 55) return 'День рабочий, лучше держать нагрузку ровной.';
  return 'Сигналы восстановления слабые — снизь темп и выспись.';
}

function statusReco(score: number | null | undefined): string {
  if (score == null) return 'Ожидание свежих метрик.';
  if (score >= 75) return 'Хорошее окно для глубокой работы до вечера.';
  if (score >= 55) return 'Сложные задачи ставь короткими блоками с паузами.';
  return 'Лучше выбрать восстановление и лёгкие задачи.';
}

interface HeroCardProps {
  data: MetricsPayload;
}

export function HeroCard({ data }: HeroCardProps) {
  const days = getDays(data);
  const last = days[days.length - 1];
  const prev = days[days.length - 2];
  const readiness = last?.readiness || {};
  const score = readiness.score ?? null;

  const scores30 = days
    .slice(-30)
    .map((d) => d.readiness?.score)
    .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
  const avg30 = scores30.length
    ? Math.round(scores30.reduce((sum, s) => sum + s, 0) / scores30.length)
    : null;
  const delta = score != null && avg30 != null ? score - avg30 : null;

  const radius = 56;
  const circ = 2 * Math.PI * radius;
  const pct = score != null ? Math.max(0, Math.min(100, score)) : 0;
  const dashOffset = circ * (1 - pct / 100);
  const ringColor =
    score == null
      ? 'var(--surface-active)'
      : score >= 75
        ? 'var(--accent)'
        : score >= 55
          ? 'var(--yellow)'
          : 'var(--red)';

  const last14 = days.slice(-14);
  const brief = data.meta?.ai_brief;

  return (
    <section className="card" aria-label="Готовность дня">
      <div className="hero-grid">
        <div className="readiness-ring">
          <svg viewBox="0 0 140 140" aria-hidden="true">
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="var(--surface-active)"
              strokeWidth="8"
            />
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 70 70)"
            />
          </svg>
          <div className="readiness-center">
            <span className="readiness-score">{score ?? '—'}</span>
            <span className="readiness-cap">готовность</span>
          </div>
        </div>

        <div className="hero-summary">
          <div>
            <div className="eyebrow">Состояние дня</div>
            <div className="hero-status">{statusLabel(score)}</div>
            {delta != null && avg30 != null && (
              <div className={`hero-delta ${delta >= 0 ? 'hero-delta--pos' : 'hero-delta--neg'}`}>
                {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} к среднему за 30д ({avg30})
              </div>
            )}
            <p className="hero-desc">{statusDesc(score)}</p>
          </div>

          <div className="factor-list">
            {FACTORS.map((factor) => {
              const val = readiness[factor.key];
              const prevVal = prev?.readiness?.[factor.key];
              const diff = val != null && prevVal != null ? val - prevVal : null;
              const series = last14
                .map((d) => d.readiness?.[factor.key])
                .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
              return (
                <div key={factor.key} className="factor-row">
                  <span className="factor-dot" style={{ background: factor.color }} aria-hidden="true" />
                  <span className="factor-name">{factor.label}</span>
                  <Sparkline values={series} color={factor.color} height={18} />
                  <span className="factor-val">{val ?? '—'}</span>
                  <span
                    className="factor-delta"
                    style={{
                      color: diff == null ? 'var(--fg-subtle)' : diff >= 0 ? 'var(--accent)' : 'var(--red)',
                    }}
                  >
                    {diff == null ? '—' : `${diff >= 0 ? '▲' : '▼'}${Math.abs(diff)}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="hero-side">
          <div>
            <div className="eyebrow">Готовность · 14 дней</div>
            <div className="strip-bars" aria-hidden="true">
              {last14.map((d, i) => {
                const s = d.readiness?.score ?? 0;
                const isToday = i === last14.length - 1;
                const normH = s > 0 ? Math.max(14, Math.min(100, Math.round(((s - 45) / 55) * 100))) : 8;
                return (
                  <span
                    key={d.date}
                    className={`strip-bar${isToday ? ' strip-bar--today' : ''}`}
                    style={{ height: `${normH}%` }}
                    title={`${d.date}: ${d.readiness?.score ?? '—'}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="hero-reco">{statusReco(score)}</div>

          <div className="hero-brief">
            <div className="eyebrow">AI-разбор дня</div>
            <p>
              {brief?.text ||
                (score == null
                  ? 'Сбор обновится ночью: коллектор подтянет Garmin, WakaTime и Obsidian.'
                  : 'Краткий разбор появится после следующего запуска коллектора.')}
            </p>
            {brief?.sources && brief.sources.length > 0 && (
              <div className="chip-row">
                {brief.sources.map((src) => (
                  <span key={src} className="pill-badge">
                    {src}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
