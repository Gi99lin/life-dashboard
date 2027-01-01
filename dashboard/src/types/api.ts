export type TabId = 'remote' | 'overview' | 'infra';

export interface SleepPhases {
  deep?: number;
  light?: number;
  rem?: number;
  awake?: number;
  deep_h?: number;
  light_h?: number;
  rem_h?: number;
  awake_h?: number;
}

export interface GarminActivity {
  name?: string;
  activityName?: string;
  type?: string;
  activityType?: { typeKey?: string };
  category?: 'home_strength' | 'karting' | 'other';
}

export interface DayEntry {
  date: string;
  weekday?: string;
  week_iso?: string;
  manual?: {
    mood?: number | null;
    food_before_20?: boolean;
    note?: string;
  };
  garmin?: {
    sleep_hours?: number | null;
    sleep_score?: number | null;
    sleep_phases?: SleepPhases;
    body_battery_max?: number | null;
    body_battery_min?: number | null;
    steps?: number | null;
    stress_avg?: number | null;
    resting_hr?: number | null;
    spo2_avg?: number | null;
    spo2_low?: number | null;
    weight_kg?: number | null;
    activities?: GarminActivity[];
  };
  git?: {
    commits?: number;
    repos?: string[];
  };
  wakatime?: {
    total_h?: number;
    focus_h?: number;
    by_language?: Record<string, number>;
    by_project?: Record<string, number>;
  };
  github?: {
    prs_merged?: number;
    reviews?: number;
    streak?: number;
    additions?: number;
    deletions?: number;
  };
  schedule?: {
    hours_work?: number;
    hours_sleep?: number;
  };
  readiness?: {
    score?: number | null;
    sleep?: number | null;
    energy?: number | null;
    calm?: number | null;
    hrv?: number | null;
  };
}

export interface CorrelationPair {
  a: string;
  b: string;
  r: number;
}

export interface CorrelationsMeta {
  labels: string[];
  matrix: Array<Array<number | null>>;
  strongest?: CorrelationPair[];
}

export interface SportCheckin {
  date: string;
  weight_kg?: number;
  waist_cm?: number;
  pullups?: number;
  dips_or_pushups?: number;
  leg_raises?: number;
  best_lap_s?: number;
  lap_delta_s?: number;
  track?: string;
  note?: string;
}

export interface SportPenalty {
  week_iso: string;
  missed?: number;
  amount_rub?: number;
  paid?: boolean;
  note?: string;
}

export interface SportMilestone {
  weeks: number;
  label: string;
}

export interface SportWeighIn {
  date: string;
  weight_kg: number;
  body_fat_pct?: number;
}

export interface SportState {
  targets?: {
    home_per_week?: number;
    karting_per_week?: number;
    penalty_rub?: number;
    penalty_fund?: string;
  };
  milestones?: SportMilestone[];
  checkins?: SportCheckin[];
  penalties?: SportPenalty[];
  frozen_weeks?: string[];
  manual_weigh_ins?: SportWeighIn[];
}

export interface SportAutoMeta {
  current_week_iso?: string;
  home_done?: number;
  home_days?: string[];
  karting_done?: number;
  karting_days?: string[];
  green_streak?: number;
  weight_7d_avg?: number;
  weight_delta_7d?: number;
}

export interface NowPulse {
  activity: string;
  project?: string | null;
  focus_min: number;
  source: string;
  updated_at?: string;
  stale?: boolean;
}

export interface InfraPulse {
  up: number;
  total: number;
  source: 'prometheus' | 'fallback';
  updatedAt: string;
}

export interface MetricsPayload {
  days: Record<string, DayEntry>;
  meta?: {
    last_updated?: string;
    now?: NowPulse;
    ai_brief?: {
      text?: string;
      sources?: string[];
    };
    correlations?: CorrelationsMeta;
    sport_state?: SportState;
    sport_auto?: SportAutoMeta;
  };
}

export interface ForecastDay {
  date: string;
  weekday: string;
  temp_max: number;
  temp_min: number;
  precip?: number;
  sunrise?: string;
  sunset?: string;
  desc: string;
  icon: string;
}

export interface ForecastHour {
  time: string;
  temp: number;
  icon: string;
}

export interface ForecastPayload {
  location?: string;
  current: {
    temp: number;
    feels_like: number;
    humidity: number;
    wind: number;
    pressure: number;
  };
  days: ForecastDay[];
  hourly: ForecastHour[];
}

export type ContourStatus = 'up' | 'down' | 'unknown';
export type InfraWindow = 60 | 360 | 1440;

export interface SeriesPoint {
  t: number;
  v: number;
}

export interface ContourService {
  name: string;
  url?: string;
}

export interface ContainerMetric {
  name: string;
  cpuPct: number;
  ramMb: number;
}

export interface ContourItem {
  id: string;
  name: string;
  role: string;
  egress: 'direct' | 'failover' | 'dedicated' | 'isolated';
  egressLabel: string;
  isolated: boolean;
  status: ContourStatus;
  metrics: {
    cpuPct: number | null;
    ramPct: number | null;
    diskPct: number | null;
    uptimeSec: number | null;
  };
  series: {
    cpu: SeriesPoint[];
    ram: SeriesPoint[];
  };
  containers: ContainerMetric[];
  services: ContourService[];
}

export interface GraphEdge {
  from: string;
  to: string;
  kind: 'ingress' | 'vpn' | 'route' | 'llm' | 'monitor' | 'egress';
}

export interface InfraContoursPayload {
  source: 'prometheus' | 'fallback';
  updatedAt: string;
  minutes: InfraWindow;
  summary: {
    total: number;
    up: number;
    down: number;
    unknown: number;
    avgCpuPct: number | null;
    avgRamPct: number | null;
    totalContainers?: number;
  };
  contours: ContourItem[];
  edges: GraphEdge[];
}
