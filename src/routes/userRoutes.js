'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../models/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireRole('admin')); // every route below is admin-only

const columns = 'user_id AS id, full_name AS fullName, username, role, account_status AS status, created_at AS createdAt';

router.get('/', (req, res) => {
  res.json({ success: true, data: db.prepare(`SELECT ${columns} FROM users ORDER BY user_id`).all() });
});

router.post('/', (req, res) => {
  const fullName = String(req.body.fullName || '').trim();
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const role = 'admin'; // staff accounts were removed from the application
  if (fullName.length < 2) return res.status(400).json({ success: false, message: 'Full name is required.' });
  if (!/^[A-Za-z0-9_.]{3,20}$/.test(username)) return res.status(400).json({ success: false, message: 'Username must be 3-20 letters, digits, dot or underscore.' });
  if (password.length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) {
    return res.status(409).json({ success: false, message: 'That username is already taken.' });
  }
  const id = db.transaction(() => {
    const info = db.prepare('INSERT INTO users (full_name, username, password_hash, role) VALUES (?,?,?,?)')
      .run(fullName, username, bcrypt.hashSync(password, 10), role);
    db.prepare('INSERT INTO user_settings (user_id) VALUES (?)').run(info.lastInsertRowid);
    return info.lastInsertRowid;
  })();
  res.status(201).json({ success: true, data: db.prepare(`SELECT ${columns} FROM users WHERE user_id = ?`).get(id) });
});

// PATCH /api/users/:id/status  body: { status: 'active' | 'disabled' }
router.patch('/:id/status', (req, res) => {
  const status = req.body.status;
  if (!['active', 'disabled'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid status.' });
  if (Number(req.params.id) === req.session.user.id) {
    return res.status(400).json({ success: false, message: 'You cannot disable your own account.' });
  }
  const info = db.prepare('UPDATE users SET account_status = ? WHERE user_id = ?').run(status, req.params.id);
  if (!info.changes) return res.status(404).json({ success: false, message: 'User not found.' });
  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  if (Number(req.params.id) === req.session.user.id) {
    return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
  }
  try {
    const info = db.prepare('DELETE FROM users WHERE user_id = ?').run(req.params.id);
    if (!info.changes) return res.status(404).json({ success: false, message: 'User not found.' });
    res.json({ success: true });
  } catch (e) { // user already has transactions: keep history, disable instead
    res.status(409).json({ success: false, message: 'This user has transaction history. Disable the account instead.' });
  }
});

module.exports = router;
