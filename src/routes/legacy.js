const express = require('express');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');

const router = express.Router();

// XOR + base64 ofuscación replicada del frontend para /api/extract/consultar
const XOR_KEY = [91, 140, 58, 157, 242, 110, 74, 27];
function decodeT3l3(encoded) {
  try {
    const raw = Buffer.from(encoded, 'base64');
    const out = [];
    for (let i = 0; i < raw.length; i++) out.push(raw[i] ^ XOR_KEY[i % XOR_KEY.length]);
    return String.fromCharCode(...out);
  } catch {
    return '';
  }
}

// API-014 · POST /api/extract/consultar
router.post('/api/extract/consultar', requireAuth, (req, res) => {
  const t3l3 = String((req.body || {}).t3l3 || '');
  const phone = decodeT3l3(t3l3);
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user) return res.status(404).json({ mensaje: 'Error al consultar el nombre' });
  res.json({ nombre_completo: user.full_name || user.username || 'Usuario Nequi Alpha' });
});

// API-015 · POST /api/extract/keys/resolve
router.post('/api/extract/keys/resolve', requireAuth, (req, res) => {
  const key = String((req.body || {}).key || '').trim();
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE key_value = ?').get(key);
  if (!user) return res.status(404).json({ detail: 'La llave no existe' });
  res.json({ resolved: true, nombre: user.full_name || user.username, llave: key, banco: 'Bancolombia' });
});

// API-016 · POST /api/extract/banks/validate-account
router.post('/api/extract/banks/validate-account', requireAuth, (req, res) => {
  const { account_number, account_type } = req.body || {};
  const account = String(account_number || '').replace(/\s/g, '');
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE key_value = ? OR phone = ?').get(account, account);
  if (!user) return res.json({ resolved: false, manual_required: true });
  res.json({ resolved: true, nombre_completo: user.full_name || user.username });
});

// API-009 · GET /api/validate-key?llave=
router.get('/api/validate-key', requireAuth, (req, res) => {
  const key = String(req.query.llave || '').trim();
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE key_value = ?').get(key);
  res.json({ valid: !!user, nombre: user ? user.full_name || user.username : null });
});

// API-018/019 · POST /api/nequi y /api/bancolombia (envíos legacy)
function legacySend(type) {
  return (req, res) => {
    const { amount } = req.body || {};
    const amountCents = Math.round(Number(amount) * 100);
    if (req.user.balance_cents < amountCents) {
      return res.status(400).json({ success: false, detail: 'Saldo insuficiente' });
    }
    const db = getDb();
    db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, req.user.id);
    db.prepare('INSERT INTO movements (user_id, type, amount_cents, description, counterparty) VALUES (?,?,?,?,?)')
      .run(req.user.id, type, -amountCents, '', '');
    const updated = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(req.user.id);
    res.json({ success: true, balance_available: updated.balance_cents / 100 });
  };
}
router.post('/api/nequi', requireAuth, legacySend('envio_nequi_legacy'));
router.post('/api/bancolombia', requireAuth, legacySend('envio_bancolombia_legacy'));

// API-020/021 · reserva legacy
router.post('/api/save-saldo-reserva', requireAuth, (req, res) => {
  const amountCents = Math.round(Number((req.body || {}).amount) * 100);
  const db = getDb();
  if (req.user.balance_cents < amountCents) return res.status(400).json({ success: false, detail: 'Saldo insuficiente' });
  db.prepare('UPDATE users SET balance_cents = balance_cents - ?, reserve_cents = reserve_cents + ? WHERE id = ?')
    .run(amountCents, amountCents, req.user.id);
  res.json({ success: true });
});
router.post('/api/retirar-saldo-reserva', requireAuth, (req, res) => {
  const amountCents = Math.round(Number((req.body || {}).amount) * 100);
  const db = getDb();
  if (req.user.reserve_cents < amountCents) return res.status(400).json({ success: false, detail: 'Saldo de reserva insuficiente' });
  db.prepare('UPDATE users SET balance_cents = balance_cents + ?, reserve_cents = reserve_cents - ? WHERE id = ?')
    .run(amountCents, amountCents, req.user.id);
  res.json({ success: true });
});

module.exports = router;
