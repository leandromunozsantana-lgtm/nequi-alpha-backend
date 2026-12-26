const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data.sqlite');

let db;

function initDb() {
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT UNIQUE NOT NULL,
      username TEXT,
      full_name TEXT,
      pin_hash TEXT,
      account_type TEXT DEFAULT 'personal',
      real_names_on INTEGER DEFAULT 0,
      sms_on INTEGER DEFAULT 1,
      balance_cents INTEGER DEFAULT 0,
      reserve_cents INTEGER DEFAULT 0,
      key_value TEXT,
      security_question TEXT,
      security_answer_hash TEXT,
      suspended_until TEXT,
      status_reason TEXT,
      user_uuid TEXT,
      sms_credits INTEGER DEFAULT 0,
      refered_by TEXT,
      last_transfer_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      type TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      description TEXT,
      counterparty TEXT,
      ref TEXT,
      msj TEXT,
      numero_destino TEXT,
      numero_remitente TEXT,
      key_voucher TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL,
      nombre TEXT,
      value TEXT,
      banco TEXT,
      contact_key TEXT UNIQUE,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      device_id TEXT,
      authorized INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS recharges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id TEXT UNIQUE NOT NULL,
      user_id INTEGER,
      type TEXT NOT NULL,
      usuario_numero TEXT,
      valor REAL,
      promo_id TEXT,
      estado TEXT DEFAULT 'PENDING',
      status_message TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS survey_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      numero TEXT,
      answers_json TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_id INTEGER NOT NULL REFERENCES users(id),
      referred_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
  // Migraciones para bases creadas con esquemas anteriores (DESPUÉS del CREATE TABLE)
  for (const col of ['user_uuid TEXT', 'sms_credits INTEGER DEFAULT 0', 'refered_by TEXT', 'last_transfer_at TEXT']) {
    try { db.exec(`ALTER TABLE users ADD COLUMN ${col}`); } catch { /* ya existe */ }
  }
  for (const col of ['ref TEXT', 'msj TEXT', 'numero_destino TEXT', 'numero_remitente TEXT', 'key_voucher TEXT']) {
    try { db.exec(`ALTER TABLE movements ADD COLUMN ${col}`); } catch { /* ya existe */ }
  }
  try {
    db.exec("UPDATE movements SET ref = 'M' || id WHERE ref IS NULL");
  } catch { /* sin filas pendientes */ }
  try {
    db.exec("UPDATE movements SET type = 'KEY_BREB' WHERE type = 'BREB'");
  } catch { /* sin filas pendientes */ }
  try {
    db.exec("UPDATE users SET user_uuid = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))) WHERE user_uuid IS NULL");
  } catch { /* sin filas pendientes */ }
  try {
    const missing = db.prepare('SELECT id FROM contacts WHERE contact_key IS NULL').all();
    const fill = db.prepare('UPDATE contacts SET contact_key = ? WHERE id = ?');
    for (const row of missing) fill.run(crypto.randomUUID(), row.id);
  } catch { /* sin filas pendientes */ }
  return db;
}

function getDb() {
  if (!db) initDb();
  return db;
}

module.exports = { initDb, getDb };
