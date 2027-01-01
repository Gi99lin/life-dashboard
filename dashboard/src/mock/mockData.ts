import type {
  DayEntry,
  ForecastPayload,
  InfraContoursPayload,
  InfraWindow,
  MetricsPayload,
  SportState,
} from '../types/api';

const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export function createMockSportState(): Required<SportState> {
  return {
    targets: {
      home_per_week: 2,
      karting_per_week: 2,
      penalty_rub: 2000,
      penalty_fund: 'Фонд подарков',
    },
    milestones: [
      { weeks: 4, label: 'Гоночные перчатки + подшлемник' },
      { weeks: 8, label: 'Защита рёбер' },
      { weeks: 12, label: 'Свой шлем / блок с тренером' },
    ],
    checkins: [
      {
        date: '2026-12-28',
        weight_kg: 83.4,
        waist_cm: 91,
        pullups: 6,
        dips_or_pushups: 15,
        leg_raises: 12,
        best_lap_s: 34.82,
        lap_delta_s: -0.34,
        track: 'Маяк',
      },
    ],
    penalties: [],
    frozen_weeks: [],
    manual_weigh_ins: [
      { date: '2026-12-26', weight_kg: 83.9 },
      { date: '2026-12-28', weight_kg: 83.4 },
      { date: '2026-12-30', weight_kg: 83.2 },
    ],
  };
}

function isoWeek(dt: Date): string {
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function buildMockMetrics(sportState: SportState = createMockSportState()): MetricsPayload {
  const days: Record<string, DayEntry> = {};
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  for (let i = 89; i >= 0; i -= 1) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    const date = dt.toISOString().slice(0, 10);
    const wave = Math.sin(i * 0.42);
    const sleep = +(7.1 + wave * 0.8 + ((i % 3) - 1) * 0.15).toFixed(1);
    const score = Math.round(74 + wave * 12);
    const energy = Math.round(70 + Math.cos(i * 0.35) * 14);
    const calm = Math.round(68 - wave * 8);
    const hrv = Math.round(61 + Math.sin(i * 0.28) * 9);
    const mood = Math.min(5, Math.max(2, Math.round(3.8 + wave * 0.9)));
    const activities = [];
    if (dt.getDay() === 1 || dt.getDay() === 4) {
      activities.push({ name: 'База дома', category: 'home_strength' as const });
    }
    if (dt.getDay() === 3 || dt.getDay() === 6) {
      activities.push({ name: 'Картинг', category: 'karting' as const });
    }

    days[date] = {
      date,
      weekday: WD[dt.getDay()],
      week_iso: isoWeek(dt),
      manual: { mood, food_before_20: i % 4 !== 0 },
      garmin: {
        sleep_hours: sleep,
        sleep_score: Math.round(score + 3),
        sleep_phases: { deep: 1.5, light: +(sleep - 3.3).toFixed(1), rem: 1.5, awake: 0.3 },
        body_battery_max: Math.min(100, energy + 6),
        body_battery_min: Math.max(12, energy - 45),
        steps: Math.round(8200 + Math.sin(i * 0.5) * 2600),
        stress_avg: Math.round(31 - wave * 7),
        resting_hr: Math.round(54 - wave * 2),
        spo2_avg: 96,
        weight_kg: +(83.0 + i * 0.025).toFixed(1),
        activities,
      },
      git: { commits: 4 + (i % 9) },
      wakatime: {
        total_h: +(4.2 + Math.cos(i * 0.4) * 1.4).toFixed(1),
        focus_h: +(3.1 + Math.cos(i * 0.4) * 1.1).toFixed(1),
        by_language: { TypeScript: 2.3, Python: 1.4, CSS: 0.7, SQL: 0.4 },
      },
      github: { prs_merged: i % 3, reviews: (i + 1) % 4, streak: 27 },
      readiness: { score, sleep: Math.round(score + 4), energy, calm, hrv },
    };
  }

  return {
    days,
    meta: {
      last_updated: new Date().toISOString(),
      now: { activity: 'Код', project: 'life-dashboard', focus_min: 142, source: 'WakaTime' },
      ai_brief: {
        text: 'Восстановление ровное: сон 7.5ч, пульс покоя в нижней части диапазона. Хороший день для фокусной работы и вечерней сессии на треке.',
        sources: ['Garmin', 'WakaTime', 'GitHub'],
      },
      correlations: {
        labels: ['Сон', 'Наст', 'Энер', 'Стр', 'Код'],
        matrix: [
          [1.0, 0.64, 0.72, -0.51, 0.18],
          [0.64, 1.0, 0.58, -0.62, 0.24],
          [0.72, 0.58, 1.0, -0.69, 0.12],
          [-0.51, -0.62, -0.69, 1.0, 0.31],
          [0.18, 0.24, 0.12, 0.31, 1.0],
        ],
        strongest: [
          { a: 'Сон', b: 'Энер', r: 0.72 },
          { a: 'Стр', b: 'Энер', r: -0.69 },
          { a: 'Сон', b: 'Наст', r: 0.64 },
          { a: 'Стр', b: 'Наст', r: -0.62 },
        ],
      },
      sport_state: sportState,
    },
  };
}

