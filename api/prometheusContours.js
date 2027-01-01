/**
 * Prometheus-backed 7-contour infrastructure & container collector.
 *
 * Maps internal Prometheus `instance` labels to opaque contour IDs strictly
 * server-side and strips all internal identifiers from the returned payload.
 */

import { CONTOURS, GRAPH_EDGES, getCadvisorTargetMap, getTargetMap } from './contoursConfig.js';

const ALLOWED_MINUTES = [60, 360, 1440];
const REQUEST_TIMEOUT_MS = 4000;

export const PROMQL = {
  up: 'up{job="node-exporter"}',
  cpu: '100 - (avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)',
  ram: '(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100',
  disk: '(1 - (node_filesystem_avail_bytes{mountpoint="/",fstype!~"tmpfs|overlay"} / node_filesystem_size_bytes{mountpoint="/",fstype!~"tmpfs|overlay"})) * 100',
  uptime: 'time() - node_boot_time_seconds',
  containerCpu: 'sum by (instance, name, image) (rate(container_cpu_usage_seconds_total{name!=""}[5m])) * 100',
  containerRam: 'sum by (instance, name, image) (container_memory_working_set_bytes{name!=""}) / 1048576',
};

export function clampMinutes(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 60;
  if (ALLOWED_MINUTES.includes(num)) return num;
  if (num <= 120) return 60;
  if (num <= 720) return 360;
  return 1440;
}

function round1(value) {
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 10) / 10;
}

function clampPct(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return round1(Math.max(0, Math.min(100, num)));
}

