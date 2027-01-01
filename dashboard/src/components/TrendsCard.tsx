import { useEffect, useRef, useState } from 'react';
import { Chart, registerables } from 'chart.js';
import type { MetricsPayload } from '../types/api';
import { buildTrendSeries, hasTrendData, summarizeTrendSeries } from '../lib/metrics';

Chart.register(...registerables);

const WINDOWS = [7, 30, 90] as const;

const SERIES_META = [
  { key: 'mood', label: 'Настроение', color: '#e2c162', unit: '', decimals: 1 },
  { key: 'sleep', label: 'Сон', color: '#5dc0a7', unit: 'ч', decimals: 1 },
  { key: 'energy', label: 'Энергия', color: '#61c479', unit: '', decimals: 0 },
] as const;

const ARROW = { up: '▲', down: '▼', flat: '→' } as const;

interface TrendsCardProps {
  data: MetricsPayload;
}

export function TrendsCard({ data }: TrendsCardProps) {
  const [win, setWin] = useState<(typeof WINDOWS)[number]>(30);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const series = buildTrendSeries(data, win);
  const hasData = hasTrendData(series);
  const summary = summarizeTrendSeries(series);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasData) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    chartRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels: series.labels,
        datasets: [
          {
            label: 'Настроение',
            data: series.mood,
            yAxisID: 'yMood',
            borderColor: '#e2c162',
            backgroundColor: 'rgba(226, 193, 98, 0.08)',
            borderWidth: 2,
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 4,
            spanGaps: true,
            tension: 0.35,
          },
          {
            label: 'Сон',
            data: series.sleep,
            yAxisID: 'ySleep',
            borderColor: '#5dc0a7',
            borderWidth: 1.6,
            borderDash: [4, 3],
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            spanGaps: true,
            tension: 0.35,
          },
          {
            label: 'Энергия',
            data: series.energy,
            yAxisID: 'yEnergy',
            borderColor: '#61c479',
            borderWidth: 1.6,
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            spanGaps: true,
            tension: 0.35,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
              boxWidth: 10,
              boxHeight: 2,
              color: '#8e96a3',
              font: { family: "'JetBrains Mono', ui-monospace, monospace", size: 10 },
            },
          },
          tooltip: {
            backgroundColor: '#1b2029',
            borderColor: 'rgba(255,255,255,0.12)',
            borderWidth: 1,
            titleColor: '#eef1f6',
            bodyColor: '#c3cad6',
            padding: 10,
          },
        },
        scales: {
          yMood: {
            min: 1,
            max: 5,
            position: 'left',
            ticks: { color: '#788292', stepSize: 1 },
            grid: { color: 'rgba(255,255,255,0.05)' },
            border: { display: false },
          },
          ySleep: {
            min: 4,
            max: 12,
            position: 'right',
            ticks: { color: '#788292' },
            grid: { display: false },
            border: { display: false },
          },
          yEnergy: { display: false, min: 0, max: 100 },
          x: {
            ticks: { color: '#788292', maxRotation: 0, maxTicksLimit: 8 },
            grid: { color: 'rgba(255,255,255,0.04)' },
            border: { display: false },
          },
        },
        animation: { duration: 280 },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [hasData, series]);

  return (
    <article className="card">
      <div className="card-header">
        <h2 className="card-title">Тренды</h2>
        <div className="segmented" role="group" aria-label="Период трендов">
          {WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              className={`seg-btn${win === w ? ' seg-btn--active' : ''}`}
              aria-pressed={win === w}
              onClick={() => setWin(w)}
            >
              {w}д
            </button>
          ))}
        </div>
      </div>

      {hasData ? (
        <>
          <div className="chart-shell">
            <canvas ref={canvasRef} aria-label="График трендов" />
          </div>
          <div className="trend-chips">
            {SERIES_META.map((s) => {
              const st = summary[s.key];
              return (
                <span key={s.key} className="trend-chip">
                  <i style={{ background: s.color }} />
                  <span>{s.label}</span>
                  <strong>{st ? `${st.avg.toFixed(s.decimals)}${s.unit}` : '—'}</strong>
                  {st && <span className={`dir-${st.dir}`}>{ARROW[st.dir]}</span>}
                </span>
              );
            })}
          </div>
        </>
      ) : (
        <div className="empty-block">
          <strong>Нет данных за выбранный период</strong>
          <span>График появится после сбора метрик.</span>
        </div>
      )}
    </article>
  );
}
