'use strict';
const express = require('express');
const { db } = require('../models/db');
const { requireAuth } = require('../middleware/auth');
const { handle, AppError } = require('../middleware/errors');

const router = express.Router();
router.use(requireAuth); // visitors keep their settings in localStorage instead

const AVATARS = ['avatar_1', 'avatar_2', 'avatar_3', 'avatar_4', 'avatar_5', 'avatar_6'];

router.get('/', (req, res) => {
  let s = db.prepare('SELECT * FROM user_settings WHERE user_id=?').get(req.session.user.id);
  if (!s) { db.prepare('INSERT INTO user_settings (user_id) VALUES (?)').run(req.session.user.id); s = db.prepare('SELECT * FROM user_settings WHERE user_id=?').get(req.session.user.id); }
  res.json({ success: true, data: s });
});

// PUT /api/settings  any subset of the columns below
router.put('/', handle((req, res) => {
  const b = req.body;
  const fields = [];
  const args = [];
  const vol = (k) => { if (b[k] === undefined) return; const n = Number(b[k]); if (!(n >= 0 && n <= 1)) throw new AppError(400, `${k} must be between 0 and 1.`); fields.push(`${k}=?`); args.push(n); };
  if (b.selected_avatar !== undefined) { if (!AVATARS.includes(b.selected_avatar)) throw new AppError(400, 'Unknown avatar.'); fields.push('selected_avatar=?'); args.push(b.selected_avatar); }
  ['master_volume', 'music_volume', 'sound_effect_volume', 'footstep_volume'].forEach(vol);
  if (b.theme !== undefined) { if (!['day', 'night'].includes(b.theme)) throw new AppError(400, 'Theme must be day or night.'); fields.push('theme=?'); args.push(b.theme); }
  if (b.animation_speed !== undefined) { const n = Number(b.animation_speed); if (!(n > 0 && n <= 4)) throw new AppError(400, 'Animation speed must be between 0.1 and 4.'); fields.push('animation_speed=?'); args.push(n); }
  for (const k of ['camera_follow', 'reduced_motion']) if (b[k] !== undefined) { fields.push(`${k}=?`); args.push(b[k] ? 1 : 0); }
  if (!fields.length) throw new AppError(400, 'Nothing to update.');
  db.prepare(`UPDATE user_settings SET ${fields.join(', ')} WHERE user_id=?`).run(...args, req.session.user.id);
  res.json({ success: true, data: db.prepare('SELECT * FROM user_settings WHERE user_id=?').get(req.session.user.id) });
}));

module.exports = router;
