'use strict';
const { bfs } = require('../algorithms/bfs');
const { dfs } = require('../algorithms/dfs');
const { dijkstra, reconstructPath } = require('../algorithms/dijkstra');

/** Error with a machine-readable code, so the API/tests can tell problems apart. */
class GraphError extends Error {
  constructor(code, message) { super(message); this.name = 'GraphError'; this.code = code; }
}

const ACCESS_LEVELS = ['public', 'staff'];
const EDGE_STATUSES = ['open', 'closed'];

/**
 * Weighted UNDIRECTED graph using an ADJACENCY LIST.
 *   vertices  : Map  id -> vertex object
 *   adjacency : Map  id -> Array of { to, weight, status, accessLevel }
 * An undirected edge A–B is stored twice: in A's list (to=B) and in B's list (to=A).
 * Every mutation updates BOTH copies so they never disagree.
 */
class Graph {
  constructor() {
    this.vertices = new Map();
    this.adjacency = new Map();
  }

  /** Visitors are restricted; staff and admin may use staff-only vertices and edges. */
  static isPrivileged(role) { return role === 'staff' || role === 'admin'; }

  /** Build a Graph from database rows (locations + paths). */
  static fromRows(locations, paths) {
    const g = new Graph();
    for (const l of locations) {
      g.addVertex(l.location_id, {
        name: l.location_name, category: l.category, description: l.description,
        x: l.x_coordinate, y: l.y_coordinate, accessLevel: l.access_level,
        status: l.attraction_status, imagePath: l.image_path,
      });
    }
    for (const p of paths) {
      g.addEdge(p.source_id, p.destination_id, p.distance,
        { status: p.path_status, accessLevel: p.access_level });
    }
    return g;
  }

  // ───────────── helpers ─────────────
  hasVertex(id) { return this.vertices.has(id); }

  assertVertex(id) {
    if (!this.vertices.has(id)) throw new GraphError('VERTEX_NOT_FOUND', `Vertex "${id}" does not exist.`);
  }

  _findEdge(a, b) { return this.adjacency.get(a)?.find((e) => e.to === b); }

