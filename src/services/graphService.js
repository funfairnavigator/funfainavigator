'use strict';
/**
 * Graph service: the bridge between SQLite and the Graph class.
 *
 * Rule used everywhere in this project:
 *   1. Load the vertices (locations) and edges (paths) from SQLite.
 *   2. Build the adjacency list in JavaScript (Graph.fromRows).
 *   3. Apply the change to the Graph object FIRST (addVertex, addEdge, ...).
 *      The Graph class validates it (duplicates, self-loops, bad weights ...).
 *   4. Only if the Graph accepted it, save the same change to SQLite.
 * So the database and the in-memory graph can never disagree.
 */
const { db } = require('../models/db');
const { Graph, GraphError } = require('../graph/Graph');

const CATEGORIES = ['Entrance', 'Facility', 'Attraction', 'Food', 'Shop', 'Storage', 'Safety', 'Exit'];
const STATUSES = ['open', 'closed', 'maintenance'];

/** Reads vertices and edges from SQLite, then builds the adjacency list in JavaScript. */
function loadGraph() {
  const locations = db.prepare('SELECT * FROM locations ORDER BY location_id').all();
  const paths = db.prepare('SELECT * FROM paths').all();
  return Graph.fromRows(locations, paths);
}

/** A short fingerprint of the graph. Clients poll it to notice closed paths during navigation. */
function graphVersion() {
  const a = db.prepare('SELECT COUNT(*) n, MAX(updated_at) m FROM locations').get();
  const b = db.prepare("SELECT COUNT(*) n, MAX(updated_at) m, SUM(path_status='closed') c FROM paths").get();
  return `${a.n}.${a.m}.${b.n}.${b.m}.${b.c || 0}`;
}

function pathRowToEdge(p) {
  return { pathId: p.path_id, source: p.source_id, destination: p.destination_id, weight: p.distance,
    status: p.path_status, accessLevel: p.access_level };
}

// ───────────────────────── vertices ─────────────────────────

/** Admin adds a location  ->  Graph.addVertex()  ->  INSERT */
function createLocation(input) {
  const g = loadGraph();
  const id = String(input.id || '').trim().toUpperCase();
  const category = input.category;
  if (!CATEGORIES.includes(category)) throw new GraphError('INVALID_VERTEX', 'Choose a valid category.');
  const status = input.status || 'open';
  if (!STATUSES.includes(status)) throw new GraphError('INVALID_VERTEX', 'Invalid attraction status.');
  const v = g.addVertex(id, {
    name: input.name, category, description: input.description || '',
    x: input.x, y: input.y, accessLevel: input.accessLevel || 'public', status,
  });
  db.prepare(`INSERT INTO locations (location_id, location_name, category, description, x_coordinate, y_coordinate,
              attraction_status, access_level) VALUES (?,?,?,?,?,?,?,?)`)
    .run(v.id, v.name, v.category, v.description, v.x, v.y, v.status, v.accessLevel);
  return v;
}

/** Admin edits a location  ->  Graph.updateVertex()  ->  UPDATE */
function updateLocation(id, input) {
  const g = loadGraph();
  g.assertVertex(id);
  if (input.category !== undefined && !CATEGORIES.includes(input.category)) throw new GraphError('INVALID_VERTEX', 'Choose a valid category.');
  if (input.status !== undefined && !STATUSES.includes(input.status)) throw new GraphError('INVALID_VERTEX', 'Invalid attraction status.');
  const v = g.updateVertex(id, {
    name: input.name, category: input.category, description: input.description,
    x: input.x, y: input.y, accessLevel: input.accessLevel, status: input.status,
  });
  db.prepare(`UPDATE locations SET location_name=?, category=?, description=?, x_coordinate=?, y_coordinate=?,
              attraction_status=?, access_level=?, updated_at=datetime('now') WHERE location_id=?`)
    .run(v.name, v.category, v.description, v.x, v.y, v.status, v.accessLevel, id);
  return v;
}

/**
 * Admin deletes a location  ->  Graph.removeVertex() (also removes its edges)  ->  DELETE.
 * Its edges and any stock rows stored there are deleted in the same database transaction.
 * Refused only if old stock-movement history still points at it (history must stay valid).
 */
