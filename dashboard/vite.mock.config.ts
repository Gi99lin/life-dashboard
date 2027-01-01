import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import {
  buildMockContours,
  buildMockForecast,
  buildMockMetrics,
  createMockSportState,
} from './src/mock/mockData.ts';

interface MinimalReq {
  url?: string;
  method?: string;
  on(event: string, listener: (chunk?: unknown) => void): void;
}

function readBody(req: MinimalReq): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += String(chunk); });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function mockApiPlugin(): Plugin {
  const sportState = createMockSportState();

  return {
    name: 'life-dashboard-mock-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const reqUrl = new URL(req.url || '/', 'http://localhost');
        const path = reqUrl.pathname;

        const sendJson = (payload: unknown, status = 200) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(payload));
        };

        if (path === '/api/auth-check') return sendJson({ ok: true });
        if (path === '/api/login' && req.method === 'POST') return sendJson({ ok: true });
        if (path === '/api/sync' || path === '/api/metrics') {
          const metrics = buildMockMetrics(sportState);
          return sendJson(metrics);
        }
        if (path === '/api/forecast') return sendJson(buildMockForecast());
        if (path === '/api/sport' && req.method === 'GET') return sendJson(sportState);
        if (path === '/api/sport' && req.method === 'POST') {
          const body = await readBody(req);
          const checkin = body.checkin as Record<string, unknown> | undefined;
          if (checkin && typeof checkin === 'object') {
            const date = String(checkin.date || new Date().toISOString().slice(0, 10));
            const idx = sportState.checkins.findIndex((c) => c.date === date);
            const entry = { ...checkin, date };
            if (idx >= 0) sportState.checkins[idx] = { ...sportState.checkins[idx], ...entry };
            else sportState.checkins.push(entry);
            if (typeof checkin.weight_kg === 'number') {
              const wIdx = sportState.manual_weigh_ins.findIndex((w) => w.date === date);
              if (wIdx >= 0) sportState.manual_weigh_ins[wIdx] = { date, weight_kg: checkin.weight_kg };
              else sportState.manual_weigh_ins.push({ date, weight_kg: checkin.weight_kg });
            }
          }
          return sendJson({ ok: true, state: sportState });
        }
        if (path === '/api/infra/contours') {
          const minutes = Number(reqUrl.searchParams.get('minutes')) || 60;
          return sendJson(buildMockContours(minutes));
        }
        if (path.startsWith('/socket.io')) {
          res.statusCode = 200;
          return res.end('');
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), mockApiPlugin()],
  server: {
    port: 5174,
    open: false,
  },
});
