/**
 * Life Dashboard API — Express + Socket.IO server
 *
 * Routes:
 *   POST /api/login          — cookie session auth
 *   GET  /api/auth-check     — validate session cookie
 *   GET  /api/sync           — overlay Obsidian daily-note frontmatter onto metrics.json + sport_state
 *   GET  /api/metrics        — return metrics.json + sport_state without syncing
 *   GET  /api/forecast       — 7-day + hourly weather forecast for Almaty (Open-Meteo)
 *   GET  /api/sport          — read Sport 2027 state
 *   POST /api/sport          — update Sport 2027 check-in / weigh-in / penalty / freeze
 *   GET  /api/infra/contours — sanitized 7-contour status & telemetry from Prometheus
 */

import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { ProxyAgent } from 'undici';

import { collectContours } from './prometheusContours.js';
import { buildCachedNowPulse, fetchWakatimeNow, nowPulseIntervalMs } from './nowPulse.js';
import { applySportUpdate, loadSportState, saveSportState } from './sportState.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

// The host ISP blocks Open-Meteo's IP, so /api/forecast routes through
// WEATHER_PROXY=http://user:pass@host:port when set (unset -> direct).
const WEATHER_PROXY = process.env.WEATHER_PROXY || '';
const weatherDispatcher = WEATHER_PROXY ? new ProxyAgent(WEATHER_PROXY) : undefined;

const WEATHER_LAT = Number(process.env.WEATHER_LAT) || 43.25249;
const WEATHER_LON = Number(process.env.WEATHER_LON) || 76.91150;

const PROMETHEUS_URL = process.env.PROMETHEUS_URL || 'http://prometheus:9090';
const INFRA_PULSE_INTERVAL_MS = 30000;

const DASHBOARD_PASS = process.env.DASHBOARD_PASS;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const VAULT_PATH = process.env.VAULT_PATH || '/Users/ivanakimkin/Documents/1';
const METRICS_PATH = process.env.METRICS_PATH || join(__dirname, '..', 'data', 'metrics.json');
const SPORT_STATE_PATH = process.env.SPORT_STATE_PATH || join(dirname(METRICS_PATH), 'sport_state.json');

function makeSessionToken() {
  return crypto.createHmac('sha256', SESSION_SECRET).update(DASHBOARD_PASS || '').digest('hex');
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  header.split(';').forEach((c) => {
    const [key, ...v] = c.trim().split('=');
    if (key) cookies[key] = decodeURIComponent(v.join('='));
  });
  return cookies;
}

function isAuthed(req) {
  if (!DASHBOARD_PASS) return true;
  const cookies = parseCookies(req.headers.cookie);
  return cookies.dashboard_session === makeSessionToken();
}

app.use(cors());
app.use(express.json());

// ---- Auth ----

app.post('/api/login', (req, res) => {
  const { password } = req.body || {};
  if (!DASHBOARD_PASS || password === DASHBOARD_PASS) {
    res.setHeader(
      'Set-Cookie',
      `dashboard_session=${makeSessionToken()}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}`,
    );
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: 'Неверный пароль' });
});

app.get('/api/auth-check', (req, res) => {
  if (isAuthed(req)) return res.json({ ok: true });
  return res.status(401).json({ error: 'Unauthorized' });
});

app.use('/api', (req, res, next) => {
  if (req.path === '/login' || req.path === '/auth-check') return next();
  if (isAuthed(req)) return next();
  return res.status(401).json({ error: 'Unauthorized' });
});

io.use((socket, next) => {
  if (!DASHBOARD_PASS) return next();
  const cookies = parseCookies(socket.handshake.headers.cookie);
  if (cookies.dashboard_session === makeSessionToken()) return next();
  return next(new Error('Unauthorized'));
});

// ---- Metrics & Obsidian Sync Helpers ----

function loadMetrics() {
  try {
    return JSON.parse(readFileSync(METRICS_PATH, 'utf-8'));
  } catch {
    return { days: {}, meta: {} };
  }
}