function deleteLocation(id) {
  const g = loadGraph();
  g.assertVertex(id);
  const history = db.prepare(`SELECT
      (SELECT COUNT(*) FROM stock_transactions WHERE source_location_id=? OR destination_location_id=?) +
      (SELECT COUNT(*) FROM restock_missions WHERE source_location_id=? OR destination_location_id=?) AS n`).get(id, id, id, id).n;
  if (history > 0) {
    throw new GraphError('HAS_HISTORY', 'This location appears in stock history. Set its status to closed instead of deleting it.');
  }
  const removedEdges = g.removeVertex(id);
  db.transaction(() => {
    db.prepare('DELETE FROM inventory_stock WHERE location_id=?').run(id);
    db.prepare('DELETE FROM paths WHERE source_id=? OR destination_id=?').run(id, id);
    db.prepare('DELETE FROM locations WHERE location_id=?').run(id);
  })();
  return { id, removedEdges };
}

// ───────────────────────── edges ─────────────────────────

/** Admin connects two locations  ->  Graph.addEdge()  ->  INSERT */
function createPath(input) {
  const g = loadGraph();
  const a = String(input.source || ''), b = String(input.destination || '');
  const e = g.addEdge(a, b, Number(input.distance), {
    status: input.status || 'open', accessLevel: input.accessLevel || 'public',
  });
  const info = db.prepare('INSERT INTO paths (source_id, destination_id, distance, path_status, access_level) VALUES (?,?,?,?,?)')
    .run(e.source, e.destination, e.weight, e.status, e.accessLevel);
  return pathRowToEdge(db.prepare('SELECT * FROM paths WHERE path_id=?').get(info.lastInsertRowid));
}

function getPathRow(pathId) {
  const row = db.prepare('SELECT * FROM paths WHERE path_id=?').get(pathId);
  if (!row) throw new GraphError('EDGE_NOT_FOUND', 'Walking path not found.');
  return row;
}

/** Change distance, open/close (disableEdge / enableEdge) or access level  ->  Graph.updateEdge()  ->  UPDATE */
function updatePath(pathId, input) {
  const row = getPathRow(pathId);
  const g = loadGraph();
  const changes = {};
  if (input.distance !== undefined) changes.weight = Number(input.distance);
  if (input.accessLevel !== undefined) changes.accessLevel = input.accessLevel;
  let e;
  if (input.status === 'closed') e = g.disableEdge(row.source_id, row.destination_id);
  else if (input.status === 'open') e = g.enableEdge(row.source_id, row.destination_id);
  else if (input.status !== undefined) throw new GraphError('INVALID_EDGE', 'Status must be open or closed.');
  e = g.updateEdge(row.source_id, row.destination_id, changes);
  db.prepare(`UPDATE paths SET distance=?, path_status=?, access_level=?, updated_at=datetime('now') WHERE path_id=?`)
    .run(e.weight, e.status, e.accessLevel, pathId);
  return pathRowToEdge(db.prepare('SELECT * FROM paths WHERE path_id=?').get(pathId));
}

/** Admin removes a walking path  ->  Graph.removeEdge()  ->  DELETE */
function deletePath(pathId) {
  const row = getPathRow(pathId);
  const g = loadGraph();
  g.removeEdge(row.source_id, row.destination_id);
  db.prepare('DELETE FROM paths WHERE path_id=?').run(pathId);
  return pathRowToEdge(row);
}

function listPaths() {
  return db.prepare(`SELECT p.*, a.location_name AS source_name, b.location_name AS destination_name
                     FROM paths p JOIN locations a ON a.location_id=p.source_id JOIN locations b ON b.location_id=p.destination_id
                     ORDER BY p.source_id, p.destination_id`).all()
    .map((p) => ({ ...pathRowToEdge(p), sourceName: p.source_name, destinationName: p.destination_name }));
}

module.exports = {
  loadGraph, graphVersion, CATEGORIES, STATUSES,
  createLocation, updateLocation, deleteLocation,
  createPath, updatePath, deletePath, listPaths,
};
