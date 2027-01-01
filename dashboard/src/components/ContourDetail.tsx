import type { ContourItem } from '../types/api';
import { ExternalLinkIcon, ShieldIcon } from './Icons';
import { Sparkline } from './Sparkline';

interface ContourDetailProps {
  contour: ContourItem;
}

function formatUptime(sec: number | null): string {
  if (sec == null || sec <= 0) return '—';
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  if (days > 0) return `${days}д ${hours}ч`;
  const mins = Math.floor((sec % 3600) / 60);
  return `${hours}ч ${mins}м`;
}

function formatRam(ramMb: number): string {
  if (ramMb >= 1024) return `${(ramMb / 1024).toFixed(2)} ГБ`;
  return `${Math.round(ramMb)} МБ`;
}

function statusMeta(status: ContourItem['status']) {
  if (status === 'up') return { label: 'Онлайн', cls: 'pill-badge pill-badge--up', dot: 'status-dot status-dot--up' };
  if (status === 'down') return { label: 'Недоступен', cls: 'pill-badge pill-badge--down', dot: 'status-dot status-dot--down' };
  return { label: 'Нет данных', cls: 'pill-badge', dot: 'status-dot status-dot--unknown' };
}

export function ContourDetail({ contour }: ContourDetailProps) {
  const st = statusMeta(contour.status);
  const cpuValues = contour.series.cpu.map((p) => p.v);
  const ramValues = contour.series.ram.map((p) => p.v);
  const containers = contour.containers || [];
  const maxRam = containers.reduce((max, c) => Math.max(max, c.ramMb), 1);

  return (
    <article className="card" aria-label={`Детали контура ${contour.name}`}>
      <div className="detail-head">
        <div>
          <h3 className="detail-name">{contour.name}</h3>
          <p className="detail-role">{contour.role}</p>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {contour.isolated && (
            <span className="pill-badge pill-badge--isolated">
              <ShieldIcon size={11} />
              <span>Изолирован</span>
            </span>
          )}
          <span className={st.cls}>
            <span className={st.dot} aria-hidden="true" />
            <span>{st.label}</span>
          </span>
        </div>
      </div>

      <div className="detail-meta">
        <div className="detail-kv">
          <span>Egress-политика</span>
          <strong>{contour.egressLabel}</strong>
        </div>
        <div className="detail-kv">
          <span>Uptime</span>
          <strong className="mono">{formatUptime(contour.metrics.uptimeSec)}</strong>
        </div>
      </div>

      <div className="detail-metrics">
        <div className="detail-stat">
          <span className="eyebrow">CPU</span>
          <div className="detail-stat-val num">
            {contour.metrics.cpuPct != null ? `${contour.metrics.cpuPct.toFixed(1)}%` : '—'}
          </div>
          <Sparkline values={cpuValues} color="var(--accent)" height={22} fill />
        </div>

        <div className="detail-stat">
          <span className="eyebrow">RAM</span>
          <div className="detail-stat-val num">
            {contour.metrics.ramPct != null ? `${contour.metrics.ramPct.toFixed(1)}%` : '—'}
          </div>
          <Sparkline values={ramValues} color="var(--blue)" height={22} fill />
        </div>

        <div className="detail-stat">
          <span className="eyebrow">Диск</span>
          <div className="detail-stat-val num">
            {contour.metrics.diskPct != null ? `${contour.metrics.diskPct.toFixed(1)}%` : '—'}
          </div>
          <div className="ct-bar-track" style={{ marginTop: 12 }}>
            <div
              className="ct-bar-fill"
              style={{
                width: `${contour.metrics.diskPct ?? 0}%`,
                background:
                  (contour.metrics.diskPct ?? 0) >= 85
                    ? 'var(--red)'
                    : (contour.metrics.diskPct ?? 0) >= 70
                      ? 'var(--yellow)'
                      : 'var(--aqua)',
              }}
            />
          </div>
        </div>
      </div>

      <div className="detail-section">
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Контейнеры ({containers.length})
        </div>
        {containers.length > 0 ? (
          <div className="container-list" aria-label="Контейнеры контура">
            {containers.map((c) => {
              const barPct = Math.max(4, Math.round((c.ramMb / maxRam) * 100));
              return (
                <div key={c.name} className="container-row">
                  <div className="container-name mono" title={c.name}>
                    {c.name}
                  </div>
                  <div className="container-bar-track" aria-hidden="true">
                    <div className="container-bar-fill" style={{ width: `${barPct}%` }} />
                  </div>
                  <span className="container-stat mono">{c.cpuPct.toFixed(1)}%</span>
                  <span className="container-stat container-stat--ram mono">{formatRam(c.ramMb)}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="detail-empty">Метрики контейнеров недоступны.</div>
        )}
      </div>

      <div className="detail-section">
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Сервисы ({contour.services.length})
        </div>
        <div className="service-list">
          {contour.services.map((service) => (
            <div key={service.name} className="service-item">
              <span>{service.name}</span>
              {service.url && (
                <a href={service.url} target="_blank" rel="noopener noreferrer">
                  <span>открыть</span>
                  <ExternalLinkIcon size={12} />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
