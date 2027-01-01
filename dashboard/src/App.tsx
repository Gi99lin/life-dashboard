import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type {
  ForecastPayload,
  InfraContoursPayload,
  InfraPulse,
  InfraWindow,
  MetricsPayload,
  NowPulse,
  SportState,
  TabId,
} from './types/api';
import { checkAuth, fetchForecast, fetchInfraContours, fetchMetrics } from './lib/api';
import { LoginScreen } from './components/LoginScreen';
import { Topbar } from './components/Topbar';
import { RemoteView } from './components/RemoteView';
import { OverviewView } from './components/OverviewView';
import { InfraView } from './components/InfraView';
import { ErrorBoundary } from './components/ErrorBoundary';

function parseHashTab(): TabId {
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (hash === 'overview') return 'overview';
  if (hash === 'infra') return 'infra';
  return 'remote';
}

export function App() {
  const [authState, setAuthState] = useState<'checking' | 'authed' | 'unauth'>('checking');
  const [authError, setAuthError] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>(parseHashTab);
  const [remoteMounted, setRemoteMounted] = useState<boolean>(() => parseHashTab() === 'remote');

  const [syncStatus, setSyncStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [metrics, setMetrics] = useState<MetricsPayload>({ days: {}, meta: {} });
  const [forecast, setForecast] = useState<ForecastPayload | null>(null);
  const [nowPulse, setNowPulse] = useState<NowPulse | null>(null);
  const [infraPulse, setInfraPulse] = useState<InfraPulse | null>(null);

  const [infraMinutes, setInfraMinutes] = useState<InfraWindow>(60);
  const [infraData, setInfraData] = useState<InfraContoursPayload | null>(null);
  const [infraLoading, setInfraLoading] = useState(false);

  const selectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    if (tab === 'remote') setRemoteMounted(true);
    const nextHash = `#${tab}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashTab();
      setActiveTab(next);
      if (next === 'remote') setRemoteMounted(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    checkAuth().then((ok) => {
      if (!active) return;
      setAuthState(ok ? 'authed' : 'unauth');
    });
    return () => {
      active = false;
    };
  }, []);

  const loadInfra = useCallback(async (minutes: InfraWindow) => {
    setInfraLoading(true);
    try {
      const payload = await fetchInfraContours(minutes);
      setInfraData(payload);
      setInfraPulse({
        up: payload.summary.up,
        total: payload.summary.total,
        source: payload.source,
        updatedAt: payload.updatedAt,
      });
    } catch {
      // keep previous infraData if transient failure
    } finally {
      setInfraLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authState !== 'authed') return;
    let cancelled = false;

    setSyncStatus('loading');
    fetchMetrics().then((payload) => {
      if (cancelled) return;
      setMetrics(payload);
      setSyncStatus(Object.keys(payload.days || {}).length ? 'ok' : 'error');
    });
    fetchForecast().then((payload) => {
      if (!cancelled) setForecast(payload);
    });
    loadInfra(infraMinutes);

    return () => {
      cancelled = true;
    };
    // Initial data load runs once per authenticated session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authState]);

  useEffect(() => {
    if (authState !== 'authed') return;
    const socket = io('/', { autoConnect: true });

    socket.on('connect_error', (err) => {
      if (err.message === 'Unauthorized') {
        setAuthError('Сессия истекла');
        setAuthState('unauth');
      }
    });
    socket.on('now_pulse', (pulse: NowPulse) => setNowPulse(pulse));
    socket.on('infra_pulse', (pulse: InfraPulse) => setInfraPulse(pulse));

    return () => {
      socket.disconnect();
    };
  }, [authState]);

  const handleChangeMinutes = useCallback(
    (next: InfraWindow) => {
      setInfraMinutes(next);
      loadInfra(next);
    },
    [loadInfra],
  );

  const handleSportUpdated = useCallback((nextState: SportState) => {
    setMetrics((prev) => ({
      ...prev,
      meta: { ...(prev.meta || {}), sport_state: nextState },
    }));
  }, []);

  if (authState === 'checking') {
    return (
      <div className="login-screen">
        <div className="mono" style={{ color: 'var(--fg-muted)', fontSize: 12 }}>
          Загрузка...
        </div>
      </div>
    );
  }

  if (authState === 'unauth') {
    return (
      <LoginScreen
        initialError={authError}
        onSuccess={() => {
          setAuthError('');
          setAuthState('authed');
        }}
      />
    );
  }

  return (
    <div className={`shell${activeTab === 'remote' ? ' shell--remote' : ''}`}>
      <Topbar
        activeTab={activeTab}
        syncStatus={syncStatus}
        forecast={forecast}
        onSelectTab={selectTab}
      />

      {remoteMounted && <RemoteView active={activeTab === 'remote'} />}

      {activeTab === 'overview' && (
        <ErrorBoundary section="Обзор">
          <OverviewView
            data={metrics}
            nowPulse={nowPulse}
            infraPulse={infraPulse}
            onSportUpdated={handleSportUpdated}
            onOpenInfra={() => selectTab('infra')}
          />
        </ErrorBoundary>
      )}

      {activeTab === 'infra' && (
        <ErrorBoundary section="Инфраструктура">
          <InfraView
            data={infraData}
            minutes={infraMinutes}
            loading={infraLoading}
            onChangeMinutes={handleChangeMinutes}
            onRefresh={() => loadInfra(infraMinutes)}
          />
        </ErrorBoundary>
      )}
    </div>
  );
}
