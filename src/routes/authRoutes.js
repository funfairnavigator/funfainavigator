'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../models/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const publicUser = (u) => ({ id: u.user_id, fullName: u.full_name, username: u.username, role: u.role });

// POST /api/auth/login   body: { username, password }  - only administrator accounts can log in
router.post('/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Enter both username and password.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  // Same message for unknown user and wrong password, so attackers learn nothing.
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ success: false, message: 'Incorrect username or password.' });
  }
  if (user.account_status !== 'active') {
    return res.status(403).json({ success: false, message: 'This account is disabled. Contact an administrator.' });
  }
  if (user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Only administrator accounts can log in.' });
  }
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ success: false, message: 'Could not start a session.' });
    req.session.user = publicUser(user);
    res.json({ success: true, data: req.session.user });
  });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

router.get('/me', (req, res) => {
  res.json({ success: true, data: req.session.user || null });
});

module.exports = router;
