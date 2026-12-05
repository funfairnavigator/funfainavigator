'use strict';
const Stack = require('../graph/Stack');

/**
 * Depth-First Search (recursive). A Stack mirrors the call stack so the
 * visualiser can show it, including backtracking.
 * Time O(V + E), Space O(V).
 */
function dfs(graph, startId, opts = {}) {
  graph.assertVertex(startId);
  if (!graph.canUseVertex(startId, opts)) {
    return { order: [], parent: {}, steps: [], reason: 'RESTRICTED' };
  }

  const stack = new Stack();
  const visited = new Set();
  const parent = new Map();
  const order = [];
  const steps = [];

  const record = (type, current, neighbour, message) =>
    steps.push({
      type, current, neighbour: neighbour ?? null,
      stack: stack.toArray(), visited: [...visited], order: [...order], message,
    });

  function visit(current) {
    visited.add(current);
    order.push(current);
    stack.push(current);
    record('visit', current, null, `Visit ${current} and push it onto the stack.`);

    for (const { to } of graph.getUsableNeighbours(current, opts)) {
      if (visited.has(to)) {
        record('skip', current, to, `${to} is already visited, so skip it.`);
      } else {
        parent.set(to, current);
        record('explore', current, to, `Go deeper: ${current} → ${to}.`);
        visit(to);
      }
    }

    stack.pop();
    record('backtrack', current, null, `No unvisited neighbours left at ${current}: pop and backtrack.`);
  }

  visit(startId);
  record('done', null, null, `DFS finished. Order: ${order.join(' → ')}.`);
  return { order, parent: Object.fromEntries(parent), steps, reason: null };
}

module.exports = { dfs };
