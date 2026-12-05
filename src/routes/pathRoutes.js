'use strict';
const express = require('express');
const { requireRole } = require('../middleware/auth');
const { handle } = require('../middleware/errors');
const svc = require('../services/graphService');

const router = express.Router();
router.use(requireRole('admin')); // edge management is admin-only

router.get('/', (req, res) => res.json({ success: true, data: svc.listPaths() }));

// POST /api/paths  { source, destination, distance, accessLevel }  -> Graph.addEdge()
router.post('/', handle((req, res) => {
  const e = svc.createPath(req.body);
  res.status(201).json({ success: true, data: e, message: `Edge ${e.source}–${e.destination} added with addEdge().` });
}));

// PATCH /api/paths/:id  { distance?, status?: 'open'|'closed', accessLevel? }
router.patch('/:id', handle((req, res) => {
  res.json({ success: true, data: svc.updatePath(Number(req.params.id), req.body) });
}));

router.delete('/:id', handle((req, res) => {
  const e = svc.deletePath(Number(req.params.id));
  res.json({ success: true, data: e, message: `Edge ${e.source}–${e.destination} removed with removeEdge().` });
}));

module.exports = router;
