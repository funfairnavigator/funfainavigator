'use strict';
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { DB_FILE } = require('../src/config');

// 1. Remove the old database files (this is a RESET)
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
for (const f of [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) {
  if (fs.existsSync(f)) fs.rmSync(f);
}

// 2. Open a fresh DB (must be required AFTER deleting the old file)
const { db } = require('../src/models/db');

// 3. Create tables and insert seed data
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
db.exec(fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8'));

// 4. Demo accounts. Passwords are hashed with bcrypt, never stored as plain text.
const demoUsers = [
  ['System Administrator', 'admin',  'Admin@123', 'admin'],
  ['Aisyah Staff',         'staff1', 'Staff@123', 'staff'],
  ['Daniel Staff',         'staff2', 'Staff@123', 'staff'],
];
const insertUser = db.prepare(
  'INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)'
);
const insertSettings = db.prepare('INSERT INTO user_settings (user_id) VALUES (?)');
db.transaction(() => {
  for (const [name, username, password, role] of demoUsers) {
    const info = insertUser.run(name, username, bcrypt.hashSync(password, 10), role);
    insertSettings.run(info.lastInsertRowid);
  }
})();

const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
console.log('Database created at:', DB_FILE);
console.log(`locations=${count('locations')}, paths=${count('paths')}, items=${count('items')}, ` +
            `stock rows=${count('inventory_stock')}, users=${count('users')}`);
console.log('Demo logins -> admin / Admin@123   |   staff1 / Staff@123');
