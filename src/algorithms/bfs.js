'use strict';
const Queue = require('../graph/Queue');

/**
 * Breadth-First Search: visits vertices level by level using a FIFO queue.
 * Time O(V + E), Space O(V).
 * Neighbours are processed in alphabetical order so results are repeatable.
 * opts.role decides which vertices/edges are allowed ('visitor' | 'staff' | 'admin').
 */
function bfs(graph, startId, opts = {}) {
  graph.assertVertex(startId);
  if (!graph.canUseVertex(startId, opts)) {
    return { order: [], parent: {}, steps: [], reason: 'RESTRICTED' };
  }

  const queue = new Queue();
  const visited = new Set();
  const parent = new Map();
  const order = [];
  const steps = [];

  const record = (type, current, neighbour, message) =>
    steps.push({
      type, current, neighbour: neighbour ?? null,
      queue: queue.toArray(), visited: [...visited], order: [...order], message,
    });

  visited.add(startId);
  queue.enqueue(startId);
  record('start', startId, null, `Mark ${startId} as visited and enqueue it.`);

  while (!queue.isEmpty()) {
    const current = queue.dequeue();
    order.push(current);
    record('dequeue', current, null, `Dequeue ${current}. Traversal order so far: ${order.join(' → ')}.`);

    for (const { to } of graph.getUsableNeighbours(current, opts)) {
      if (visited.has(to)) {
        record('skip', current, to, `${to} is already visited, so skip it.`);
      } else {
        visited.add(to);
        parent.set(to, current);
        queue.enqueue(to);
        record('enqueue', current, to, `Discover ${to} from ${current}: mark visited and enqueue.`);
      }
    }
  }

  record('done', null, null, `BFS finished. Order: ${order.join(' → ')}.`);
  return { order, parent: Object.fromEntries(parent), steps, reason: null };
}

module.exports = { bfs };
