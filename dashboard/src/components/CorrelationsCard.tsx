import { useState } from 'react';
import type { MetricsPayload } from '../types/api';
import { computeReadinessDrivers } from '../lib/metrics';

const HINTS: Record<string, string> = {
  'Сон|Наст': 'лучше сон — выше настроение',
  'Сон|Энер': 'больше сна — больше энергии',
  'Сон|BB': 'лучше сон — выше body battery',
  'Сон|Шаг': 'активные дни связаны со сном',
  'Стр|Энер': 'стресс снижает энергию',
  'Стр|Наст': 'стресс давит на настроение',
  'Стр|BB': 'стресс тратит body battery',
  'Код|Стр': 'длинные сессии поднимают стресс',
  'Сон|Стр': 'недосып повышает стресс',
};

function fmtR(r: number): string {
  const sign = r > 0 ? '+' : r < 0 ? '−' : '';
  return `${sign}${Math.abs(r).toFixed(2).replace(/^0/, '')}`;
}

function cellBg(r: number | null | undefined, isDiag: boolean): string {
  if (isDiag) return 'var(--surface-active)';
  if (typeof r !== 'number' || !Number.isFinite(r)) return 'var(--surface-raised)';
  const alpha = Math.round(Math.min(0.45, Math.abs(r) * 0.5) * 100);
  if (r >= 0) return `color-mix(in oklab, var(--accent) ${alpha}%, var(--surface-raised))`;
  return `color-mix(in oklab, var(--red) ${alpha}%, var(--surface-raised))`;
}

interface CorrelationsCardProps {
  data: MetricsPayload;
}

export function CorrelationsCard({ data }: CorrelationsCardProps) {
  const [selectedCell, setSelectedCell] = useState<{ a: string; b: string; r: number } | null>(null);
  const corr = data.meta?.correlations;
  const drivers = computeReadinessDrivers(data, { window: 30, top: 4 });

  if (!corr?.matrix?.length || !corr.labels?.length) {
    return (
      <article className="card">
        <div className="card-header">
          <h2 className="card-title">Корреляции</h2>
          <span className="source-tag">Pearson · 30д</span>
        </div>
        <div className="empty-block">
          <strong>Нет данных</strong>
          <span>Матрица связей построится после накопления наблюдений.</span>
        </div>
      </article>
    );
  }

  const size = corr.labels.length;
  const strongest = (corr.strongest || []).filter(
    (pair) => pair && typeof pair.r === 'number' && Number.isFinite(pair.r),
  );

  return (
    <article className="card">
      <div className="card-header">
        <h2 className="card-title">Корреляции</h2>
        <span className="source-tag">Pearson · 30д</span>
      </div>

      <div className="corr-layout">
        <div
          className="heatmap-grid"
          style={{ gridTemplateColumns: `44px repeat(${size}, minmax(0, 1fr))` }}
          role="grid"
          aria-label="Матрица корреляций"
        >
          <span />
          {corr.labels.map((label) => (
            <span key={`col-${label}`} className="hm-head">
              {label}
            </span>
          ))}

          {corr.matrix.map((row, i) => (
            <div key={`row-${corr.labels[i]}`} style={{ display: 'contents' }}>
              <span className="hm-row-label">{corr.labels[i]}</span>
              {(Array.isArray(row) ? row : []).map((val, j) => {
                const isDiag = i === j;
                const a = corr.labels[i];
                const b = corr.labels[j];
                const hasVal = typeof val === 'number' && Number.isFinite(val);
                const interactive = !isDiag && hasVal;
                return (
                  <button
                    key={`${i}-${j}`}
                    type="button"
                    className="hm-cell"
                    style={{
                      background: cellBg(val, isDiag),
                      color: hasVal ? 'var(--fg)' : 'var(--fg-subtle)',
                      cursor: interactive ? 'pointer' : 'default',
                    }}
                    disabled={!interactive}
                    aria-label={hasVal ? `${a} и ${b}: ${val.toFixed(2)}` : `${a} и ${b}: нет данных`}
                    onMouseEnter={() => interactive && setSelectedCell({ a, b, r: val })}
                    onFocus={() => interactive && setSelectedCell({ a, b, r: val })}
                    onClick={() => interactive && setSelectedCell({ a, b, r: val })}
                  >
                    {isDiag ? '·' : hasVal ? val.toFixed(1) : '—'}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="hm-readout">
          {selectedCell
            ? `${selectedCell.a} ↔ ${selectedCell.b}: r=${fmtR(selectedCell.r)} ${
                HINTS[`${selectedCell.a}|${selectedCell.b}`] ||
                HINTS[`${selectedCell.b}|${selectedCell.a}`] ||
                ''
              }`
            : 'Наведи на ячейку, чтобы увидеть связь.'}
        </div>

        {strongest.length > 0 && (
          <div className="corr-pairs">
            {strongest.slice(0, 4).map((pair) => (
              <div key={`${pair.a}-${pair.b}`} className="corr-pair">
                <span className={`corr-r ${pair.r >= 0 ? 'corr-r--pos' : 'corr-r--neg'}`}>
                  {pair.r > 0 ? '+' : ''}
                  {pair.r}
                </span>
                <div>
                  <div>
                    {pair.a} → {pair.b}
                  </div>
                  <div className="corr-pair-hint">
                    {HINTS[`${pair.a}|${pair.b}`] || HINTS[`${pair.b}|${pair.a}`] || ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {drivers.length > 0 && (
          <div className="driver-list">
            <span className="eyebrow">Драйверы готовности</span>
            {drivers.map((d) => {
              const pos = d.r >= 0;
              const width = Math.min(50, Math.round(Math.abs(d.r) * 50));
              const fillStyle = pos
                ? { left: '50%', width: `${width}%` }
                : { right: '50%', width: `${width}%` };
              return (
                <div key={d.key} className="driver-row" title={`r=${fmtR(d.r)}, n=${d.n}`}>
                  <span className="driver-label">{d.label}</span>
                  <div className="driver-track">
                    <span className="driver-center" aria-hidden="true" />
                    <span
                      className={`driver-fill ${pos ? 'driver-fill--pos' : 'driver-fill--neg'}`}
                      style={fillStyle}
                    />
                  </div>
                  <span className={`driver-val ${pos ? 'corr-r--pos' : 'corr-r--neg'}`}>
                    {fmtR(d.r)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}
