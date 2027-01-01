import type {
  ForecastPayload,
  InfraContoursPayload,
  InfraWindow,
  MetricsPayload,
  SportCheckin,
  SportState,
} from '../types/api';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function checkAuth(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth-check');
    return res.ok;
  } catch {
    return false;
  }
}

export async function login(password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) return { ok: true };
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: payload.error || 'Неверный пароль' };
  } catch {
    return { ok: false, error: 'Ошибка соединения с сервером' };
  }
}

export async function fetchMetrics(): Promise<MetricsPayload> {
  try {
    return await fetchJson<MetricsPayload>('/api/sync');
  } catch {
    try {
      return await fetchJson<MetricsPayload>('/api/metrics');
    } catch {
      return { days: {}, meta: {} };
    }
  }
}

export async function fetchForecast(): Promise<ForecastPayload | null> {
  try {
    return await fetchJson<ForecastPayload>('/api/forecast');
  } catch {
    return null;
  }
}

export async function postSportCheckin(checkin: SportCheckin): Promise<SportState> {
  const payload = await fetchJson<{ ok: boolean; state: SportState }>('/api/sport', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ checkin }),
  });
  return payload.state;
}

export async function fetchInfraContours(minutes: InfraWindow): Promise<InfraContoursPayload> {
  return fetchJson<InfraContoursPayload>(`/api/infra/contours?minutes=${minutes}`);
}
