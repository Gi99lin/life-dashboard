import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleContoursPayload,
  clampMinutes,
  collectContours,
  normalizeContainerName,
} from '../prometheusContours.js';

const ALL_TARGETS = [
  ['10.10.10.10:9100', 1, 14.2, 41.5, 28.0, 86400],
  ['node-exporter:9100', 1, 22.8, 62.1, 45.2, 172800],
  ['10.10.30.10:9100', 1, 35.6, 58.4, 52.0, 259200],
  ['10.10.40.10:9100', 0, 0.0, 0.0, 31.0, 0],
  ['10.10.50.10:9100', 1, 18.4, 49.0, 39.5, 120000],
  ['10.10.60.10:9100', 1, 9.7, 33.2, 22.0, 300000],
  ['10.10.70.10:9100', 1, 11.3, 44.8, 35.6, 400000],
];

function makeVector(index) {
  return {
    status: 'success',
    data: {
      result: ALL_TARGETS.map((row) => ({
        metric: { instance: row[0], job: 'node-exporter' },
        value: [1700000000, String(row[index])],
      })),
    },
  };
}

function makeRange(index) {
  return {
    status: 'success',
    data: {
      result: ALL_TARGETS.map((row) => ({
        metric: { instance: row[0], job: 'node-exporter' },
        values: [
          [1700000000, String(Math.max(0, row[index] - 2))],
          [1700000300, String(row[index])],
        ],
      })),
    },
  };
}

const SAMPLE_CONTAINER_CPU = {
  status: 'success',
  data: {
    result: [
      { metric: { instance: 'cadvisor:8080', name: 'nextcloud' }, value: [1700000000, '3.42'] },
      { metric: { instance: 'cadvisor:8080', name: 'life-dashboard-api' }, value: [1700000000, '1.18'] },
      { metric: { instance: '10.10.70.10:9101', name: 'guacamole' }, value: [1700000000, '2.05'] },
    ],
  },
};

const SAMPLE_CONTAINER_RAM = {
  status: 'success',
  data: {
    result: [
      { metric: { instance: 'cadvisor:8080', name: 'nextcloud' }, value: [1700000000, '420.6'] },
      { metric: { instance: 'cadvisor:8080', name: 'life-dashboard-api' }, value: [1700000000, '118.4'] },
      { metric: { instance: '10.10.70.10:9101', name: 'guacamole' }, value: [1700000000, '512.2'] },
      { metric: { instance: 'cadvisor:8080', name: 'abcdef0123456789abcdef0123456789' }, value: [1700000000, '10'] },
    ],
  },
};

test('clampMinutes normalizes to supported windows', () => {
  assert.equal(clampMinutes(undefined), 60);
  assert.equal(clampMinutes(60), 60);
  assert.equal(clampMinutes(360), 360);
  assert.equal(clampMinutes(1440), 1440);
  assert.equal(clampMinutes(90), 60);
  assert.equal(clampMinutes(500), 360);
  assert.equal(clampMinutes(9999), 1440);
});

test('normalizeContainerName strips slashes, falls back to image basename, and drops IDs/IPs', () => {
  assert.equal(normalizeContainerName({ name: '/life-dashboard-api' }), 'life-dashboard-api');
  assert.equal(normalizeContainerName({ image: 'ghcr.io/gi99lin/life-dashboard-api:latest' }), 'life-dashboard-api');
  assert.equal(
    normalizeContainerName({
      name: 'e6fedbec9569714e6ef617e47c6be8e7819d7f24400760d1e518f7ac79bbf23e',
      image: 'docker.io/diegosouzapw/omniroute:3.8.54',
    }),
    'omniroute',
  );
  assert.equal(normalizeContainerName({ name: 'abcdef0123456789abcdef0123456789' }), null);
  assert.equal(normalizeContainerName({ name: 'POD' }), null);
  assert.equal(normalizeContainerName({ name: 'svc-10.10.20.10' }), null);
  assert.equal(normalizeContainerName({ name: 'svc:9101' }), null);
});

