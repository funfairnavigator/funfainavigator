'use strict';
// Integration tests: start the real server on a spare port with a temporary database copy.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const ROOT = path.resolve(__dirname, '..');
const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const TMP_DB = path.join(os.tmpdir(), `funfair-test-${Date.now()}.db`);
const env = { ...process.env, PORT: String(PORT), DB_PATH: TMP_DB, SESSION_SECRET: 'test' };
let server;

async function call(url, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(BASE + url, { method, redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const setCookie = res.headers.get('set-cookie');
  let json = null; try { json = await res.json(); } catch { /* not json */ }
  return { status: res.status, json, cookie: setCookie ? setCookie.split(';')[0] : cookie, location: res.headers.get('location') };
}
async function login(username, password) {
  const r = await call('/api/auth/login', { method: 'POST', body: { username, password } });
  return r;
}

test.before(async () => {
  execFileSync('node', ['database/init-db.js'], { cwd: ROOT, env, stdio: 'ignore' });
  server = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/api/health'); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error('Server did not start');
});
test.after(() => { server && server.kill(); for (const s of ['', '-wal', '-shm']) fs.rmSync(TMP_DB + s, { force: true }); });

test('T20 correct admin login succeeds', async () => {
  const r = await login('admin', 'Admin@123');
  assert.equal(r.status, 200); assert.equal(r.json.data.role, 'admin');
});
test('T21 wrong password is rejected with 401', async () => {
  assert.equal((await login('admin', 'nope')).status, 401);
});
test('T22 staff accounts can no longer log in (403)', async () => {
  const r = await login('staff1', 'Staff@123');
  assert.equal(r.status, 403); assert.match(r.json.message, /administrator/i);
});
test('T23 dashboard stats need a login (401 for visitors)', async () => {
  assert.equal((await call('/api/dashboard/stats')).status, 401);
});
test('T24 admin reads dashboard stats with correct graph numbers', async () => {
  const { cookie } = await login('admin', 'Admin@123');
  const r = await call('/api/dashboard/stats', { cookie });
  assert.equal(r.status, 200);
  const s = r.json.data.stats;
  assert.equal(s.locations, 10); assert.equal(s.paths, 14); assert.equal(s.closedPaths, 0);
  assert.equal(s.totalMetres, 365); assert.equal(s.components, 1); assert.equal(r.json.data.connected, true);
});
test('T25 user management: admin only, never returns password hashes', async () => {
  assert.equal((await call('/api/users')).status, 401);
  const a = await login('admin', 'Admin@123');
  const r = await call('/api/users', { cookie: a.cookie });
  assert.equal(r.status, 200);
  assert.ok(!JSON.stringify(r.json).includes('password'), 'password hashes must never be sent');
});
test('T26 visitor route to the warehouse is blocked, admin route is 70 m', async () => {
  const v = await call('/api/graph/shortest-path?from=A&to=H');
  assert.equal(v.json.data.found, false); assert.equal(v.json.data.reason, 'RESTRICTED');
  const { cookie } = await login('admin', 'Admin@123');
  const s = await call('/api/graph/shortest-path?from=A&to=H', { cookie });
  assert.deepEqual(s.json.data.path, ['A', 'B', 'E', 'H']); assert.equal(s.json.data.distance, 70);
});
test('T27 visitors never receive the staff-only warehouse in location data', async () => {
  const v = await call('/api/locations');
  assert.ok(!v.json.data.some((l) => l.id === 'H')); assert.equal(v.json.data.length, 9);
  const g = await call('/api/graph');
  assert.ok(!g.json.data.vertices.some((x) => x.id === 'H'));
  assert.ok(!g.json.data.edges.some((e) => e.source === 'H' || e.destination === 'H'));
});
test('T28 dashboard page redirects visitors to the login page', async () => {
  const r = await fetch(BASE + '/dashboard.html', { redirect: 'manual' });
  assert.equal(r.status, 302); assert.match(r.headers.get('location'), /login\.html/);
});
test('T29 logout ends the session', async () => {
  const { cookie } = await login('admin', 'Admin@123');
  await call('/api/auth/logout', { method: 'POST', cookie });
  assert.equal((await call('/api/dashboard/stats', { cookie })).status, 401);
});
test('T30 admin creates another admin account; duplicate username rejected; new account can log in', async () => {
  const a = await login('admin', 'Admin@123');
  const body = { fullName: 'Second Admin', username: 'admin2', password: 'Password1' };
  const c = await call('/api/users', { method: 'POST', body, cookie: a.cookie });
  assert.equal(c.status, 201);
  assert.equal((await call('/api/users', { method: 'POST', body, cookie: a.cookie })).status, 409);
  assert.equal((await login('admin2', 'Password1')).status, 200);
});
test('T31 disabled account cannot log in', async () => {
  const a = await login('admin', 'Admin@123');
  const users = (await call('/api/users', { cookie: a.cookie })).json.data;
  const second = users.find((u) => u.username === 'admin2');
  await call(`/api/users/${second.id}/status`, { method: 'PATCH', body: { status: 'disabled' }, cookie: a.cookie });
  assert.equal((await login('admin2', 'Password1')).status, 403);
});
