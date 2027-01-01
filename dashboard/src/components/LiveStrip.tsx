import type { InfraPulse, MetricsPayload, NowPulse } from '../types/api';
import { getDays } from '../lib/metrics';

interface LiveStripProps {
  data: MetricsPayload;
  nowPulse: NowPulse | null;
  infraPulse: InfraPulse | null;
  onOpenInfra: () => void;
}

export function LiveStrip({ data, nowPulse, infraPulse, onOpenInfra }: LiveStripProps) {
  const now = nowPulse || data.meta?.now || null;
  const days = getDays(data);
  const last = days[days.length - 1];
  const streak = last?.github?.streak;

  const infraDotClass =
    !infraPulse || infraPulse.source === 'fallback'
      ? 'status-dot status-dot--unknown'
      : infraPulse.up === infraPulse.total
        ? 'status-dot status-dot--up'
        : 'status-dot status-dot--down';

  const infraText = infraPulse ? `${infraPulse.up}/${infraPulse.total} контуров` : '—';
  const infraSub =
    !infraPulse
      ? 'ожидание Prometheus'
      : infraPulse.source === 'fallback'
        ? 'нет связи с Prometheus'
        : infraPulse.up === infraPulse.total
          ? 'все онлайн · Prometheus'
          : 'есть недоступные · Prometheus';

  return (
    <section className="live-strip" aria-label="Текущий статус">
      <div className="live-cell">
        <span className="eyebrow">Сейчас</span>
        <span className="live-val">
          {now ? `${now.activity}${now.project ? ` · ${now.project}` : ''}` : 'Нет активности'}
        </span>
        <span className="live-sub">
          {now ? `фокус ${now.focus_min} мин · ${now.source}` : 'WakaTime'}
        </span>
      </div>

      <button type="button" className="live-cell" style={{ textAlign: 'left' }} onClick={onOpenInfra}>
        <span className="eyebrow">Инфра</span>
        <span className="live-val num">
          <span className={infraDotClass} aria-hidden="true" />
          <span>{infraText}</span>
        </span>
        <span className="live-sub">{infraSub}</span>
      </button>

      <div className="live-cell">
        <span className="eyebrow">Стрик кода</span>
        <span className="live-val num">{streak != null ? `${streak} дн` : '—'}</span>
        <span className="live-sub">GitHub</span>
      </div>
    </section>
  );
}