test('assembleContoursPayload builds metrics, series, and sorted containers for all 7 contours', () => {
  const payload = assembleContoursPayload({
    instant: {
      up: makeVector(1),
      cpu: makeVector(2),
      ram: makeVector(3),
      disk: makeVector(4),
      uptime: makeVector(5),
      containerCpu: SAMPLE_CONTAINER_CPU,
      containerRam: SAMPLE_CONTAINER_RAM,
    },
    ranges: {
      cpu: makeRange(2),
      ram: makeRange(3),
    },
    minutes: 360,
    now: new Date('2027-01-01T12:00:00Z'),
  });

  assert.equal(payload.source, 'prometheus');
  assert.equal(payload.minutes, 360);
  assert.equal(payload.summary.total, 7);
  assert.equal(payload.summary.up, 6);
  assert.equal(payload.summary.down, 1);
  assert.equal(payload.summary.unknown, 0);
  assert.equal(payload.summary.totalContainers, 3);

  const personal = payload.contours.find((c) => c.id === 'personal');
  assert.equal(personal.status, 'up');
  assert.equal(personal.metrics.cpuPct, 22.8);
  assert.equal(personal.metrics.ramPct, 62.1);
  assert.equal(personal.metrics.diskPct, 45.2);
  assert.equal(personal.metrics.uptimeSec, 172800);
  assert.equal(personal.series.cpu.length, 2);
  assert.equal(personal.series.ram.length, 2);
  assert.deepEqual(personal.containers, [
    { name: 'nextcloud', cpuPct: 3.4, ramMb: 420.6 },
    { name: 'life-dashboard-api', cpuPct: 1.2, ramMb: 118.4 },
  ]);

  const corp = payload.contours.find((c) => c.id === 'corp');
  assert.equal(corp.isolated, true);
  assert.deepEqual(corp.containers, [
    { name: 'guacamole', cpuPct: 2.1, ramMb: 512.2 },
  ]);
  assert.ok(payload.edges.length > 0);
});

test('collectContours falls back gracefully when Prometheus is unreachable', async () => {
  const failingFetch = async () => {
    throw new Error('ECONNREFUSED');
  };
  const payload = await collectContours({
    prometheusUrl: 'http://prometheus:9090',
    minutes: 60,
    fetchImpl: failingFetch,
    now: new Date('2027-01-01T12:00:00Z'),
  });

  assert.equal(payload.source, 'fallback');
  assert.equal(payload.summary.total, 7);
  assert.equal(payload.summary.unknown, 7);
  assert.equal(payload.summary.totalContainers, 0);
  assert.equal(payload.contours.every((c) => c.status === 'unknown' && c.containers.length === 0), true);
});

test('contours payload strictly redacts internal IPs, ports, VLANs, VMIDs, registry URLs, and internal hostnames', () => {
  const payload = assembleContoursPayload({
    instant: {
      up: makeVector(1),
      cpu: makeVector(2),
      ram: makeVector(3),
      disk: makeVector(4),
      uptime: makeVector(5),
      containerCpu: SAMPLE_CONTAINER_CPU,
      containerRam: SAMPLE_CONTAINER_RAM,
    },
    ranges: {
      cpu: makeRange(2),
      ram: makeRange(3),
    },
    minutes: 60,
  });

  const serialized = JSON.stringify(payload);
  const withoutNumericTelemetry = JSON.stringify({
    ...payload,
    contours: payload.contours.map((c) => ({
      ...c,
      metrics: { cpuPct: null, ramPct: null, diskPct: null, uptimeSec: null },
      series: { cpu: [], ram: [] },
    })),
  });

  for (const pattern of [
    /\b(?:10|172|192)\.\d+\.\d+\.\d+\b/,
    /\b212\.116\./,
    /\b194\./,
    /\.home\.arpa/i,
    /:9100\b/,
    /:9101\b/,
    /:8080\b/,
    /:20131\b/,
    /:20130\b/,
    /:18080\b/,
    /\bvlan\b/i,
    /\bvmid\b/i,
    /\bnode-exporter\b/i,
    /cadvisor:8080/i,
    /ghcr\.io/i,
    /\bgigglin-(?:pve|router|edge|personal|apps|dev|agents|llm|corp-gw)\b/i,
    /\b(?:110|111|120|130|140|150|160|170|171|172)\b/,
  ]) {
    assert.equal(
      pattern.test(withoutNumericTelemetry),
      false,
      `Forbidden sensitive pattern ${pattern} leaked in contours payload`,
    );
  }

  for (const pattern of [
    /\b(?:10|172|192)\.\d+\.\d+\.\d+\b/,
    /\b212\.116\./,
    /\b194\./,
    /\.home\.arpa/i,
    /:9100\b/,
    /:9101\b/,
    /:8080\b/,
    /:20131\b/,
    /:20130\b/,
    /:18080\b/,
    /\bnode-exporter\b/i,
    /cadvisor:8080/i,
    /ghcr\.io/i,
    /\bvlan\b/i,
    /\bvmid\b/i,
  ]) {
    assert.equal(
      pattern.test(serialized),
      false,
      `Forbidden sensitive pattern ${pattern} leaked in full contours payload`,
    );
  }
});