  _validateWeight(weight) {
    if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) {
      throw new GraphError('INVALID_WEIGHT', 'Edge distance must be a positive number.');
    }
  }

  canUseVertex(id, opts = {}) {
    const v = this.vertices.get(id);
    return !!v && (v.accessLevel === 'public' || Graph.isPrivileged(opts.role));
  }

  // ───────────── vertices ─────────────
  addVertex(id, data = {}) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9_]{1,10}$/.test(id)) {
      throw new GraphError('INVALID_VERTEX', 'Vertex ID must be 1-10 letters, digits or underscores.');
    }
    if (this.vertices.has(id)) throw new GraphError('DUPLICATE_VERTEX', `Vertex "${id}" already exists.`);

    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name) throw new GraphError('INVALID_VERTEX', 'Vertex name is required.');
    const accessLevel = data.accessLevel ?? 'public';
    if (!ACCESS_LEVELS.includes(accessLevel)) throw new GraphError('INVALID_VERTEX', 'Invalid access level.');
    const x = Number(data.x ?? 0), y = Number(data.y ?? 0);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new GraphError('INVALID_VERTEX', 'Coordinates must be numbers.');

    const vertex = {
      id, name, category: data.category ?? 'Facility', description: data.description ?? '',
      x, y, accessLevel, status: data.status ?? 'open', imagePath: data.imagePath ?? null,
    };
    this.vertices.set(id, vertex);
    this.adjacency.set(id, []);
    return { ...vertex };
  }

  /** Removes the vertex AND every edge attached to it. Returns the removed edges. */
  removeVertex(id) {
    this.assertVertex(id);
    const removedEdges = [];
    for (const edge of this.adjacency.get(id)) {
      removedEdges.push({ source: id, destination: edge.to, weight: edge.weight });
      const list = this.adjacency.get(edge.to);
      this.adjacency.set(edge.to, list.filter((e) => e.to !== id));
    }
    this.adjacency.delete(id);
    this.vertices.delete(id);
    return removedEdges;
  }

  updateVertex(id, changes = {}) {
    this.assertVertex(id);
    const v = this.vertices.get(id);
    const allowed = ['name', 'category', 'description', 'x', 'y', 'accessLevel', 'status', 'imagePath'];
    for (const key of allowed) {
      if (changes[key] === undefined) continue;
      if (key === 'name' && !String(changes.name).trim()) throw new GraphError('INVALID_VERTEX', 'Name cannot be empty.');
      if (key === 'accessLevel' && !ACCESS_LEVELS.includes(changes.accessLevel)) throw new GraphError('INVALID_VERTEX', 'Invalid access level.');
      if ((key === 'x' || key === 'y') && !Number.isFinite(Number(changes[key]))) throw new GraphError('INVALID_VERTEX', 'Coordinates must be numbers.');
      v[key] = (key === 'x' || key === 'y') ? Number(changes[key]) : changes[key];
    }
    return { ...v };
  }

  // ───────────── edges ─────────────
  addEdge(a, b, weight, options = {}) {
    this.assertVertex(a);
    this.assertVertex(b);
    if (a === b) throw new GraphError('SELF_LOOP', 'A location cannot be connected to itself.');
    this._validateWeight(weight);
    if (this._findEdge(a, b)) throw new GraphError('DUPLICATE_EDGE', `Edge ${a}–${b} already exists.`);

    const status = options.status ?? 'open';
    const accessLevel = options.accessLevel ?? 'public';
    if (!EDGE_STATUSES.includes(status)) throw new GraphError('INVALID_EDGE', 'Invalid edge status.');
    if (!ACCESS_LEVELS.includes(accessLevel)) throw new GraphError('INVALID_EDGE', 'Invalid access level.');

    this.adjacency.get(a).push({ to: b, weight, status, accessLevel });
    this.adjacency.get(b).push({ to: a, weight, status, accessLevel });
    return { source: a, destination: b, weight, status, accessLevel };
  }

  removeEdge(a, b) {
    this.assertVertex(a);
    this.assertVertex(b);
    if (!this._findEdge(a, b)) throw new GraphError('EDGE_NOT_FOUND', `Edge ${a}–${b} does not exist.`);
    this.adjacency.set(a, this.adjacency.get(a).filter((e) => e.to !== b));
    this.adjacency.set(b, this.adjacency.get(b).filter((e) => e.to !== a));
  }

  updateEdge(a, b, changes = {}) {
    const e1 = this._findEdge(a, b), e2 = this._findEdge(b, a);
    if (!e1 || !e2) throw new GraphError('EDGE_NOT_FOUND', `Edge ${a}–${b} does not exist.`);
    if (changes.weight !== undefined) this._validateWeight(changes.weight);
    if (changes.status !== undefined && !EDGE_STATUSES.includes(changes.status)) throw new GraphError('INVALID_EDGE', 'Invalid edge status.');
    if (changes.accessLevel !== undefined && !ACCESS_LEVELS.includes(changes.accessLevel)) throw new GraphError('INVALID_EDGE', 'Invalid access level.');
    for (const e of [e1, e2]) {
      if (changes.weight !== undefined) e.weight = changes.weight;
      if (changes.status !== undefined) e.status = changes.status;
      if (changes.accessLevel !== undefined) e.accessLevel = changes.accessLevel;
    }
    return { source: a, destination: b, weight: e1.weight, status: e1.status, accessLevel: e1.accessLevel };
  }

  disableEdge(a, b) { return this.updateEdge(a, b, { status: 'closed' }); }
  enableEdge(a, b) { return this.updateEdge(a, b, { status: 'open' }); }

  // ───────────── read operations ─────────────
  getVertices() { return [...this.vertices.values()].map((v) => ({ ...v })); }

  /** Each undirected edge is returned once. */
  getEdges() {
    const seen = new Set();
    const edges = [];
    for (const [from, list] of this.adjacency) {
      for (const e of list) {
        const key = [from, e.to].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ source: from, destination: e.to, weight: e.weight, status: e.status, accessLevel: e.accessLevel });
      }
    }
    return edges;
  }

  /** All neighbours, including closed/restricted ones (for admin views). */
  getNeighbours(id) {
    this.assertVertex(id);
    return this.adjacency.get(id).map((e) => ({ ...e }));
  }

  /** Neighbours that the given role may actually walk to, sorted by ID. Used by all algorithms. */
  getUsableNeighbours(id, opts = {}) {
    if (!this.vertices.has(id)) return [];
    return this.adjacency.get(id)
      .filter((e) => e.status === 'open'
        && (e.accessLevel === 'public' || Graph.isPrivileged(opts.role))
        && this.canUseVertex(e.to, opts))
      .map((e) => ({ ...e }))
      .sort((p, q) => (p.to < q.to ? -1 : p.to > q.to ? 1 : 0));
  }

  toAdjacencyObject() {
    const obj = {};
    for (const [id, list] of this.adjacency) {
      obj[id] = list.map((e) => ({ to: e.to, weight: e.weight, status: e.status, accessLevel: e.accessLevel }));
    }
    return obj;
  }

  displayAdjacencyList() {
    const lines = [];
    for (const [id, list] of this.adjacency) {
      const text = list.map((e) => `${e.to}(${e.weight}${e.status === 'closed' ? ', closed' : ''})`).join(', ');
      lines.push(`${id} -> ${text || '(no connections)'}`);
    }
    return lines.join('\n');
  }

  displayGraph() {
    const edges = this.getEdges();
    const lines = [`Graph: ${this.vertices.size} vertices, ${edges.length} edges`, 'Vertices:'];
    for (const v of this.vertices.values()) lines.push(`  ${v.id}: ${v.name} [${v.category}, ${v.accessLevel}]`);
    lines.push('Edges:');
    for (const e of edges) lines.push(`  ${e.source} -- ${e.destination} : ${e.weight} m (${e.status}, ${e.accessLevel})`);
    return lines.join('\n');
  }

  // ───────────── algorithms (delegated to src/algorithms) ─────────────
  bfs(startId, opts = {}) { return bfs(this, startId, opts); }
  dfs(startId, opts = {}) { return dfs(this, startId, opts); }
  dijkstra(startId, endId, opts = {}) { return dijkstra(this, startId, endId, opts); }
  reconstructPath(prev, startId, endId) { return reconstructPath(prev, startId, endId); }

  /** Total length of a path, or null if any step is missing, closed or not allowed for this role. */
  calculatePathDistance(path, opts = {}) {
    if (!Array.isArray(path) || path.length === 0) return null;
    let total = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const edge = this.getUsableNeighbours(path[i], opts).find((e) => e.to === path[i + 1]);
      if (!edge) return null;
      total += edge.weight;
    }
    return total;
  }

  /** Finds connected components using BFS. */
  checkConnectivity(opts = {}) {
    const seen = new Set();
    const components = [];
    for (const v of this.vertices.values()) {
      if (seen.has(v.id) || !this.canUseVertex(v.id, opts)) continue;
      const component = this.bfs(v.id, opts).order;
      component.forEach((id) => seen.add(id));
      components.push([...component].sort());
    }
    return { connected: components.length <= 1, componentCount: components.length, components };
  }

  /** Internal consistency check of the data structure. */
  validateGraph() {
    const errors = [];
    for (const [id, list] of this.adjacency) {
      if (!this.vertices.has(id)) errors.push(`Adjacency list has unknown vertex ${id}.`);
      const seenTo = new Set();
      for (const e of list) {
        if (e.to === id) errors.push(`Self-loop at ${id}.`);
        if (!this.vertices.has(e.to)) { errors.push(`${id} points to missing vertex ${e.to}.`); continue; }
        if (seenTo.has(e.to)) errors.push(`Duplicate edge ${id}–${e.to}.`);
        seenTo.add(e.to);
        if (!(e.weight > 0)) errors.push(`Edge ${id}–${e.to} has a non-positive weight.`);
        const back = this._findEdge(e.to, id);
        if (!back) errors.push(`Edge ${id}→${e.to} has no reverse edge.`);
        else if (back.weight !== e.weight || back.status !== e.status) errors.push(`Edge ${id}–${e.to} is inconsistent in both directions.`);
      }
    }
    return { valid: errors.length === 0, errors };
  }
}

module.exports = { Graph, GraphError };
