'use strict';
const MinHeap = require('../graph/MinHeap');

/** Rebuild the path by following `prev` pointers from the destination back to the start. */
function reconstructPath(prev, startId, endId) {
  const get = (k) => (prev instanceof Map ? prev.get(k) : prev[k]);
  const path = [];
  const guard = new Set();
  let current = endId;
  while (current !== undefined && current !== null) {
    if (guard.has(current)) return [];
    guard.add(current);
    path.push(current);
    if (current === startId) return path.reverse();
    current = get(current);
  }
  return []; // destination was never reached
}

/**
 * Dijkstra's shortest path using a Min Heap with "lazy deletion".
 * Works because all weights are positive.
 * Time O((V + E) log V), Space O(V).
 * Returns { found, reason, path, distance, steps, dist, prev }.
 * (Infinity becomes null when sent as JSON; the Lab will display ∞.)
 */
function dijkstra(graph, startId, endId, opts = {}) {
  graph.assertVertex(startId);
  graph.assertVertex(endId);

  const fail = (reason) => ({ found: false, reason, path: [], distance: null, steps: [], dist: {}, prev: {} });

  if (!graph.canUseVertex(startId, opts) || !graph.canUseVertex(endId, opts)) return fail('RESTRICTED');
  if (startId === endId) {
    return { found: true, reason: null, path: [startId], distance: 0, steps: [],
             dist: { [startId]: 0 }, prev: { [startId]: null } };
  }

  const dist = new Map();
  const prev = new Map();
  for (const v of graph.getVertices()) {
    if (graph.canUseVertex(v.id, opts)) { dist.set(v.id, Infinity); prev.set(v.id, null); }
  }
  dist.set(startId, 0);

  const pq = new MinHeap();
  pq.push(startId, 0);
  const visited = new Set();
  const steps = [];

  const record = (type, current, neighbour, message) =>
    steps.push({
      type, current, neighbour: neighbour ?? null, pq: pq.toArray(),
      dist: Object.fromEntries(dist), prev: Object.fromEntries(prev),
      visited: [...visited], message,
    });

  record('start', startId, null, `Set distance[${startId}] = 0 and push it into the priority queue.`);

  while (!pq.isEmpty()) {
    const { value: current, priority } = pq.pop();
    if (visited.has(current)) continue; // stale entry: a shorter route was already finalised

    visited.add(current);
    record('visit', current, null, `Extract ${current} with distance ${priority}. This distance is now final.`);
    if (current === endId) break; // destination finalised: stop early

    for (const { to, weight } of graph.getUsableNeighbours(current, opts)) {
      if (visited.has(to)) continue;
      const candidate = priority + weight;
      if (candidate < dist.get(to)) { // edge relaxation
        dist.set(to, candidate);
        prev.set(to, current);
        pq.push(to, candidate);
        record('relax', current, to, `Relax ${current}→${to}: ${priority} + ${weight} = ${candidate}. Better, so update.`);
      } else {
        record('no-improve', current, to,
          `${current}→${to}: ${priority} + ${weight} = ${candidate}, not better than ${dist.get(to)}.`);
      }
    }
  }

  const path = reconstructPath(prev, startId, endId);
  const found = path.length > 0 && Number.isFinite(dist.get(endId));
  record('done', null, null, found
    ? `Shortest path: ${path.join(' → ')} (${dist.get(endId)} m).`
    : `No route exists from ${startId} to ${endId}.`);

  return {
    found,
    reason: found ? null : 'UNREACHABLE',
    path: found ? path : [],
    distance: found ? dist.get(endId) : null,
    steps,
    dist: Object.fromEntries(dist),
    prev: Object.fromEntries(prev),
  };
}

module.exports = { dijkstra, reconstructPath };
