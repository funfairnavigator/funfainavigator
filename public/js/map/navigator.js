/*
 * RouteWalker - turns the vertex sequence returned by Dijkstra into smooth movement.
 * Pure JavaScript (no Phaser), so it can be unit-tested in Node.
 *
 *   points : [{ id, x, y }, ...]   map positions of the route's vertices, in Dijkstra order
 *   metres : [w0, w1, ...]         edge weight of each segment (points[i] -> points[i+1])
 *
 * The character moves along each EDGE in turn (never in a straight line through buildings).
 * Speed is in metres per second, so a 30 m edge always takes twice as long as a 15 m edge,
 * whatever its length on screen.
 */
(function (root) {
  class RouteWalker {
    constructor(points, metres, opts = {}) {
      if (!Array.isArray(points) || points.length === 0) throw new Error('A route needs at least one point.');
      if (!Array.isArray(metres) || metres.length !== points.length - 1) throw new Error('metres must have one entry per segment.');
      if (metres.some((m) => !(m > 0))) throw new Error('Every segment must have a positive length.');
      this.points = points.map((p) => ({ ...p }));
      this.metres = [...metres];
      this.speed = opts.speed || 6;     // metres per second on screen
      this.seg = 0;                     // index of the segment being walked
      this.t = 0;                       // 0..1 progress inside that segment
      this.paused = false;
      this.done = points.length === 1;
      this.walked = 0;                  // metres walked since the start (kept across re-routes)
    }

    totalMetres() { return this.walked + this.remainingMetres(); }
    remainingMetres() {
      if (this.done) return 0;
      let r = this.metres[this.seg] * (1 - this.t);
      for (let i = this.seg + 1; i < this.metres.length; i++) r += this.metres[i];
      return r;
    }
    progress() { const tot = this.totalMetres(); return tot === 0 ? 1 : this.walked / tot; }

    position() {
      if (this.done) { const p = this.points[this.points.length - 1]; return { x: p.x, y: p.y }; }
      const a = this.points[this.seg], b = this.points[this.seg + 1];
      return { x: a.x + (b.x - a.x) * this.t, y: a.y + (b.y - a.y) * this.t };
    }

    /** Facing direction on screen for the sprite: up | down | left | right */
    direction() {
      if (this.done || this.points.length < 2) return 'down';
      const a = this.points[this.seg], b = this.points[this.seg + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) > Math.abs(dy) * 1.1) return dx < 0 ? 'left' : 'right';
      return dy < 0 ? 'up' : 'down';
    }

    /** The last real vertex reached (the start counts as reached). */
    lastVertex() {
      for (let i = this.done ? this.points.length - 1 : this.seg; i >= 0; i--) if (this.points[i].id) return this.points[i].id;
      return null;
    }
    nextVertex() { return this.done ? null : this.points[this.seg + 1].id; }
    /** Remaining vertex ids including the next one, in order. */
    remainingVertices() { return this.done ? [] : this.points.slice(this.seg + 1).map((p) => p.id).filter(Boolean); }
    /** The edge currently being walked, as [fromId, toId] (fromId may be null after a turn-back). */
    currentEdge() { return this.done ? null : [this.points[this.seg].id, this.points[this.seg + 1].id]; }
    /** Edges not yet started, as [from, to] pairs (excludes the current one). */
    upcomingEdges() {
      const out = [];
      for (let i = this.seg + 1; i < this.points.length - 1; i++) out.push([this.points[i].id, this.points[i + 1].id]);
      return out;
    }

    pause() { this.paused = true; }
    resume() { this.paused = false; }
    setSpeed(mps) { if (mps > 0) this.speed = mps; }

    /**
     * Advance time by dt seconds. Returns a list of events:
     *   { type: 'arrive', id, index }  each time a vertex is reached
     *   { type: 'done', id }          when the destination is reached
     */
    update(dt) {
      const events = [];
      if (this.done || this.paused || !(dt > 0)) return events;
      let move = this.speed * dt; // metres to walk this frame
      while (move > 0 && !this.done) {
        const segLeft = this.metres[this.seg] * (1 - this.t);
        if (move < segLeft) {
          this.t += move / this.metres[this.seg];
          this.walked += move;
          move = 0;
        } else {
          move -= segLeft;
          this.walked += segLeft;
          this.seg += 1; this.t = 0;
          const reached = this.points[this.seg];
          if (reached.id) events.push({ type: 'arrive', id: reached.id, index: this.seg });
          if (this.seg >= this.points.length - 1) { this.done = true; events.push({ type: 'done', id: reached.id }); }
        }
      }
      return events;
    }

    /** Jump straight to the destination ("Skip walking"), reporting every vertex passed. */
    skip() {
      const events = [];
      if (this.done) return events;
      this.walked += this.remainingMetres();
      for (let i = this.seg + 1; i < this.points.length; i++) if (this.points[i].id) events.push({ type: 'arrive', id: this.points[i].id, index: i });
      this.seg = this.points.length - 1; this.t = 0; this.done = true;
      events.push({ type: 'done', id: this.points[this.points.length - 1].id });
      return events;
    }

    /**
     * Re-route after the NEXT vertex (used when a path further ahead closes).
     * newPoints[0] must be the next vertex; the current segment is finished first, so no teleporting.
     */
    rerouteFromNext(newPoints, newMetres) {
      if (this.done) throw new Error('Route already finished.');
      const keepTo = this.t === 0 ? this.seg : this.seg + 1;
      if (newPoints[0].id !== this.points[keepTo].id) throw new Error('New route must start at the next vertex.');
      this.points = [...this.points.slice(0, keepTo), ...newPoints.map((p) => ({ ...p }))];
      this.metres = [...this.metres.slice(0, keepTo), ...newMetres];
      this.done = this.points.length - 1 <= this.seg;
    }

    /**
     * The edge being walked has just closed: walk BACK to the vertex we came from, then follow the new route.
     * newPoints[0] must be that previous vertex.
     */
    turnBack(newPoints, newMetres) {
      if (this.done) throw new Error('Route already finished.');
      const from = this.points[this.seg];
      if (newPoints[0].id !== from.id) throw new Error('New route must start at the vertex we came from.');
      const here = this.position();
      const backMetres = Math.max(this.metres[this.seg] * this.t, 0.001);
      this.points = [{ id: null, x: here.x, y: here.y }, ...newPoints.map((p) => ({ ...p }))];
      this.metres = [backMetres, ...newMetres];
      this.seg = 0; this.t = 0; this.done = false;
    }
  }

  /** Helpers for converting a Dijkstra path (vertex ids) into walker input. */
  function buildRoute(pathIds, vertices, edges) {
    const pos = new Map(vertices.map((v) => [v.id, v]));
    const w = new Map(edges.map((e) => [[e.source, e.destination].sort().join('|'), e.weight]));
    const points = pathIds.map((id) => {
      const v = pos.get(id);
      if (!v) throw new Error(`Unknown vertex ${id}`);
      return { id, x: v.x, y: v.y };
    });
    const metres = [];
    for (let i = 0; i < pathIds.length - 1; i++) {
      const m = w.get([pathIds[i], pathIds[i + 1]].sort().join('|'));
      if (!(m > 0)) throw new Error(`No edge ${pathIds[i]}-${pathIds[i + 1]}`);
      metres.push(m);
    }
    return { points, metres };
  }

  const api = { RouteWalker, buildRoute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FFNav = api;
})(typeof window !== 'undefined' ? window : globalThis);
