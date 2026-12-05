'use strict';
// Unit tests for the character navigation logic (public/js/map/navigator.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { RouteWalker, buildRoute } = require('../public/js/map/navigator.js');

const V = [{ id: 'A', x: 0, y: 0 }, { id: 'B', x: 100, y: 0 }, { id: 'E', x: 100, y: 100 }, { id: 'H', x: 200, y: 100 }];
const E = [{ source: 'A', destination: 'B', weight: 20 }, { source: 'B', destination: 'E', weight: 25 },
  { source: 'E', destination: 'H', weight: 25 }];

test('N1 buildRoute converts the Dijkstra path A-B-E-H into points and edge weights', () => {
  const r = buildRoute(['A', 'B', 'E', 'H'], V, E);
  assert.deepEqual(r.metres, [20, 25, 25]);
  assert.deepEqual(r.points.map((p) => p.id), ['A', 'B', 'E', 'H']);
  assert.throws(() => buildRoute(['A', 'E'], V, E), /No edge/);
});

test('N2 the walker follows every edge in order and reports each arrival', () => {
  const { points, metres } = buildRoute(['A', 'B', 'E', 'H'], V, E);
  const w = new RouteWalker(points, metres, { speed: 10 });
  assert.equal(w.totalMetres(), 70);
  let ev = w.update(1); // 10 m: halfway along A-B (20 m)
  assert.deepEqual(ev, []); assert.deepEqual(w.position(), { x: 50, y: 0 }); assert.equal(w.direction(), 'right');
  ev = w.update(1);     // reaches B
  assert.deepEqual(ev.map((e) => e.id), ['B']); assert.equal(w.lastVertex(), 'B'); assert.equal(w.direction(), 'down');
  ev = w.update(10);    // the rest in one big step: E then H, never skipping a vertex
  assert.deepEqual(ev.map((e) => `${e.type}:${e.id}`), ['arrive:E', 'arrive:H', 'done:H']);
  assert.equal(w.done, true); assert.equal(w.remainingMetres(), 0); assert.equal(w.progress(), 1);
});

test('N3 pause stops movement, resume continues, speed changes apply', () => {
  const { points, metres } = buildRoute(['A', 'B'], V, E);
  const w = new RouteWalker(points, metres, { speed: 5 });
  w.pause(); w.update(3); assert.equal(w.walked, 0);
  w.resume(); w.setSpeed(10); w.update(1); assert.equal(w.walked, 10);
});

test('N4 skip jumps to the destination but still reports every vertex', () => {
  const { points, metres } = buildRoute(['A', 'B', 'E', 'H'], V, E);
  const w = new RouteWalker(points, metres);
  const ev = w.skip();
  assert.deepEqual(ev.filter((e) => e.type === 'arrive').map((e) => e.id), ['B', 'E', 'H']);
  assert.deepEqual(w.position(), { x: 200, y: 100 });
});

test('N5 start equals destination: the walker is immediately done', () => {
  const w = new RouteWalker([{ id: 'A', x: 0, y: 0 }], []);
  assert.equal(w.done, true); assert.deepEqual(w.update(1), []);
});

test('N6 a path ahead closes: finish the current edge, then follow the new route (no teleport)', () => {
  const { points, metres } = buildRoute(['A', 'B', 'E', 'H'], V, E);
  const w = new RouteWalker(points, metres, { speed: 10 });
  w.update(1); // halfway A-B
  const before = w.position();
  w.rerouteFromNext([{ id: 'B', x: 100, y: 0 }, { id: 'H', x: 200, y: 100 }], [40]);
  assert.deepEqual(w.position(), before, 'position unchanged by re-routing');
  const ev = w.update(10);
  assert.deepEqual(ev.map((e) => e.id), ['B', 'H', 'H']);
});

test('N7 the edge being walked closes: turn back to the previous vertex, then re-route', () => {
  const { points, metres } = buildRoute(['A', 'B', 'E', 'H'], V, E);
  const w = new RouteWalker(points, metres, { speed: 10 });
  w.update(2.5); // 25 m: 5 m into B-E (y = 20)
  assert.deepEqual(w.currentEdge(), ['B', 'E']);
  const here = w.position();
  w.turnBack([{ id: 'B', x: 100, y: 0 }, { id: 'A', x: 0, y: 0 }], [20]);
  assert.deepEqual(w.position(), here, 'turning back starts from where the character stands');
  assert.equal(w.direction(), 'up');
  const ev = w.update(0.5); // 5 m back to B
  assert.deepEqual(ev.map((e) => e.id), ['B']);
  assert.equal(w.lastVertex(), 'B');
});

test('N8 invalid routes are rejected', () => {
  assert.throws(() => new RouteWalker([], []));
  assert.throws(() => new RouteWalker([{ id: 'A', x: 0, y: 0 }, { id: 'B', x: 1, y: 0 }], [0]));
});