export function buildMockForecast(): ForecastPayload {
  const now = new Date();
  const baseHour = now.getHours();
  const hourly = Array.from({ length: 12 }, (_, idx) => {
    const h = (baseHour + idx) % 24;
    const t = Math.round(14 - Math.abs(idx - 2) * 0.8);
    return {
      time: `${now.toISOString().slice(0, 10)}T${String(h).padStart(2, '0')}:00`,
      temp: t,
      icon: h >= 7 && h <= 18 ? '🌤' : '☁️',
    };
  });

  return {
    location: 'Алматы',
    current: {
      temp: 14,
      feels_like: 12,
      humidity: 44,
      wind: 8.4,
      pressure: 1018,
    },
    days: [
      {
        date: now.toISOString().slice(0, 10),
        weekday: WD[now.getDay()],
        temp_max: 16,
        temp_min: 5,
        sunrise: `${now.toISOString().slice(0, 10)}T07:18`,
        sunset: `${now.toISOString().slice(0, 10)}T16:42`,
        desc: 'Малооблачно',
        icon: '🌤',
      },
    ],
    hourly,
  };
}

function makeSeries(base: number, amp: number, minutes: number) {
  const nowSec = Math.floor(Date.now() / 1000);
  const points = 24;
  const step = Math.round((minutes * 60) / points);
  return Array.from({ length: points }, (_, i) => ({
    t: nowSec - (points - 1 - i) * step,
    v: +(Math.max(2, Math.min(98, base + Math.sin(i * 0.55) * amp))).toFixed(1),
  }));
}

