'use strict';
const express = require('express');
const { db } = require('../models/db');
const { requireRole } = require('../middleware/auth');
const { loadGraph } = require('../services/graphService');

const router = express.Router();
const one = (sql) => db.prepare(sql).get();

// GET /api/dashboard/stats  (admin) - real numbers from SQLite and from the Graph built in memory
router.get('/stats', requireRole('admin'), (req, res) => {
  const g = loadGraph();
  const conn = g.checkConnectivity({ role: 'admin' });
  const stats = {
    locations: one('SELECT COUNT(*) n FROM locations').n,
    paths: one('SELECT COUNT(*) n FROM paths').n,
    openPaths: one("SELECT COUNT(*) n FROM paths WHERE path_status = 'open'").n,
    closedPaths: one("SELECT COUNT(*) n FROM paths WHERE path_status = 'closed'").n,
    attractionsOpen: one("SELECT COUNT(*) n FROM locations WHERE category = 'Attraction' AND attraction_status = 'open'").n,
    staffOnly: one("SELECT COUNT(*) n FROM locations WHERE access_level = 'staff'").n,
    totalMetres: one('SELECT COALESCE(SUM(distance),0) n FROM paths').n,
    components: conn.componentCount,
  };
  const closedPaths = db.prepare(`SELECT p.path_id, p.source_id, p.destination_id, p.distance FROM paths p WHERE p.path_status = 'closed' ORDER BY p.source_id`).all();
  const degree = g.getVertices().map((v) => ({ id: v.id, name: v.name, degree: g.getNeighbours(v.id).length }))
    .sort((a, b) => b.degree - a.degree || a.id.localeCompare(b.id));
  const attractions = db.prepare(
    "SELECT location_id, location_name, category, attraction_status, access_level FROM locations ORDER BY location_id").all();
  res.json({ success: true, data: { stats, closedPaths, degree, attractions, connected: conn.connected } });
});

module.exports = router;
