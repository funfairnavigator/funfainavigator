'use strict';
require('dotenv').config();
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

module.exports = {
  ROOT,
  PORT: Number(process.env.PORT) || 3000,
  DB_FILE: path.resolve(ROOT, process.env.DB_PATH || 'database/funfair.db'),
  SESSION_SECRET: process.env.SESSION_SECRET || 'dev-only-secret',
};
