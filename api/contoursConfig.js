/**
 * Contours topology configuration for Life Dashboard v3.
 *
 * SECURITY: Only server-side DEFAULT_TARGET_MAP and DEFAULT_CADVISOR_TARGET_MAP
 * contain internal Prometheus scrape targets. CONTOURS and GRAPH_EDGES are safe
 * to serialize to clients and must NEVER include internal IPs, proxy IPs,
 * VLAN numbers, VMIDs, internal ports, SSH aliases, or `.home.arpa` hostnames.
 */

export const DEFAULT_TARGET_MAP = {
  '10.10.10.10:9100': 'edge',
  'node-exporter:9100': 'personal',
  '10.10.20.10:9100': 'personal',
  '10.10.30.10:9100': 'apps',
  '10.10.40.10:9100': 'dev',
  '10.10.50.10:9100': 'agents',
  '10.10.60.10:9100': 'llm',
  '10.10.70.10:9100': 'corp',
};

export const DEFAULT_CADVISOR_TARGET_MAP = {
  '10.10.10.10:9101': 'edge',
  'cadvisor:8080': 'personal',
  '10.10.20.10:9101': 'personal',
  '10.10.30.10:9101': 'apps',
  '10.10.40.10:9101': 'dev',
  '10.10.50.10:9101': 'agents',
  '10.10.60.10:9101': 'llm',
  '10.10.70.10:9101': 'corp',
};

function parseTargetOverride(envValue, fallback) {
  if (!envValue) return { ...fallback };
  try {
    const parsed = JSON.parse(envValue);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...fallback };
    }
    const validIds = new Set(CONTOURS.map((c) => c.id));
    const map = {};
    for (const [instance, id] of Object.entries(parsed)) {
      if (typeof instance === 'string' && typeof id === 'string' && validIds.has(id)) {
        map[instance] = id;
      }
    }
    return Object.keys(map).length ? map : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

export function getTargetMap(envValue = process.env.PROMETHEUS_TARGETS_JSON) {
  return parseTargetOverride(envValue, DEFAULT_TARGET_MAP);
}

export function getCadvisorTargetMap(envValue = process.env.PROMETHEUS_CADVISOR_TARGETS_JSON) {
  return parseTargetOverride(envValue, DEFAULT_CADVISOR_TARGET_MAP);
}

export const CONTOURS = [
  {
    id: 'edge',
    name: 'Edge',
    role: 'Публичный вход',
    egress: 'direct',
    egressLabel: 'Прямой выход',
    isolated: false,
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
    services: [
      { name: 'OmniRoute Gateway' },
    ],
  },
  {
    id: 'corp',
    name: 'Corp',
    role: 'Рабочий контур',
    egress: 'isolated',
    egressLabel: 'Изолированный прямой выход',
    isolated: true,
    services: [
      { name: 'Удалённый рабочий стол', url: 'https://rdp.gigglin.tech' },
      { name: 'Рабочая Linux-среда' },
    ],
  },
];

export const GRAPH_EDGES = [
  // Ingress -> Router
  { from: 'internet', to: 'router', kind: 'ingress' },
  { from: 'vpn', to: 'router', kind: 'vpn' },

  // Router -> Contours
  { from: 'router', to: 'edge', kind: 'route' },
  { from: 'router', to: 'personal', kind: 'route' },
  { from: 'router', to: 'apps', kind: 'route' },
  { from: 'router', to: 'dev', kind: 'route' },
  { from: 'router', to: 'agents', kind: 'route' },
  { from: 'router', to: 'llm', kind: 'route' },
  { from: 'router', to: 'corp', kind: 'route' },

  // Edge proxy routes -> internal contours
  { from: 'edge', to: 'personal', kind: 'route' },
  { from: 'edge', to: 'apps', kind: 'route' },
  { from: 'edge', to: 'dev', kind: 'route' },
  { from: 'edge', to: 'corp', kind: 'route' },

  // Shared LLM gateway links
  { from: 'personal', to: 'llm', kind: 'llm' },
  { from: 'apps', to: 'llm', kind: 'llm' },
  { from: 'dev', to: 'llm', kind: 'llm' },
  { from: 'agents', to: 'llm', kind: 'llm' },

  // Prometheus monitoring scrape links from Personal
  { from: 'personal', to: 'edge', kind: 'monitor' },
  { from: 'personal', to: 'apps', kind: 'monitor' },
  { from: 'personal', to: 'dev', kind: 'monitor' },
  { from: 'personal', to: 'agents', kind: 'monitor' },
  { from: 'personal', to: 'llm', kind: 'monitor' },
  { from: 'personal', to: 'corp', kind: 'monitor' },

  // Egress categories
  { from: 'edge', to: 'egress-direct', kind: 'egress' },
  { from: 'apps', to: 'egress-direct', kind: 'egress' },
  { from: 'corp', to: 'egress-direct', kind: 'egress' },
  { from: 'personal', to: 'egress-failover', kind: 'egress' },
  { from: 'dev', to: 'egress-failover', kind: 'egress' },
  { from: 'agents', to: 'egress-dedicated', kind: 'egress' },
  { from: 'llm', to: 'egress-dedicated', kind: 'egress' },
];
