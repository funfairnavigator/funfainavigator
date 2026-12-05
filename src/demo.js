'use strict';
const { loadGraph } = require('./services/graphService');

const g = loadGraph();
const staff = { role: 'staff' };

console.log(g.displayGraph());
console.log('\nAdjacency list:\n' + g.displayAdjacencyList());
console.log('\nBFS from A:', g.bfs('A', staff).order.join(' → '));
console.log('DFS from A:', g.dfs('A', staff).order.join(' → '));

const staffRoute = g.dijkstra('A', 'H', staff);
console.log(`\nStaff   A→H: ${staffRoute.path.join(' → ')} (${staffRoute.distance} m)`);

const visitorRoute = g.dijkstra('A', 'H', { role: 'visitor' });
console.log(`Visitor A→H: found=${visitorRoute.found}, reason=${visitorRoute.reason}`);

g.disableEdge('B', 'E'); // in memory only, the database is untouched
const rerouted = g.dijkstra('A', 'H', staff);
console.log(`After closing B–E: ${rerouted.path.join(' → ')} (${rerouted.distance} m)`);
