import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.js';
import { openDb } from '../db.js';
import { computeStats } from '../stats.js';

test('computeStats counts switches away from deep work', () => {
  const s = computeStats([
    { kind: 'deep', minutes: 30 }, { kind: 'ping', minutes: 5 },
    { kind: 'deep', minutes: 30 }, { kind: 'scroll', minutes: 10 },
  ]);
  assert.equal(s.switches, 2);
  assert.equal(s.totalMinutes, 75);
  assert.equal(s.deepMinutes, 60);
  assert.ok(Math.abs(s.packetLoss - 10 / 75) < 1e-9);
});

test('full API flow: register, log, stats, isolation, delete', async (t) => {
  const server = createApp(openDb(':memory:')).listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}/api`;
  const call = (path, method = 'GET', body, token) => fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });

  assert.equal((await call('/logs')).status, 401);
  assert.equal((await call('/register', 'POST', { username: 'a', password: 'x' })).status, 400);

  const { token } = await (await call('/register', 'POST', { username: 'lamia', password: 'correct-horse' })).json();
  assert.equal((await call('/register', 'POST', { username: 'lamia', password: 'correct-horse' })).status, 409);
  assert.equal((await call('/login', 'POST', { username: 'lamia', password: 'wrong-password' })).status, 401);

  assert.equal((await call('/logs', 'POST', { kind: 'bogus', minutes: 5 }, token)).status, 400);
  assert.equal((await call('/logs', 'POST', { kind: 'deep', minutes: 0 }, token)).status, 400);
  const { id } = await (await call('/logs', 'POST', { kind: 'deep', minutes: 45 }, token)).json();
  await call('/logs', 'POST', { kind: 'ping', minutes: 5 }, token);

  const data = await (await call('/logs', 'GET', null, token)).json();
  assert.equal(data.logs.length, 2);
  assert.equal(data.stats.switches, 1);

  const other = (await (await call('/register', 'POST', { username: 'other', password: 'another-pass1' })).json()).token;
  assert.equal((await call(`/logs/${id}`, 'DELETE', null, other)).status, 404);
  assert.equal((await call(`/logs/${id}`, 'DELETE', null, token)).status, 204);

  assert.equal((await call('/logout', 'POST', null, token)).status, 204);
  assert.equal((await call('/logs', 'GET', null, token)).status, 401);
});
