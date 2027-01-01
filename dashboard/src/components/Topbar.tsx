import { useEffect, useState } from 'react';
import type { ForecastPayload, TabId } from '../types/api';
import { ExternalLinkIcon, WeatherGlyph } from './Icons';

const REMOTE_URL = 'https://rdp.gigglin.tech/';

const NAV_ITEMS: Array<{ id: TabId; label: string; hash: string }> = [
  { id: 'remote', label: 'Удалёнка', hash: '#remote' },
  { id: 'overview', label: 'Обзор', hash: '#overview' },
  { id: 'infra', label: 'Инфраструктура', hash: '#infra' },
];

interface TopbarProps {
  activeTab: TabId;
  syncStatus: 'loading' | 'ok' | 'error';
  forecast: ForecastPayload | null;
  onSelectTab: (tab: TabId) => void;
}

function getNextHours(forecast: ForecastPayload) {
  const hourly = Array.isArray(forecast.hourly) ? forecast.hourly : [];
  const now = new Date();
  const currentHourKey = `${now.toISOString().slice(0, 13)}:00`;
  let idx = hourly.findIndex((h) => h.time === currentHourKey);
  if (idx < 0) idx = 0;
  return hourly.slice(idx, idx + 8);
}

export function Topbar({ activeTab, syncStatus, forecast, onSelectTab }: TopbarProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);

  useEffect(() => {
    const el = document.getElementById('weather-popover');
    if (!el) return;
    const onToggle = (event: Event) => {
      const toggleEvent = event as Event & { newState?: string };
      setPopoverOpen(toggleEvent.newState === 'open');
    };
    el.addEventListener('toggle', onToggle);
    return () => el.removeEventListener('toggle', onToggle);
  }, []);

  const today = forecast?.days?.[0];
  const tempText = forecast?.current?.temp != null ? `${Math.round(forecast.current.temp)}°` : '—';
  const dotClass =
    syncStatus === 'error'
      ? 'brand-dot brand-dot--error'
      : syncStatus === 'loading'
        ? 'brand-dot brand-dot--loading'
        : 'brand-dot';

  const syncTitle =
    syncStatus === 'ok' ? 'Данные синхронизированы' : syncStatus === 'error' ? 'Ошибка синхронизации' : 'Загрузка';

  const nextHours = forecast ? getNextHours(forecast) : [];

  return (
    <header className="topbar">
      <div className="topbar-left">
        <a
          href="#remote"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('remote');
          }}
        >
          <span className={dotClass} title={syncTitle} aria-hidden="true" />
          <span className="sr-only">{syncTitle}</span>
          <span>Life</span>
        </a>

        <nav className="nav" aria-label="Разделы">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-link"
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="weather-pill"
          aria-expanded={popoverOpen}
          aria-label={`Погода в Алматы: ${tempText}`}
          popoverTarget="weather-popover"
        >
          <WeatherGlyph icon={today?.icon} size={14} />
          <span>{tempText}</span>
        </button>

        <div
          id="weather-popover"
          className="weather-popover"
          {...({ popover: 'auto' } as Record<string, string>)}
        >
          <div className="wp-head">
            <span className="wp-city">{forecast?.location || 'Алматы'}</span>
            <span className="wp-desc">{today?.desc || 'Нет данных'}</span>
          </div>

          {forecast ? (
            <>
              <div className="wp-main">
                <WeatherGlyph icon={today?.icon} size={28} />
                <span className="wp-temp">{tempText}</span>
              </div>

              <div className="wp-stats">
                <div className="wp-stat">
                  <span>Ощущается</span>
                  <strong>{forecast.current?.feels_like != null ? `${Math.round(forecast.current.feels_like)}°` : '—'}</strong>
                </div>
                <div className="wp-stat">
                  <span>Влажность</span>
                  <strong>{forecast.current?.humidity != null ? `${Math.round(forecast.current.humidity)}%` : '—'}</strong>
                </div>
                <div className="wp-stat">
                  <span>Ветер</span>
                  <strong>{forecast.current?.wind != null ? `${forecast.current.wind} км/ч` : '—'}</strong>
                </div>
                <div className="wp-stat">
                  <span>Давление</span>
                  <strong>{forecast.current?.pressure != null ? `${Math.round(forecast.current.pressure)} гПа` : '—'}</strong>
                </div>
                {today?.sunrise && (
                  <div className="wp-stat">
                    <span>Восход</span>
                    <strong>{today.sunrise.slice(11, 16)}</strong>
                  </div>
                )}
                {today?.sunset && (
                  <div className="wp-stat">
                    <span>Закат</span>
                    <strong>{today.sunset.slice(11, 16)}</strong>
                  </div>
                )}
              </div>

              {nextHours.length > 0 && (
                <div className="wp-hourly">
                  {nextHours.map((h) => (
                    <div key={h.time} className="wp-hour">
                      <span>{h.time.slice(11, 16)}</span>
                      <WeatherGlyph icon={h.icon} size={14} />
                      <strong>{Math.round(h.temp)}°</strong>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="empty-block">
              <strong>Погода недоступна</strong>
              <span>Сервис прогноза сейчас не отвечает.</span>
            </div>
          )}
        </div>

        {activeTab === 'remote' && (
          <a
            href={REMOTE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="icon-btn"
            title="Открыть удалёнку в новой вкладке"
            aria-label="Открыть удалёнку в новой вкладке"
          >
            <ExternalLinkIcon size={15} />
          </a>
        )}
      </div>
    </header>
  );
}
