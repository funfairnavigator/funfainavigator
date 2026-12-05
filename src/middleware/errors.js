'use strict';
/** Error with an HTTP status, thrown by services and routes. */
class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// GraphError codes -> HTTP status codes
const CODE_STATUS = {
  VERTEX_NOT_FOUND: 404, EDGE_NOT_FOUND: 404,
  DUPLICATE_VERTEX: 409, DUPLICATE_EDGE: 409, HAS_INVENTORY: 409, HAS_HISTORY: 409,
  INVALID_VERTEX: 400, INVALID_EDGE: 400, INVALID_WEIGHT: 400, SELF_LOOP: 400,
};

/** Wraps a route handler so thrown errors become consistent JSON responses. */
const handle = (fn) => (req, res, next) => {
  try {
    const out = fn(req, res, next);
    if (out && typeof out.catch === 'function') out.catch((err) => sendError(res, err));
  } catch (err) { sendError(res, err); }
};

function sendError(res, err) {
  if (err instanceof AppError) return res.status(err.status).json({ success: false, message: err.message });
  if (err && err.name === 'GraphError') {
    return res.status(CODE_STATUS[err.code] || 400).json({ success: false, code: err.code, message: err.message });
  }
  if (err && /constraint/i.test(String(err.message))) {
    return res.status(409).json({ success: false, message: 'That change breaks a database rule (for example a duplicate or a value that is still in use).' });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Internal server error' });
}

module.exports = { AppError, handle, sendError };