function saveMetrics(data) {
  data.meta = data.meta || {};
  data.meta.last_updated = new Date().toISOString();
  writeFileSync(METRICS_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

function getISOWeek(dateStr) {
  const dt = new Date(dateStr);
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function findDailyNote(dateStr) {
  const [year, monthNum] = dateStr.split('-');
  const monthNames = {
    '01': '01-Январь', '02': '02-Февраль', '03': '03-Март',
    '04': '04-Апрель', '05': '05-Май', '06': '06-Июнь',
    '07': '07-Июль', '08': '08-Август', '09': '09-Сентябрь',
    '10': '10-Октябрь', '11': '11-Ноябрь', '12': '12-Декабрь',
  };

  const candidates = [
    join(VAULT_PATH, 'Жизнь', 'Daily', year, monthNames[monthNum] || '', `${dateStr}.md`),
    join(VAULT_PATH, 'Жизнь', 'Daily', `${dateStr}.md`),
  ];

  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return candidates[1];
}

function parseFrontmatter(filePath) {
  try {
    const content = readFileSync(filePath, 'utf-8');
    const match = content.match(/^---\s*\n([\s\S]*?)\n---/);
    if (!match) return null;

    const result = {};
    for (const line of match[1].split('\n')) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const val = line.slice(colonIdx + 1).trim().replace(/^["']|["']$/g, '');

      if (key === 'mood' && val) {
        const num = parseInt(val, 10);
        if (!Number.isNaN(num)) result.mood = num;
      } else if (key === 'Питание_до_20') {
        result.food_before_20 = val.toLowerCase() === 'true';
      } else if (key === 'Сон_8ч_и_до_9') {
        result.sleep_goal = val.toLowerCase() === 'true';
      } else if (key === 'Работа_над_проектом') {
        result.project_work = val.toLowerCase() === 'true';
      }
    }
    return Object.keys(result).length ? result : null;
  } catch {
    return null;
  }
}

function syncFromVault(daysBack = 14) {
  const metrics = loadMetrics();
  const today = new Date();
  let updated = 0;

  for (let i = 0; i < daysBack; i += 1) {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - i);
    const dateStr = dt.toISOString().slice(0, 10);

    const notePath = findDailyNote(dateStr);
    if (!existsSync(notePath)) continue;

    const fm = parseFrontmatter(notePath);
    if (!fm) continue;

    if (!metrics.days[dateStr]) {
      const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
      metrics.days[dateStr] = {
        date: dateStr,
        weekday: weekdays[dt.getDay()],
        week_iso: getISOWeek(dateStr),
      };
    }
    if (!metrics.days[dateStr].manual) {
      metrics.days[dateStr].manual = {};
    }

    if (fm.mood != null) metrics.days[dateStr].manual.mood = fm.mood;
    if (fm.food_before_20 != null) metrics.days[dateStr].manual.food_before_20 = fm.food_before_20;
    updated += 1;
  }

  if (updated > 0) {
    saveMetrics(metrics);
    console.log(`Synced ${updated} days from Obsidian vault`);
  }

  return metrics;
}

// ---- Realtime Pulses ----

async function emitNowPulse() {
  try {
    const fresh = await fetchWakatimeNow(process.env.WAKATIME_API_KEY);
    const pulse = fresh || buildCachedNowPulse(loadMetrics());
    if (!pulse) return;
    io.emit('now_pulse', { ...pulse, updated_at: new Date().toISOString() });
  } catch (e) {
    const cached = buildCachedNowPulse(loadMetrics());
    if (!cached) {
      console.warn('now_pulse skipped:', e.message);
      return;
    }
    io.emit('now_pulse', { ...cached, updated_at: new Date().toISOString(), stale: true });
  }
}

async function emitInfraPulse() {
  try {
    const payload = await collectContours({ prometheusUrl: PROMETHEUS_URL, minutes: 60 });
    io.emit('infra_pulse', {
      up: payload.summary.up,
      total: payload.summary.total,
      source: payload.source,
      updatedAt: payload.updatedAt,
    });
  } catch (e) {
    console.warn('infra_pulse skipped:', e.message);
  }
}

// ---- Routes ----

app.get('/api/infra/contours', async (req, res) => {
  try {
    const payload = await collectContours({
      prometheusUrl: PROMETHEUS_URL,
      minutes: req.query.minutes,
    });
    res.json(payload);
  } catch (err) {
    console.warn('infra contours fallback:', err.message);
    res.json(await collectContours({ prometheusUrl: '', minutes: req.query.minutes }));
  }
});

app.get('/api/forecast', async (_req, res) => {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${WEATHER_LAT}&longitude=${WEATHER_LON}&daily=temperature_2m_max,temperature_2m_min,weathercode,precipitation_sum,sunrise,sunset&hourly=temperature_2m,weathercode&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,surface_pressure&timezone=auto&forecast_days=7`;
    const response = await fetch(url, weatherDispatcher ? { dispatcher: weatherDispatcher } : undefined);
    const data = await response.json();

    const WMO = {
      0: ['Ясно', '☀️'], 1: ['Малооблачно', '🌤'], 2: ['Облачно', '⛅'], 3: ['Пасмурно', '☁️'],
      45: ['Туман', '🌫'], 48: ['Изморось', '🌫'],
      51: ['Морось', '🌧'], 53: ['Морось', '🌧'], 55: ['Сильная морось', '🌧'],
      56: ['Ледяная морось', '🌧'], 57: ['Ледяная морось', '🌧'],
      61: ['Дождь', '🌧'], 63: ['Умеренный дождь', '🌧'], 65: ['Сильный дождь', '🌧'],
      66: ['Ледяной дождь', '🌧'], 67: ['Ледяной дождь', '🌧'],
      71: ['Снег', '🌨'], 73: ['Умеренный снег', '🌨'], 75: ['Сильный снег', '🌨'],
      77: ['Снежная крупа', '🌨'],
      80: ['Ливень', '🌧'], 81: ['Сильный ливень', '🌧'], 82: ['Штормовой ливень', '🌧'],
      85: ['Снежный ливень', '🌨'], 86: ['Снежный ливень', '🌨'],
      95: ['Гроза', '⛈'], 96: ['Гроза с градом', '⛈'], 99: ['Гроза', '⛈'],
    };

    const WEEKDAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const daily = data.daily || {};
    const hourlyRaw = data.hourly || {};

    const days = (daily.time || []).map((date, i) => {
      const code = daily.weathercode?.[i] ?? 0;
      const [desc, icon] = WMO[code] || ['?', '❓'];
      const dt = new Date(`${date}T12:00:00`);
      return {
        date,
        weekday: WEEKDAYS[dt.getDay()],
        temp_max: daily.temperature_2m_max?.[i],
        temp_min: daily.temperature_2m_min?.[i],
        precip: daily.precipitation_sum?.[i],
        sunrise: daily.sunrise?.[i],
        sunset: daily.sunset?.[i],
        desc,
        icon,
      };
    });

    const hourly = (hourlyRaw.time || []).map((timeStr, i) => {
      const code = hourlyRaw.weathercode?.[i] ?? 0;
      const [, icon] = WMO[code] || ['?', '❓'];
      return {
        time: timeStr,
        temp: hourlyRaw.temperature_2m?.[i],
        icon,
      };
    });

    const currentRaw = data.current || {};
    const current = {
      temp: currentRaw.temperature_2m,
      feels_like: currentRaw.apparent_temperature,
      humidity: currentRaw.relative_humidity_2m,
      wind: currentRaw.wind_speed_10m,
      pressure: currentRaw.surface_pressure,
    };

    res.json({ days, hourly, current, location: 'Алматы' });
  } catch (err) {
    console.error('Forecast error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sport', (_req, res) => {
  try {
    res.json(loadSportState(SPORT_STATE_PATH));
  } catch (err) {
    console.error('GET sport error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sport', (req, res) => {
  try {
    const current = loadSportState(SPORT_STATE_PATH);
    const state = applySportUpdate(current, req.body || {});
    saveSportState(SPORT_STATE_PATH, state);
    res.json({ ok: true, state });
  } catch (err) {
    console.error('POST sport error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sync', (req, res) => {
  try {
    const days = parseInt(req.query.days, 10) || 14;
    const metrics = syncFromVault(days);
    metrics.meta = { ...(metrics.meta || {}), sport_state: loadSportState(SPORT_STATE_PATH) };
    res.json(metrics);
  } catch (err) {
    console.error('Sync error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/metrics', (_req, res) => {
  try {
    const metrics = loadMetrics();
    metrics.meta = { ...(metrics.meta || {}), sport_state: loadSportState(SPORT_STATE_PATH) };
    res.json(metrics);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Start ----

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Life Dashboard API on http://localhost:${PORT}`);
  console.log(`  Vault: ${VAULT_PATH}`);
  console.log(`  Metrics: ${METRICS_PATH}`);

  try {
    syncFromVault(14);
  } catch (e) {
    console.warn('Initial vault sync failed:', e.message);
  }

  emitNowPulse();
  emitInfraPulse();
  setInterval(emitNowPulse, nowPulseIntervalMs());
  setInterval(emitInfraPulse, INFRA_PULSE_INTERVAL_MS);
});
