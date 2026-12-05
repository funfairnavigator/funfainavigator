'use strict';
/**
 * SQLite connection using the database built into Node.js 22 (node:sqlite).
 * No native compilation is needed, so `npm install` works on any Windows laptop.
 * The small wrapper below adds .pragma() and .transaction() helpers.
 */
const { DatabaseSync } = require('node:sqlite');
const { DB_FILE } = require('../config');

const raw = new DatabaseSync(DB_FILE);
raw.exec('PRAGMA foreign_keys = ON'); // SQLite does NOT enforce foreign keys unless you turn this on

const db = {
  prepare: (sql) => raw.prepare(sql),
  exec: (sql) => raw.exec(sql),
  pragma: (text) => raw.exec(`PRAGMA ${text}`),
  /** Wraps a function in BEGIN / COMMIT, and ROLLBACK if anything throws (atomic). */
  transaction(fn) {
    return (...args) => {
      raw.exec('BEGIN');
      try {
        const result = fn(...args);
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    };
  },
};

module.exports = { db };
