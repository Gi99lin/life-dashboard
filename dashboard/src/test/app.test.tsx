import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { buildMockContours, buildMockForecast, buildMockMetrics, createMockSportState } from '../mock/mockData';

vi.mock('socket.io-client', () => ({
  io: () => ({
    on: vi.fn(),
    disconnect: vi.fn(),
  }),
}));

describe('Life Dashboard v3 App', () => {
  let sportState = createMockSportState();

  beforeEach(() => {
    window.location.hash = '';
    sportState = createMockSportState();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const makeRes = (body: unknown, ok = true) => ({
          ok,
          status: ok ? 200 : 500,
          json: async () => body,
        });

        if (url === '/api/auth-check') return makeRes({ ok: true });
        if (url === '/api/sync' || url === '/api/metrics') return makeRes(buildMockMetrics(sportState));
        if (url === '/api/forecast') return makeRes(buildMockForecast());
        if (url.startsWith('/api/infra/contours')) {
          const minutes = Number(new URL(url, 'http://localhost').searchParams.get('minutes')) || 60;
          return makeRes(buildMockContours(minutes));
        }
        if (url === '/api/sport' && init?.method === 'POST') {
          const body = JSON.parse(String(init.body || '{}')) as { checkin?: Record<string, unknown> };
          if (body.checkin) {
            sportState.checkins = [...sportState.checkins, { date: String(body.checkin.date), ...body.checkin }];
          }
          return makeRes({ ok: true, state: sportState });
        }
        return makeRes({}, false);
      }),
    );
  });

  it('defaults to Remote screen, keeps iframe alive across tab switches, and excludes removed features', async () => {
    const { container } = render(<App />);

    const iframe = await screen.findByTitle('Удалённый рабочий стол');
    expect(iframe).toBeInTheDocument();
    expect(iframe).toHaveAttribute('src', 'https://rdp.gigglin.tech/');

    // Removed navigation & controls must not exist
    for (const removed of ['Аналитика', 'LibreChat', 'OmniRoute', 'Приложения', '+ Ввод', 'Расписание', 'По плану']) {
      expect(screen.queryByText(removed)).not.toBeInTheDocument();
    }

    // Weather pill shows temperature only
    const weatherBtn = await screen.findByRole('button', { name: /Погода в Алматы: 14°/i });
    expect(weatherBtn).toBeInTheDocument();

    // Switch to Overview -> iframe stays in DOM
    fireEvent.click(screen.getByRole('button', { name: 'Обзор' }));
    expect(await screen.findByText('Спорт 2027')).toBeInTheDocument();
    expect(container.querySelector('iframe[title="Удалённый рабочий стол"]')).toBe(iframe);

    // Switch to Infra -> iframe still stays in DOM
    fireEvent.click(screen.getByRole('button', { name: 'Инфраструктура' }));
    expect(await screen.findByText('Топология сети')).toBeInTheDocument();
    expect(container.querySelector('iframe[title="Удалённый рабочий стол"]')).toBe(iframe);

    // Switch back to Remote -> exact same iframe node
    fireEvent.click(screen.getByRole('button', { name: 'Удалёнка' }));
    expect(container.querySelector('iframe[title="Удалённый рабочий стол"]')).toBe(iframe);
  });

  it('submits Sport 2027 check-in form via POST /api/sport', async () => {
    window.location.hash = '#overview';
    render(<App />);

    const toggleBtn = await screen.findByRole('button', { name: '+ Замер' });
    fireEvent.click(toggleBtn);

    fireEvent.change(screen.getByPlaceholderText('91'), { target: { value: '89.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => {
      expect(screen.getByText('89.5 см')).toBeInTheDocument();
    });
  });

  it('renders 7-contour SVG topology, container breakdown, switches period, and leaks no internal identifiers', async () => {
    window.location.hash = '#infra';
    const { container } = render(<App />);

    expect(await screen.findByText('7/7 контуров онлайн')).toBeInTheDocument();
    expect(screen.getByText('nextcloud')).toBeInTheDocument();
    expect(screen.getByText('life-dashboard-api')).toBeInTheDocument();

    const corpNode = screen.getByRole('button', { name: /Corp:/i });
    fireEvent.click(corpNode);
    expect(screen.getByText('Изолирован')).toBeInTheDocument();
    expect(screen.getByText('guacamole')).toBeInTheDocument();

    // Switch period to 24ч
    fireEvent.click(screen.getByRole('button', { name: '24ч' }));
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('/api/infra/contours?minutes=1440', undefined);
    });

    const text = container.textContent || '';
    for (const forbidden of [
      /\b(?:10|172|192)\.\d+\.\d+\.\d+\b/,
      /\b212\.116\./,
      /\.home\.arpa/i,
      /:9100\b/,
      /:9101\b/,
      /:20131\b/,
      /ghcr\.io/i,
      /\bvlan\b/i,
      /\bvmid\b/i,
    ]) {
      expect(forbidden.test(text)).toBe(false);
    }
  });

  it('renders Overview cleanly with live-prod-shaped payload containing null correlation cells and *_h sleep phases', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const makeRes = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
        if (url === '/api/auth-check') return makeRes({ ok: true });
        if (url === '/api/sync' || url === '/api/metrics') {
          return makeRes({
            days: {
              '2027-01-01': {
                date: '2027-01-01',
                weekday: 'Пт',
                week_iso: '2027-W53',
                garmin: {
                  steps: 5040,
                  resting_hr: 58,
                  stress_avg: 61,
                  body_battery_max: 11,
                  sleep_hours: 5.38,
                  sleep_score: 42,
                  sleep_phases: { deep_h: 1.13, light_h: 3.9, rem_h: 0.35, awake_h: 0.17 },
                  spo2_avg: 93,
                  weight_kg: 81.9,
                },
              },
            },
            meta: {
              correlations: {
                labels: ['Сон', 'Наст', 'Стр', 'Код', 'Шаг', 'BB'],
                matrix: [
                  [1, null, -0.28, null, 0.37, 0.46],
                  [null, 1, null, null, null, null],
                  [-0.28, null, 1, null, 0.01, -0.63],
                  [null, null, null, 1, null, null],
                  [0.37, null, 0.01, null, 1, 0.08],
                  [0.46, null, -0.63, null, 0.08, 1],
                ],
                strongest: [
                  { a: 'Стр', b: 'BB', r: -0.63 },
                  { a: 'Сон', b: 'BB', r: 0.46 },
                ],
              },
              sport_auto: { current_week_iso: '2027-W53', weight_7d_avg: 81.9 },
            },
          });
        }
        if (url === '/api/forecast') return makeRes(buildMockForecast());
        if (url.startsWith('/api/infra/contours')) return makeRes(buildMockContours(60));
        return makeRes({});
      }),
    );

    window.location.hash = '#overview';
    render(<App />);

    expect(await screen.findByText('Спорт 2027')).toBeInTheDocument();
    expect(screen.getByText('Тело')).toBeInTheDocument();
    expect(screen.getByText('5.4')).toBeInTheDocument();
    expect(screen.getByText('Корреляции')).toBeInTheDocument();
    expect(screen.getByLabelText('Фазы сна')).toBeInTheDocument();
  });
});
