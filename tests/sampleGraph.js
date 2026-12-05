'use strict';
const { Graph } = require('../src/graph/Graph');

function buildSampleGraph() {
  const g = new Graph();
  const vertices = [
    ['A', 'Main Entrance', 'Entrance', 'public'], ['B', 'Ticket Counter', 'Facility', 'public'],
    ['C', 'Ferris Wheel', 'Attraction', 'public'], ['D', 'Carousel', 'Attraction', 'public'],
    ['E', 'Game Booth', 'Attraction', 'public'], ['F', 'Food Court', 'Food', 'public'],
    ['G', 'Souvenir Shop', 'Shop', 'public'], ['H', 'Inventory Warehouse', 'Storage', 'staff'],
    ['I', 'First Aid Centre', 'Safety', 'public'], ['J', 'Exit Gate', 'Exit', 'public'],
  ];
  for (const [id, name, category, accessLevel] of vertices) g.addVertex(id, { name, category, accessLevel });

  const edges = [
    ['A', 'B', 20], ['A', 'D', 35], ['B', 'C', 40], ['B', 'E', 25], ['C', 'F', 30],
    ['D', 'E', 20], ['D', 'G', 30], ['E', 'F', 15], ['E', 'H', 25], ['F', 'I', 20],
    ['G', 'H', 15], ['H', 'I', 35], ['H', 'J', 30], ['I', 'J', 25],
  ];
  for (const [a, b, w] of edges) g.addEdge(a, b, w, { accessLevel: a === 'H' || b === 'H' ? 'staff' : 'public' });
  return g;
}

module.exports = { buildSampleGraph };
