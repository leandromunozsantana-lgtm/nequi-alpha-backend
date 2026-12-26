// Datos de prueba: crea dos usuarios con saldo.
// Uso: node scripts/seed.js
const bcrypt = require('bcryptjs');
const { initDb, getDb } = require('../src/db');

initDb();
const db = getDb();

const users = [
  { phone: '3012345678', username: 'prueba1', full_name: 'Ana Prueba Uno', pin: '1234', balance: 100000, key: 'alpha-3012345678' },
  { phone: '3098765432', username: 'prueba2', full_name: 'Beta Prueba Dos', pin: '1234', balance: 50000, key: 'alpha-3098765432' },
];

const insert = db.prepare(
  `INSERT INTO users (phone, username, full_name, pin_hash, balance_cents, key_value) VALUES (?,?,?,?,?,?)
   ON CONFLICT(phone) DO UPDATE SET pin_hash=excluded.pin_hash, balance_cents=excluded.balance_cents, full_name=excluded.full_name, key_value=excluded.key_value`
);

for (const u of users) {
  insert.run(u.phone, u.username, u.full_name, bcrypt.hashSync(u.pin, 8), u.balance * 100, u.key);
  console.log(`Usuario ${u.phone} (${u.username}) listo · PIN ${u.pin} · saldo $${u.balance}`);
}
