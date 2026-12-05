'use strict';
const express = require('express');
const { loadGraph, graphVersion, listPaths } = require('../services/graphService');
const { currentRole, requireRole } = require('../middleware/auth');
const { handle, AppError } = require('../middleware/errors');

const router = express.Router();
const isPrivileged = (role) => role === 'staff' || role === 'admin';

/**
 * GET /api/graph
 * Visitors only receive public locations/edges. Staff and admin receive everything,
 * including closed paths (drawn as closed on the map, never used for routing).
 */
router.get('/', handle((req, res) => {
  const role = currentRole(req);
  const g = loadGraph();
  const privileged = isPrivileged(role);
  const pathIds = new Map(listPaths().map((p) => [[p.source, p.destination].sort().join('|'), p.pathId]));
  const vertices = g.getVertices().filter((v) => privileged || v.accessLevel === 'public');
  const ids = new Set(vertices.map((v) => v.id));
  const edges = g.getEdges()
    .filter((e) => ids.has(e.source) && ids.has(e.destination) && (privileged || e.accessLevel === 'public'))
    .map((e) => ({ ...e, pathId: pathIds.get([e.source, e.destination].sort().join('|')) }));
  res.json({ success: true, data: { role, version: graphVersion(), vertices, edges } });
}));

// GET /api/graph/version  - tiny response, polled while a character is walking
router.get('/version', (req, res) => res.json({ success: true, data: { version: graphVersion() } }));

// GET /api/graph/shortest-path?from=A&to=H  (role comes from the SESSION, not the URL)
router.get('/shortest-path', handle((req, res) => {
  const role = currentRole(req);
  const g = loadGraph();
  const from = String(req.query.from), to = String(req.query.to);
  if (!g.hasVertex(from) || !g.hasVertex(to)) throw new AppError(404, 'Unknown location.');
  const r = g.dijkstra(from, to, { role });
  res.json({ success: true, data: { role, found: r.found, reason: r.reason, path: r.path, distance: r.distance } });
}));

// GET /api/graph/distances?from=A  - distance from one place to every reachable place (attraction cards)
router.get('/distances', handle((req, res) => {
  const role = currentRole(req);
  const g = loadGraph();
  const from = String(req.query.from);
  if (!g.hasVertex(from)) throw new AppError(404, 'Unknown location.');
  // Running Dijkstra to an unreachable sentinel is avoided: we run it once per target via the same algorithm.
  const out = {};
  for (const v of g.getVertices()) {
    if (!g.canUseVertex(v.id, { role })) continue;
    const r = g.dijkstra(from, v.id, { role });
    out[v.id] = r.found ? r.distance : null;
  }
  res.json({ success: true, data: out });
}));

// ───────────── Graph Algorithm Laboratory (admin) ─────────────

// GET /api/graph/adjacency  - the adjacency list exactly as the Graph class stores it
router.get('/adjacency', requireRole('staff', 'admin'), handle((req, res) => {
  const g = loadGraph();
  res.json({ success: true, data: { text: g.displayAdjacencyList(), list: g.toAdjacencyObject(),
    summary: g.displayGraph(), connectivity: g.checkConnectivity({ role: 'admin' }), validation: g.validateGraph() } });
}));

/**
 * GET /api/graph/lab?algo=bfs|dfs|dijkstra&start=A&end=H&as=staff|visitor
 * Runs the REAL algorithm and returns every recorded step, so the Lab animation is generated
 * from actual execution, never hardcoded. `as` lets the admin view the graph as a visitor would.
 */
router.get('/lab', requireRole('admin'), handle((req, res) => {
  const g = loadGraph();
  const algo = String(req.query.algo || 'bfs');
  const start = String(req.query.start || '');
  const asRole = req.query.as === 'visitor' ? 'visitor' : 'admin';
  if (!g.hasVertex(start)) throw new AppError(400, 'Choose a valid start vertex.');
  let result;
  const t0 = process.hrtime.bigint();
  if (algo === 'bfs') result = g.bfs(start, { role: asRole });
  else if (algo === 'dfs') result = g.dfs(start, { role: asRole });
  else if (algo === 'dijkstra') {
    const end = String(req.query.end || '');
    if (!g.hasVertex(end)) throw new AppError(400, 'Choose a valid destination vertex.');
    result = g.dijkstra(start, end, { role: asRole });
  } else throw new AppError(400, 'Unknown algorithm.');
  const micros = Number(process.hrtime.bigint() - t0) / 1000;
  res.json({ success: true, data: { algo, start, end: req.query.end || null, as: asRole, micros, ...result } });
}));

module.exports = router;
