'use strict';
const express = require('express');
const { db } = require('../models/db');
const { currentRole, requireRole } = require('../middleware/auth');
const { handle } = require('../middleware/errors');
const svc = require('../services/graphService');

const router = express.Router();
const toDto = (r) => ({
  id: r.location_id, name: r.location_name, category: r.category, description: r.description,
  x: r.x_coordinate, y: r.y_coordinate, status: r.attraction_status, accessLevel: r.access_level,
  updatedAt: r.updated_at,
});

// GET /api/locations?search=&category=  - visitors never receive staff-only locations
router.get('/', (req, res) => {
  const privileged = currentRole(req) !== 'visitor';
  let rows = db.prepare('SELECT * FROM locations ORDER BY location_id').all();
  if (!privileged) rows = rows.filter((r) => r.access_level === 'public');
  const search = String(req.query.search || '').toLowerCase();
  const category = String(req.query.category || '');
  if (search) rows = rows.filter((r) => r.location_name.toLowerCase().includes(search) || r.location_id.toLowerCase() === search);
  if (category === 'Staff') rows = rows.filter((r) => r.access_level === 'staff');
  else if (category && category !== 'All') rows = rows.filter((r) => r.category === category);
  res.json({ success: true, data: rows.map(toDto) });
});

// ───── admin: vertex management (each one goes through the Graph class first) ─────
router.post('/', requireRole('admin'), handle((req, res) => {
  const v = svc.createLocation(req.body);
  res.status(201).json({ success: true, data: v, message: `Vertex ${v.id} added with addVertex().` });
}));

router.patch('/:id', requireRole('admin'), handle((req, res) => {
  res.json({ success: true, data: svc.updateLocation(req.params.id, req.body) });
}));

router.delete('/:id', requireRole('admin'), handle((req, res) => {
  const r = svc.deleteLocation(req.params.id);
  res.json({ success: true, data: r, message: `Vertex ${r.id} and ${r.removedEdges.length} connected path(s) removed.` });
}));

module.exports = router;
