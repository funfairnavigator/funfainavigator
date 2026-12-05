'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSampleGraph } = require('./sampleGraph');

const staff = { role: 'staff' };
const visitor = { role: 'visitor' };

test('T01 initial graph has 10 vertices and 14 edges', () => {
  const g = buildSampleGraph();
  assert.equal(g.getVertices().length, 10);
  assert.equal(g.getEdges().length, 14);
});

test('T02 duplicate vertex is rejected', () => {
  const g = buildSampleGraph();
  assert.throws(() => g.addVertex('A', { name: 'Again' }), { code: 'DUPLICATE_VERTEX' });
});

test('T03 duplicate edge is rejected in both directions', () => {
  const g = buildSampleGraph();
  assert.throws(() => g.addEdge('A', 'B', 10), { code: 'DUPLICATE_EDGE' });
  assert.throws(() => g.addEdge('B', 'A', 10), { code: 'DUPLICATE_EDGE' });
});

test('T04 self-loop is rejected', () => {
  assert.throws(() => buildSampleGraph().addEdge('A', 'A', 5), { code: 'SELF_LOOP' });
});

test('T05 zero or negative weights are rejected', () => {
  const g = buildSampleGraph();
  assert.throws(() => g.addEdge('A', 'J', 0), { code: 'INVALID_WEIGHT' });
  assert.throws(() => g.addEdge('A', 'J', -5), { code: 'INVALID_WEIGHT' });
});

test('T06 edge to an unknown vertex is rejected', () => {
  assert.throws(() => buildSampleGraph().addEdge('A', 'Z', 5), { code: 'VERTEX_NOT_FOUND' });
});

test('T07 edges are bidirectional in the adjacency list', () => {
  const g = buildSampleGraph();
  assert.ok(g.getNeighbours('A').some((e) => e.to === 'B' && e.weight === 20));
  assert.ok(g.getNeighbours('B').some((e) => e.to === 'A' && e.weight === 20));
});

test('T08 removing a vertex removes its edges', () => {
  const g = buildSampleGraph();
  g.removeVertex('I'); // I had 3 edges: F-I, H-I, I-J
  assert.equal(g.getVertices().length, 9);
  assert.equal(g.getEdges().length, 11);
  for (const v of g.getVertices()) assert.ok(!g.getNeighbours(v.id).some((e) => e.to === 'I'));
  assert.ok(g.validateGraph().valid);
});

test('T09 BFS order from A', () => {
  assert.deepEqual(buildSampleGraph().bfs('A', staff).order, ['A', 'B', 'D', 'C', 'E', 'G', 'F', 'H', 'I', 'J']);
});

test('T10 DFS order from A', () => {
  assert.deepEqual(buildSampleGraph().dfs('A', staff).order, ['A', 'B', 'C', 'F', 'E', 'D', 'G', 'H', 'I', 'J']);
});

test('T11 Dijkstra A→H for staff is A→B→E→H = 70 m', () => {
  const r = buildSampleGraph().dijkstra('A', 'H', staff);
  assert.ok(r.found);
  assert.deepEqual(r.path, ['A', 'B', 'E', 'H']);
  assert.equal(r.distance, 70);
});

test('T12 closing B–E forces an alternative route of 80 m', () => {
  const g = buildSampleGraph();
  g.disableEdge('B', 'E');
  const r = g.dijkstra('A', 'H', staff);
  assert.ok(r.found);
  assert.equal(r.distance, 80); // A→D→E→H and A→D→G→H tie at 80
  assert.ok(!r.path.join('').includes('BE'));
});

test('T13 visitors cannot reach the staff-only warehouse', () => {
  const r = buildSampleGraph().dijkstra('A', 'H', visitor);
  assert.equal(r.found, false);
  assert.equal(r.reason, 'RESTRICTED');
});

test('T14 unreachable destination is reported, not crashed', () => {
  const g = buildSampleGraph();
  g.addVertex('K', { name: 'Haunted House', category: 'Attraction' });
  const r = g.dijkstra('A', 'K', staff);
  assert.equal(r.found, false);
  assert.equal(r.reason, 'UNREACHABLE');
});

test('T15 start equal to destination gives distance 0', () => {
  const r = buildSampleGraph().dijkstra('A', 'A', staff);
  assert.deepEqual(r.path, ['A']);
  assert.equal(r.distance, 0);
});

test('T16 staff and visitor routes to the exit differ', () => {
  const g = buildSampleGraph();
  const s = g.dijkstra('A', 'J', staff);
  const v = g.dijkstra('A', 'J', visitor);
  assert.equal(s.distance, 100); // A→B→E→H→J
  assert.equal(v.distance, 105); // A→B→E→F→I→J (never uses H)
  assert.ok(!v.path.includes('H'));
});

test('T17 connectivity detects a disconnected graph', () => {
  const g = buildSampleGraph();
  assert.equal(g.checkConnectivity(staff).connected, true);
  g.addVertex('K', { name: 'Haunted House' });
  const c = g.checkConnectivity(staff);
  assert.equal(c.connected, false);
  assert.equal(c.componentCount, 2);
});

test('T18 calculatePathDistance respects roles', () => {
  const g = buildSampleGraph();
  assert.equal(g.calculatePathDistance(['A', 'B', 'E', 'H'], staff), 70);
  assert.equal(g.calculatePathDistance(['A', 'B', 'E', 'H'], visitor), null);
});

test('T19 validateGraph passes on a healthy graph', () => {
  assert.deepEqual(buildSampleGraph().validateGraph(), { valid: true, errors: [] });
});