export function normalizeContainerName(metric) {
  if (!metric || typeof metric !== 'object') return null;
  let raw = typeof metric.name === 'string' ? metric.name.trim().replace(/^\//, '') : '';

  // Some containerd-backed nodes report the 12-64 hex container ID as `name`;
  // fall back to the image basename instead of dropping the container.
  if (!raw || /^[a-f0-9]{12,64}$/i.test(raw)) {
    raw = typeof metric.image === 'string'
      ? metric.image
        .trim()
        .split('@')[0]
        .replace(/^.*\//, '')
        .replace(/:.*$/, '')
      : '';
  }

  if (!raw) return null;
  if (/^[a-f0-9]{12,64}$/i.test(raw)) return null;
  if (/^(POD|pause)$/i.test(raw)) return null;
  // Never leak anything containing IP/port-like patterns
  if (/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(raw) || /:\d{2,5}\b/.test(raw)) return null;

  return raw.slice(0, 64);
}

function parseVectorToMap(payload, targetMap, transform = (v) => v) {
  const out = new Map();
  const results = payload?.data?.result;
  if (!Array.isArray(results)) return out;

  for (const item of results) {
    const instance = item?.metric?.instance;
    const contourId = instance ? targetMap[instance] : undefined;
    if (!contourId) continue;

    const rawVal = item?.value?.[1];
    const num = Number(rawVal);
    if (!Number.isFinite(num)) continue;

    const transformed = transform(num);
    if (transformed !== null) {
      out.set(contourId, transformed);
    }
  }
  return out;
}

function parseMatrixToSeriesMap(payload, targetMap, transform = clampPct) {
  const out = new Map();
  const results = payload?.data?.result;
  if (!Array.isArray(results)) return out;

  for (const item of results) {
    const instance = item?.metric?.instance;
    const contourId = instance ? targetMap[instance] : undefined;
    if (!contourId) continue;

    const values = Array.isArray(item?.values) ? item.values : [];
    const points = [];
    for (const pair of values) {
      const t = Number(pair?.[0]);
      const v = transform(pair?.[1]);
      if (Number.isFinite(t) && v !== null) {
        points.push({ t: Math.round(t), v });
      }
    }
    if (points.length) {
      out.set(contourId, points);
    }
  }
  return out;
}

export function parseContainersMap(cpuPayload, ramPayload, cadvisorTargetMap) {
  const byContour = new Map();

  const ensureEntry = (contourId, name) => {
    if (!byContour.has(contourId)) byContour.set(contourId, new Map());
    const bucket = byContour.get(contourId);
    if (!bucket.has(name)) bucket.set(name, { name, cpuPct: 0, ramMb: 0, count: 0 });
    return bucket.get(name);
  };

  for (const item of ramPayload?.data?.result || []) {
    const instance = item?.metric?.instance;
    const contourId = instance ? cadvisorTargetMap[instance] : undefined;
    if (!contourId) continue;
    const name = normalizeContainerName(item?.metric);
    if (!name) continue;
    const ramMb = Number(item?.value?.[1]);
    if (!Number.isFinite(ramMb) || ramMb < 0) continue;
    const entry = ensureEntry(contourId, name);
    entry.ramMb = round1(entry.ramMb + ramMb) ?? entry.ramMb;
    entry.count += 1;
  }

  for (const item of cpuPayload?.data?.result || []) {
    const instance = item?.metric?.instance;
    const contourId = instance ? cadvisorTargetMap[instance] : undefined;
    if (!contourId) continue;
    const name = normalizeContainerName(item?.metric);
    if (!name) continue;
    const cpuPct = Number(item?.value?.[1]);
    if (!Number.isFinite(cpuPct) || cpuPct < 0) continue;
    const entry = ensureEntry(contourId, name);
    entry.cpuPct = round1(entry.cpuPct + cpuPct) ?? entry.cpuPct;
  }

  const out = new Map();
  for (const [contourId, bucket] of byContour.entries()) {
    const list = [...bucket.values()]
      .map(({ name, cpuPct, ramMb, count }) => ({
        name: count > 1 ? `${name} ×${count}` : name,
        cpuPct,
        ramMb,
      }))
      .sort((a, b) => b.ramMb - a.ramMb || b.cpuPct - a.cpuPct || a.name.localeCompare(b.name));
    out.set(contourId, list);
  }
  return out;
}

function avg(nums) {
  if (!nums.length) return null;
  return round1(nums.reduce((sum, n) => sum + n, 0) / nums.length);
}

export function assembleContoursPayload({
  instant = {},
  ranges = {},
  minutes = 60,
  targetMap = getTargetMap(),
  cadvisorTargetMap = getCadvisorTargetMap(),
  now = new Date(),
} = {}) {
  const normalizedMinutes = clampMinutes(minutes);

  const hasAnyResponse = [
    instant.up,
    instant.cpu,
    instant.ram,
    instant.disk,
    instant.uptime,
    instant.containerCpu,
    instant.containerRam,
    ranges.cpu,
    ranges.ram,
  ].some((r) => r && r.status === 'success' && Array.isArray(r.data?.result));

  const upMap = parseVectorToMap(instant.up, targetMap, (v) => (v >= 1 ? 1 : 0));
  const cpuMap = parseVectorToMap(instant.cpu, targetMap, clampPct);
  const ramMap = parseVectorToMap(instant.ram, targetMap, clampPct);
  const diskMap = parseVectorToMap(instant.disk, targetMap, clampPct);
  const uptimeMap = parseVectorToMap(instant.uptime, targetMap, (v) => (v >= 0 ? Math.round(v) : null));
  const cpuSeriesMap = parseMatrixToSeriesMap(ranges.cpu, targetMap, clampPct);
  const ramSeriesMap = parseMatrixToSeriesMap(ranges.ram, targetMap, clampPct);
  const containersMap = parseContainersMap(instant.containerCpu, instant.containerRam, cadvisorTargetMap);

  let upCount = 0;
  let downCount = 0;
  let unknownCount = 0;
  let totalContainers = 0;
  const cpuSamples = [];
  const ramSamples = [];

  const contours = CONTOURS.map((meta) => {
    const upVal = upMap.has(meta.id) ? upMap.get(meta.id) : null;
    const status = upVal === 1 ? 'up' : upVal === 0 ? 'down' : 'unknown';

    if (status === 'up') upCount += 1;
    else if (status === 'down') downCount += 1;
    else unknownCount += 1;

    const cpuPct = cpuMap.get(meta.id) ?? null;
    const ramPct = ramMap.get(meta.id) ?? null;
    const diskPct = diskMap.get(meta.id) ?? null;
    const uptimeSec = uptimeMap.get(meta.id) ?? null;

    if (cpuPct !== null) cpuSamples.push(cpuPct);
    if (ramPct !== null) ramSamples.push(ramPct);

    const containers = containersMap.get(meta.id) || [];
    totalContainers += containers.length;

    return {
      id: meta.id,
      name: meta.name,
      role: meta.role,
      egress: meta.egress,
      egressLabel: meta.egressLabel,
      isolated: Boolean(meta.isolated),
      status,
      metrics: {
        cpuPct,
        ramPct,
        diskPct,
        uptimeSec,
      },
      series: {
        cpu: cpuSeriesMap.get(meta.id) || [],
        ram: ramSeriesMap.get(meta.id) || [],
      },
      containers,
      services: meta.services.map((service) => (
        service.url ? { name: service.name, url: service.url } : { name: service.name }
      )),
    };
  });

  const source = hasAnyResponse && (upMap.size > 0 || cpuMap.size > 0 || ramMap.size > 0 || totalContainers > 0)
    ? 'prometheus'
    : 'fallback';

  return {
    source,
    updatedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
    minutes: normalizedMinutes,
    summary: {
      total: contours.length,
      up: upCount,
      down: downCount,
      unknown: unknownCount,
      avgCpuPct: avg(cpuSamples),
      avgRamPct: avg(ramSamples),
      totalContainers,
    },
    contours,
    edges: GRAPH_EDGES.map((edge) => ({ from: edge.from, to: edge.to, kind: edge.kind })),
  };
}

export async function queryPrometheusInstant(baseUrl, query, fetchImpl = fetch) {
  if (!baseUrl) return null;
  const cleanBase = String(baseUrl).replace(/\/$/, '');
  const url = `${cleanBase}/api/v1/query?query=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.status === 'success' ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function queryPrometheusRange(baseUrl, query, minutes = 60, fetchImpl = fetch, nowMs = Date.now()) {
  if (!baseUrl) return null;
  const cleanBase = String(baseUrl).replace(/\/$/, '');
  const normalizedMinutes = clampMinutes(minutes);
  const endSec = Math.floor(nowMs / 1000);
  const startSec = endSec - normalizedMinutes * 60;
  const step = Math.max(60, Math.round((normalizedMinutes * 60) / 48));
  const params = new URLSearchParams({
    query,
    start: String(startSec),
    end: String(endSec),
    step: String(step),
  });
  const url = `${cleanBase}/api/v1/query_range?${params.toString()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.status === 'success' ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function collectContours({
  prometheusUrl = process.env.PROMETHEUS_URL || 'http://prometheus:9090',
  minutes = 60,
  fetchImpl = fetch,
  targetMap = getTargetMap(),
  cadvisorTargetMap = getCadvisorTargetMap(),
  now = new Date(),
} = {}) {
  const normalizedMinutes = clampMinutes(minutes);
  const nowMs = now instanceof Date ? now.getTime() : Date.now();

  try {
    const [up, cpu, ram, disk, uptime, containerCpu, containerRam, cpuRange, ramRange] = await Promise.all([
      queryPrometheusInstant(prometheusUrl, PROMQL.up, fetchImpl),
      queryPrometheusInstant(prometheusUrl, PROMQL.cpu, fetchImpl),
      queryPrometheusInstant(prometheusUrl, PROMQL.ram, fetchImpl),
      queryPrometheusInstant(prometheusUrl, PROMQL.disk, fetchImpl),
      queryPrometheusInstant(prometheusUrl, PROMQL.uptime, fetchImpl),
      queryPrometheusInstant(prometheusUrl, PROMQL.containerCpu, fetchImpl),
      queryPrometheusInstant(prometheusUrl, PROMQL.containerRam, fetchImpl),
      queryPrometheusRange(prometheusUrl, PROMQL.cpu, normalizedMinutes, fetchImpl, nowMs),
      queryPrometheusRange(prometheusUrl, PROMQL.ram, normalizedMinutes, fetchImpl, nowMs),
    ]);

    return assembleContoursPayload({
      instant: { up, cpu, ram, disk, uptime, containerCpu, containerRam },
      ranges: { cpu: cpuRange, ram: ramRange },
      minutes: normalizedMinutes,
      targetMap,
      cadvisorTargetMap,
      now,
    });
  } catch {
    return assembleContoursPayload({
      instant: {},
      ranges: {},
      minutes: normalizedMinutes,
      targetMap,
      cadvisorTargetMap,
      now,
    });
  }
}
