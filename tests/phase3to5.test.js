'use strict';
// Phase 3-5 integration tests: graph management (map builder), route recalculation, Graph Lab, settings, pages.
// Starts the real server on a spare port with a temporary database copy.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const ROOT = path.resolve(__dirname, '..');
const PORT = 3998;
const BASE = `http://localhost:${PORT}`;
const TMP_DB = path.join(os.tmpdir(), `funfair-p345-${Date.now()}.db`);
const env = { ...process.env, PORT: String(PORT), DB_PATH: TMP_DB, SESSION_SECRET: 'test' };
let server, admin;

async function call(url, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(BASE + url, { method, redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, text, cookie: setCookie ? setCookie.split(';')[0] : cookie, headers: res.headers };
}
const login = async (u, p) => (await call('/api/auth/login', { method: 'POST', body: { username: u, password: p } })).cookie;

test.before(async () => {
  execFileSync('node', ['database/init-db.js'], { cwd: ROOT, env, stdio: 'ignore' });
  server = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await fetch(BASE + '/api/health'); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  admin = await login('admin', 'Admin@123');
});
test.after(() => { server && server.kill(); for (const s of ['', '-wal', '-shm']) fs.rmSync(TMP_DB + s, { force: true }); });

// ───── Graph management (Map Builder) ─────
test('P01 only admin can add vertices (visitor gets 401)', async () => {
  const body = { id: 'Z', name: 'Nope', category: 'Attraction', x: 10, y: 10 };
  assert.equal((await call('/api/locations', { method: 'POST', body })).status, 401);
});

// ───── Graph Lab ─────
test('P02 Lab returns real BFS/DFS/Dijkstra steps (admin only)', async () => {
  assert.equal((await call('/api/graph/lab?algo=bfs&start=A')).status, 401);
  const bfs = (await call('/api/graph/lab?algo=bfs&start=A', { cookie: admin })).json.data;
  assert.deepEqual(bfs.order, ['A', 'B', 'D', 'C', 'E', 'G', 'F', 'H', 'I', 'J']);
  assert.ok(bfs.steps.length > 10 && bfs.steps[0].queue);
  const dfs = (await call('/api/graph/lab?algo=dfs&start=A', { cookie: admin })).json.data;
  assert.equal(dfs.order[0], 'A'); assert.equal(dfs.order.length, 10);
  assert.ok(dfs.steps.some((s) => s.type === 'backtrack'));
  const dj = (await call('/api/graph/lab?algo=dijkstra&start=A&end=H', { cookie: admin })).json.data;
  assert.deepEqual(dj.path, ['A', 'B', 'E', 'H']); assert.ok(dj.steps.some((s) => s.type === 'relax'));
  const vis = (await call('/api/graph/lab?algo=bfs&start=A&as=visitor', { cookie: admin })).json.data;
  assert.ok(!vis.order.includes('H'), 'visitor view excludes the staff-only warehouse');
  const adj = (await call('/api/graph/adjacency', { cookie: admin })).json.data;
  assert.match(adj.text, /^A -> B\(20\), D\(35\)/m); assert.equal(adj.validation.valid, true);
});

// ───── Graph management (continued) ─────
test('P03 admin adds Haunted House K and edge J–K 20 m; it is routable at once', async () => {
  const v = await call('/api/locations', { method: 'POST', cookie: admin,
    body: { id: 'K', name: 'Haunted House', category: 'Attraction', description: 'Spooky!', x: 1450, y: 650 } });
  assert.equal(v.status, 201);
  const e = await call('/api/paths', { method: 'POST', cookie: admin, body: { source: 'J', destination: 'K', distance: 20 } });
  assert.equal(e.status, 201);
  const g = await call('/api/graph');
  assert.ok(g.json.data.vertices.some((x) => x.id === 'K'));
  assert.ok(g.json.data.edges.some((x) => x.source === 'J' && x.destination === 'K' && x.weight === 20 && x.pathId));
  const r = await call('/api/graph/shortest-path?from=A&to=K'); // visitor: A B E F I J K
  assert.deepEqual(r.json.data.path, ['A', 'B', 'E', 'F', 'I', 'J', 'K']);
  assert.equal(r.json.data.distance, 125);
});

test('P04 invalid edges are rejected: duplicate (either direction), self-loop, negative, unknown vertex', async () => {
  const post = (body) => call('/api/paths', { method: 'POST', cookie: admin, body });
  assert.equal((await post({ source: 'K', destination: 'J', distance: 5 })).status, 409);
  assert.equal((await post({ source: 'A', destination: 'A', distance: 5 })).status, 400);
  assert.equal((await post({ source: 'A', destination: 'C', distance: -3 })).status, 400);
  assert.equal((await post({ source: 'A', destination: 'QQ', distance: 3 })).status, 404);
  assert.equal((await call('/api/locations', { method: 'POST', cookie: admin, body: { id: 'K', name: 'Dup', category: 'Shop' } })).status, 409);
});

test('P05 closing B–E re-routes A→H from A-B-E-H (70) to A-D-E-H (80); reopening restores it', async () => {
  const paths = (await call('/api/paths', { cookie: admin })).json.data;
  const be = paths.find((p) => [p.source, p.destination].sort().join('') === 'BE');
  let r = await call('/api/graph/shortest-path?from=A&to=H', { cookie: admin });
  assert.deepEqual(r.json.data.path, ['A', 'B', 'E', 'H']); assert.equal(r.json.data.distance, 70);
  const before = (await call('/api/graph/version')).json.data.version;
  assert.equal((await call(`/api/paths/${be.pathId}`, { method: 'PATCH', cookie: admin, body: { status: 'closed' } })).status, 200);
  assert.notEqual((await call('/api/graph/version')).json.data.version, before, 'version changes so walkers notice');
  r = await call('/api/graph/shortest-path?from=A&to=H', { cookie: admin });
  assert.deepEqual(r.json.data.path, ['A', 'D', 'E', 'H']); assert.equal(r.json.data.distance, 80);
  await call(`/api/paths/${be.pathId}`, { method: 'PATCH', cookie: admin, body: { status: 'open' } });
  r = await call('/api/graph/shortest-path?from=A&to=H', { cookie: admin });
  assert.equal(r.json.data.distance, 70);
});

test('P06 updating an edge weight changes the shortest path; bad weight rejected', async () => {
  const paths = (await call('/api/paths', { cookie: admin })).json.data;
  const ab = paths.find((p) => p.source === 'A' && p.destination === 'B');
  assert.equal((await call(`/api/paths/${ab.pathId}`, { method: 'PATCH', cookie: admin, body: { distance: 0 } })).status, 400);
  await call(`/api/paths/${ab.pathId}`, { method: 'PATCH', cookie: admin, body: { distance: 60 } });
  const r = await call('/api/graph/shortest-path?from=A&to=E');
  assert.deepEqual(r.json.data.path, ['A', 'D', 'E']); assert.equal(r.json.data.distance, 55);
  await call(`/api/paths/${ab.pathId}`, { method: 'PATCH', cookie: admin, body: { distance: 20 } });
});

test('P07 unreachable destination: removing J–K makes K unreachable', async () => {
  const paths = (await call('/api/paths', { cookie: admin })).json.data;
  const jk = paths.find((p) => p.source === 'J' && p.destination === 'K');
  assert.equal((await call(`/api/paths/${jk.pathId}`, { method: 'DELETE', cookie: admin })).status, 200);
  const r = await call('/api/graph/shortest-path?from=A&to=K');
  assert.equal(r.json.data.found, false); assert.equal(r.json.data.reason, 'UNREACHABLE');
});

test('P08 removeVertex: a newly added location with a path is deleted together with its edges', async () => {
  await call('/api/paths', { method: 'POST', cookie: admin, body: { source: 'J', destination: 'K', distance: 20 } });
  const k = await call('/api/locations/K', { method: 'DELETE', cookie: admin });
  assert.equal(k.status, 200); assert.equal(k.json.data.removedEdges.length, 1);
  const g = await call('/api/graph', { cookie: admin });
  assert.ok(!g.json.data.vertices.some((v) => v.id === 'K'));
  assert.ok(!g.json.data.edges.some((e) => e.destination === 'K' || e.source === 'K'));
});

test('P09 removeVertex also works for a seeded location (G) and removes its 2 edges', async () => {
  const r = await call('/api/locations/G', { method: 'DELETE', cookie: admin });
  assert.equal(r.status, 200); assert.equal(r.json.data.removedEdges.length, 2);
  const g = await call('/api/graph', { cookie: admin });
  assert.equal(g.json.data.vertices.length, 9); assert.equal(g.json.data.edges.length, 12);
  assert.equal((await call('/api/locations/G', { method: 'DELETE', cookie: admin })).status, 404);
});

test('P10 moving a building updates its coordinates in the database', async () => {
  const r = await call('/api/locations/C', { method: 'PATCH', cookie: admin, body: { x: 720, y: 240 } });
  assert.equal(r.status, 200);
  const all = (await call('/api/locations')).json.data;
  const c = all.find((l) => l.id === 'C'); assert.equal(c.x, 720); assert.equal(c.y, 240);
});

// ───── Settings and pages ─────
test('P11 settings: avatar preference is saved in the database for the admin', async () => {
  assert.equal((await call('/api/settings')).status, 401);
  const r = await call('/api/settings', { method: 'PUT', cookie: admin, body: { selected_avatar: 'avatar_4', theme: 'night' } });
  assert.equal(r.status, 200); assert.equal(r.json.data.selected_avatar, 'avatar_4'); assert.equal(r.json.data.theme, 'night');
  assert.equal((await call('/api/settings', { method: 'PUT', cookie: admin, body: { selected_avatar: 'hacker' } })).status, 400);
});

test('P12 pages: dashboard, map builder and graph lab need an admin; removed pages are gone', async () => {
  assert.equal((await call('/map-builder.html')).status, 302);
  assert.equal((await call('/graph-lab.html', { cookie: admin })).status, 200);
  assert.equal((await call('/dashboard.html', { cookie: admin })).status, 200);
  for (const p of ['/inventory.html', '/warehouse.html', '/restock.html', '/transactions.html']) assert.equal((await call(p)).status, 404, p);
  assert.equal((await call('/api/inventory/items', { cookie: admin })).status, 404);
});
