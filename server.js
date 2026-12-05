'use strict';
const express = require('express');
const session = require('express-session');
const path = require('path');
const { PORT, SESSION_SECRET } = require('./src/config');
const { db } = require('./src/models/db');

// Friendly error if the database has not been created yet
const ready = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='locations'").get();
if (!ready) {
  console.error('Database is empty. Run:  npm run db:init');
  process.exit(1);
}

const app = express();
app.use(express.json());
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 }, // 8 hours
}));

// Protected pages: the server refuses to send them to the wrong role (not just hidden in the UI)
const guardPage = (...roles) => (req, res, next) => {
  const user = req.session.user;
  if (!user) return res.redirect('/login.html');
  if (!roles.includes(user.role)) return res.redirect('/');
  next();
};
const sendPage = (name) => (req, res) => res.sendFile(path.join(__dirname, 'public', name));
for (const page of ['dashboard.html', 'map-builder.html', 'graph-lab.html']) {
  app.get('/' + page, guardPage('admin'), sendPage(page));
}

// Phaser is installed by `npm install` and served from node_modules (works offline after installing).
app.use('/vendor/phaser', express.static(path.join(__dirname, 'node_modules', 'phaser', 'dist')));

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => res.json({ success: true, message: 'FunFair Navigator API is running' }));
app.use('/api/auth', require('./src/routes/authRoutes'));
app.use('/api/graph', require('./src/routes/graphRoutes'));
app.use('/api/locations', require('./src/routes/locationRoutes'));
app.use('/api/dashboard', require('./src/routes/dashboardRoutes'));
app.use('/api/users', require('./src/routes/userRoutes'));
app.use('/api/paths', require('./src/routes/pathRoutes'));
app.use('/api/settings', require('./src/routes/settingsRoutes'));

app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'API route not found' }));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

app.listen(PORT, () => console.log(`FunFair Navigator running at http://localhost:${PORT}`));
