import { readFileSync } from 'fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');

test('server wires Prometheus contours route', () => {
  assert.match(server, /collectContours/);
  assert.match(server, /\/api\/infra\/contours/);
});

test('server wires sport state routes', () => {
  assert.match(server, /loadSportState/);
  assert.match(server, /\/api\/sport/);
});

test('server removes obsolete routes and Docker polling', () => {
  for (const forbidden of [
    '/api/analyze',
    '/api/schedule',
    '/api/entry',
    '/api/infra/topology',
    '/api/metrics/server',
    'dockerode',
    'tailOpenclawLogs',
  ]) {
    assert.equal(server.includes(forbidden), false, `Expected server.js not to include ${forbidden}`);
  }
});
