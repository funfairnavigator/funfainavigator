'use strict';
/** Reads the logged-in user from the session. Visitors have no session user. */
function currentRole(req) {
  return req.session && req.session.user ? req.session.user.role : 'visitor';
}

/** Blocks anyone who is not logged in (401). */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ success: false, message: 'Please log in first.' });
  }
  next();
}

/** Blocks users whose role is not in the list (403). Usage: requireRole('admin') */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ success: false, message: 'Please log in first.' });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission for this action.' });
    }
    next();
  };
}

module.exports = { currentRole, requireAuth, requireRole };