export function buildMockContours(rawMinutes = 60): InfraContoursPayload {
  const minutes: InfraWindow = rawMinutes === 360 ? 360 : rawMinutes === 1440 ? 1440 : 60;
  return {
    source: 'prometheus',
    updatedAt: new Date().toISOString(),
    minutes,
    summary: {
      total: 7,
      up: 7,
      down: 0,
      unknown: 0,
      avgCpuPct: 18.4,
      avgRamPct: 48.2,
      totalContainers: 27,
    },
    contours: [
      {
        id: 'edge',
        name: 'Edge',
        role: 'Публичный вход',
        egress: 'direct',
        egressLabel: 'Прямой выход',
        isolated: false,
        status: 'up',
        metrics: { cpuPct: 11.4, ramPct: 38.2, diskPct: 24.5, uptimeSec: 1842300 },
        series: { cpu: makeSeries(11, 4, minutes), ram: makeSeries(38, 2, minutes) },
        containers: [
          { name: 'nginx-proxy-manager', cpuPct: 1.4, ramMb: 182.5 },
          { name: 'nginx-proxy-manager-db', cpuPct: 0.6, ramMb: 146.2 },
          { name: 'landing', cpuPct: 0.2, ramMb: 28.4 },
          { name: 'watchtower', cpuPct: 0.1, ramMb: 24.0 },
        ],
        services: [
          { name: 'Reverse Proxy' },
          { name: 'Портфолио', url: 'https://gigglin.tech' },
        ],
      },
      {
        id: 'personal',
        name: 'Personal',
        role: 'Личный контур',
        egress: 'failover',
        egressLabel: 'Резервный прокси',
        isolated: false,
        status: 'up',
        metrics: { cpuPct: 22.8, ramPct: 61.5, diskPct: 49.0, uptimeSec: 1521400 },
        series: { cpu: makeSeries(22, 8, minutes), ram: makeSeries(61, 4, minutes) },
        containers: [
          { name: 'nextcloud', cpuPct: 4.8, ramMb: 512.0 },
          { name: 'prometheus', cpuPct: 2.6, ramMb: 348.5 },
          { name: 'nextcloud-db', cpuPct: 1.1, ramMb: 284.2 },
          { name: 'grafana', cpuPct: 1.4, ramMb: 214.0 },
          { name: 'life-dashboard-api', cpuPct: 0.7, ramMb: 86.4 },
          { name: 'life-dashboard-collector', cpuPct: 0.3, ramMb: 72.1 },
          { name: 'life-dashboard', cpuPct: 0.1, ramMb: 18.2 },
        ],
        services: [
          { name: 'Life Dashboard', url: 'https://dash.gigglin.tech' },
          { name: 'Nextcloud', url: 'https://cloud.gigglin.tech' },
          { name: 'Grafana', url: 'https://grafana.gigglin.tech' },
          { name: 'Prometheus' },
          { name: 'MCP Telegram' },
        ],
      },
      {
        id: 'apps',
        name: 'Apps',
        role: 'Приложения',
        egress: 'direct',
        egressLabel: 'Прямой + выборочный прокси',
        isolated: false,
        status: 'up',
        metrics: { cpuPct: 29.1, ramPct: 64.0, diskPct: 55.3, uptimeSec: 942300 },
        series: { cpu: makeSeries(29, 10, minutes), ram: makeSeries(64, 3, minutes) },
        containers: [
          { name: 'youtrack', cpuPct: 6.2, ramMb: 1124.0 },
          { name: 'tms-web', cpuPct: 3.1, ramMb: 382.6 },
          { name: 'fluxer', cpuPct: 2.4, ramMb: 294.2 },
          { name: 'hrbot_prod', cpuPct: 1.5, ramMb: 188.0 },
          { name: 'manager-helper', cpuPct: 0.6, ramMb: 92.4 },
        ],
        services: [
          { name: 'YouTrack', url: 'https://youtrack.gigglin.tech' },
          { name: 'TMS Next', url: 'https://tms.gigglin.tech' },
          { name: 'Fluxer', url: 'https://fluxer.gigglin.tech' },
          { name: 'HR Bot Prod' },
          { name: 'Manager Helper' },
          { name: 'AI Presentation' },
        ],
      },
      {
        id: 'dev',
        name: 'Dev',
        role: 'Разработка и CI',
        egress: 'failover',
        egressLabel: 'Резервный прокси',
        isolated: false,
        status: 'up',
        metrics: { cpuPct: 24.6, ramPct: 52.1, diskPct: 41.2, uptimeSec: 632100 },
        series: { cpu: makeSeries(24, 14, minutes), ram: makeSeries(52, 6, minutes) },
        containers: [
          { name: 'tms-ci-dind', cpuPct: 5.4, ramMb: 640.0 },
          { name: 'dmaic-studio', cpuPct: 1.9, ramMb: 224.8 },
          { name: 'hrbot_dev', cpuPct: 0.8, ramMb: 148.2 },
        ],
        services: [
          { name: 'DMAIC Studio', url: 'https://dmaic.gigglin.tech' },
          { name: 'HR Bot Dev' },
          { name: 'CI Runners' },
        ],
      },
      {
        id: 'agents',
        name: 'Agents',
        role: 'ИИ-агенты',
        egress: 'dedicated',
        egressLabel: 'Выделенный прокси',
        isolated: false,
        status: 'up',
        metrics: { cpuPct: 19.3, ramPct: 50.8, diskPct: 37.4, uptimeSec: 412800 },
        series: { cpu: makeSeries(19, 9, minutes), ram: makeSeries(51, 5, minutes) },
        containers: [
          { name: 'dify-api', cpuPct: 3.2, ramMb: 618.4 },
          { name: 'dify-worker', cpuPct: 2.1, ramMb: 412.0 },
          { name: 'claude-sdk-host', cpuPct: 1.6, ramMb: 298.5 },
          { name: 'hermes-tasks', cpuPct: 0.9, ramMb: 164.2 },
        ],
        services: [
          { name: 'Claude SDK Host' },
          { name: 'Hermes Tasks' },
          { name: 'Dify' },
        ],
      },
      {
        id: 'llm',
        name: 'LLM',
        role: 'LLM-шлюз',
        egress: 'dedicated',
        egressLabel: 'Выделенный прокси',
        isolated: false,
        status: 'up',
        metrics: { cpuPct: 9.2, ramPct: 31.4, diskPct: 19.8, uptimeSec: 1791000 },
        series: { cpu: makeSeries(9, 4, minutes), ram: makeSeries(31, 2, minutes) },
        containers: [
          { name: 'omniroute', cpuPct: 1.8, ramMb: 342.0 },
          { name: 'cadvisor', cpuPct: 0.5, ramMb: 54.2 },
        ],
        services: [{ name: 'OmniRoute Gateway' }],
      },
      {
        id: 'corp',
        name: 'Corp',
        role: 'Рабочий контур',
        egress: 'isolated',
        egressLabel: 'Изолированный прямой выход',
        isolated: true,
        status: 'up',
        metrics: { cpuPct: 12.4, ramPct: 39.6, diskPct: 32.1, uptimeSec: 1124000 },
        series: { cpu: makeSeries(12, 5, minutes), ram: makeSeries(40, 2, minutes) },
        containers: [
          { name: 'guacamole', cpuPct: 2.1, ramMb: 412.0 },
          { name: 'guacd', cpuPct: 1.4, ramMb: 118.5 },
        ],
        services: [
          { name: 'Удалённый рабочий стол', url: 'https://rdp.gigglin.tech' },
          { name: 'Рабочая Linux-среда' },
        ],
      },
    ],
    edges: [
      { from: 'internet', to: 'router', kind: 'ingress' },
      { from: 'vpn', to: 'router', kind: 'vpn' },
      { from: 'router', to: 'edge', kind: 'route' },
      { from: 'router', to: 'personal', kind: 'route' },
      { from: 'router', to: 'apps', kind: 'route' },
      { from: 'router', to: 'dev', kind: 'route' },
      { from: 'router', to: 'agents', kind: 'route' },
      { from: 'router', to: 'llm', kind: 'route' },
      { from: 'router', to: 'corp', kind: 'route' },
      { from: 'edge', to: 'personal', kind: 'route' },
      { from: 'edge', to: 'apps', kind: 'route' },
      { from: 'edge', to: 'dev', kind: 'route' },
      { from: 'edge', to: 'corp', kind: 'route' },
      { from: 'personal', to: 'llm', kind: 'llm' },
      { from: 'apps', to: 'llm', kind: 'llm' },
      { from: 'dev', to: 'llm', kind: 'llm' },
      { from: 'agents', to: 'llm', kind: 'llm' },
      { from: 'personal', to: 'edge', kind: 'monitor' },
      { from: 'personal', to: 'apps', kind: 'monitor' },
      { from: 'personal', to: 'dev', kind: 'monitor' },
      { from: 'personal', to: 'agents', kind: 'monitor' },
      { from: 'personal', to: 'llm', kind: 'monitor' },
      { from: 'personal', to: 'corp', kind: 'monitor' },
      { from: 'edge', to: 'egress-direct', kind: 'egress' },
      { from: 'apps', to: 'egress-direct', kind: 'egress' },
      { from: 'corp', to: 'egress-direct', kind: 'egress' },
      { from: 'personal', to: 'egress-failover', kind: 'egress' },
      { from: 'dev', to: 'egress-failover', kind: 'egress' },
      { from: 'agents', to: 'egress-dedicated', kind: 'egress' },
      { from: 'llm', to: 'egress-dedicated', kind: 'egress' },
    ],
  };
}
