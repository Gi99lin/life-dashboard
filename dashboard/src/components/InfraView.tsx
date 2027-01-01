import { useState } from 'react';
import type { InfraContoursPayload, InfraWindow } from '../types/api';
import { AlertIcon, ExternalLinkIcon, RefreshIcon } from './Icons';
import { TopologyGraph } from './TopologyGraph';
import { ContourDetail } from './ContourDetail';

const PERIODS: Array<{ value: InfraWindow; label: string }> = [
  { value: 60, label: '1ч' },
  { value: 360, label: '6ч' },
  { value: 1440, label: '24ч' },
];

interface InfraViewProps {
  data: InfraContoursPayload | null;
  minutes: InfraWindow;
  loading: boolean;
  onChangeMinutes: (m: InfraWindow) => void;
  onRefresh: () => void;
}

export function InfraView({ data, minutes, loading, onChangeMinutes, onRefresh }: InfraViewProps) {
  const [selectedId, setSelectedId] = useState<string>('personal');

  if (!data) {
    return (
      <main className="view-container" aria-label="Инфраструктура">
        <div className="card">
          <div className="empty-block">
            <strong>{loading ? 'Загрузка состояния контуров...' : 'Нет данных по инфраструктуре'}</strong>
            <span>Проверка подключения к Prometheus.</span>
          </div>
        </div>
      </main>
    );
  }

  const selected = data.contours.find((c) => c.id === selectedId) || data.contours[0];

  return (
    <main className="view-container" aria-label="Инфраструктура">
      <div className="infra-head">
        <div className="infra-summary">
          <h1 className="infra-title">Инфраструктура</h1>
          <span
            className={`pill-badge ${
              data.source === 'fallback'
                ? ''
                : data.summary.up === data.summary.total
                  ? 'pill-badge--up'
                  : 'pill-badge--down'
            }`}
          >
            <span
              className={`status-dot status-dot--${
                data.source === 'fallback'
                  ? 'unknown'
                  : data.summary.up === data.summary.total
                    ? 'up'
                    : 'down'
              }`}
              aria-hidden="true"
            />
            <span className="num">
              {data.summary.up}/{data.summary.total} контуров онлайн
            </span>
          </span>
          {data.summary.avgCpuPct != null && (
            <span className="infra-metric-chip">
              CPU ср. <strong>{data.summary.avgCpuPct.toFixed(1)}%</strong>
            </span>
          )}
          {data.summary.avgRamPct != null && (
            <span className="infra-metric-chip">
              RAM ср. <strong>{data.summary.avgRamPct.toFixed(1)}%</strong>
            </span>
          )}
          {data.summary.totalContainers != null && data.summary.totalContainers > 0 && (
            <span className="infra-metric-chip">
              Контейнеры <strong>{data.summary.totalContainers}</strong>
            </span>
          )}
        </div>

        <div className="infra-controls">
          <div className="segmented" role="group" aria-label="Период телеметрии">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                className={`seg-btn${minutes === p.value ? ' seg-btn--active' : ''}`}
                aria-pressed={minutes === p.value}
                onClick={() => onChangeMinutes(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="icon-btn"
            aria-label="Обновить данные"
            title="Обновить"
            disabled={loading}
            onClick={onRefresh}
          >
            <RefreshIcon size={15} />
          </button>

          <a
            href="https://grafana.gigglin.tech"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            <span>Grafana</span>
            <ExternalLinkIcon size={12} />
          </a>
        </div>
      </div>

      {data.source === 'fallback' && (
        <div className="infra-notice" role="status">
          <AlertIcon size={15} />
          <span>Prometheus сейчас недоступен — показаны логические контуры и публичные ссылки.</span>
        </div>
      )}

      <TopologyGraph
        contours={data.contours}
        edges={data.edges}
        selectedId={selected.id}
        onSelect={setSelectedId}
      />

      <section className="infra-bottom">
        <ContourDetail contour={selected} />

        <div className="contour-grid" aria-label="Список контуров">
          {data.contours.map((contour) => {
            const isSelected = contour.id === selected.id;
            const cpu = contour.metrics.cpuPct;
            const ram = contour.metrics.ramPct;
            return (
              <button
                key={contour.id}
                type="button"
                className={`contour-tile${isSelected ? ' contour-tile--selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedId(contour.id)}
              >
                <div className="ct-top">
                  <span className="ct-name">
                    <span className={`status-dot status-dot--${contour.status}`} aria-hidden="true" />
                    <span>{contour.name}</span>
                  </span>
                  <span className="source-tag" title="Контейнеров">
                    {contour.containers?.length ? `${contour.containers.length} конт.` : contour.services.length}
                  </span>
                </div>
                <span className="ct-role">{contour.role}</span>
                <div className="ct-bars">
                  <div className="ct-bar-row">
                    <span>CPU</span>
                    <div className="ct-bar-track">
                      <div
                        className="ct-bar-fill"
                        style={{ width: `${cpu ?? 0}%`, background: 'var(--accent)' }}
                      />
                    </div>
                    <span className="num" style={{ textAlign: 'right' }}>
                      {cpu != null ? `${Math.round(cpu)}%` : '—'}
                    </span>
                  </div>
                  <div className="ct-bar-row">
                    <span>RAM</span>
                    <div className="ct-bar-track">
                      <div
                        className="ct-bar-fill"
                        style={{ width: `${ram ?? 0}%`, background: 'var(--blue)' }}
                      />
                    </div>
                    <span className="num" style={{ textAlign: 'right' }}>
                      {ram != null ? `${Math.round(ram)}%` : '—'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
