const express = require('express');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');

const router = express.Router();

// API-005 · GET /v1/wallet/balance
router.get('/v1/wallet/balance', requireAuth, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT balance_cents, reserve_cents FROM users WHERE id = ?').get(req.user.id);
  res.json({
    balance_available: row.balance_cents / 100,
    balance_reserve: row.reserve_cents / 100,
    cached_in_redis: true,
  });
});

// API-006 · POST /v1/wallet/transfer-to-reserve
router.post('/v1/wallet/transfer-to-reserve', requireAuth, (req, res) => {
  const amountCents = Math.round(Number((req.body || {}).amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ success: false, detail: 'Monto inválido' });
  }
  const db = getDb();
  if (req.user.balance_cents < amountCents) {
    return res.status(400).json({ success: false, detail: 'Saldo insuficiente' });
  }
  db.prepare('UPDATE users SET balance_cents = balance_cents - ?, reserve_cents = reserve_cents + ? WHERE id = ?')
    .run(amountCents, amountCents, req.user.id);
  const row = db.prepare('SELECT balance_cents, reserve_cents FROM users WHERE id = ?').get(req.user.id);
  res.json({
    success: true,
    balance_available: row.balance_cents / 100,
    balance_reserve: row.reserve_cents / 100,
  });
});

// API-007 · POST /v1/wallet/transfer-from-reserve
router.post('/v1/wallet/transfer-from-reserve', requireAuth, (req, res) => {
  const amountCents = Math.round(Number((req.body || {}).amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ success: false, detail: 'Monto inválido' });
  }
  const db = getDb();
  if (req.user.reserve_cents < amountCents) {
    return res.status(400).json({ success: false, detail: 'Saldo de reserva insuficiente' });
  }
  db.prepare('UPDATE users SET balance_cents = balance_cents + ?, reserve_cents = reserve_cents - ? WHERE id = ?')
    .run(amountCents, amountCents, req.user.id);
  const row = db.prepare('SELECT balance_cents, reserve_cents FROM users WHERE id = ?').get(req.user.id);
  res.json({
    success: true,
    balance_available: row.balance_cents / 100,
    balance_reserve: row.reserve_cents / 100,
  });
});

// API-017 · POST /api/consult_alpha_name
router.post('/api/consult_alpha_name', requireAuth, (req, res) => {
  const phone = String((req.body || {}).phone_number || '').replace(/\s/g, '');
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user) return res.status(404).json({ detail: 'No encontramos un usuario con este número.' });
  res.json({ exists: true, username: user.username || 'Usuario Nequi Alpha', number: user.phone });
});

// API-037 · POST /api/transfer-alpha
router.post('/api/transfer-alpha', requireAuth, (req, res) => {
  const { destination_phone, amount, msj = '' } = req.body || {};
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ success: false, detail: 'Monto inválido' });
  }
  const MIN_TRANSFER_AMOUNT = 10000; // replicado del frontend
  if (amountCents < MIN_TRANSFER_AMOUNT * 100) {
    return res.status(400).json({ success: false, detail: `El monto mínimo es $${MIN_TRANSFER_AMOUNT}` });
  }
  const fee = Math.round(0.1 * amountCents); // 10%
  const total = amountCents + fee;
  if (req.user.balance_cents < total) {
    return res.status(400).json({ success: false, detail: 'Saldo insuficiente' });
  }
  const db = getDb();
  const target = db.prepare('SELECT * FROM users WHERE phone = ?').get(String(destination_phone || '').replace(/\s/g, ''));
  if (!target) return res.status(404).json({ detail: 'No encontramos un usuario con este número.' });
  db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(total, req.user.id);
  db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, target.id);
  db.prepare('INSERT INTO movements (user_id, type, amount_cents, description, counterparty) VALUES (?,?,?,?,?)')
    .run(req.user.id, 'transfer_alpha', -(amountCents + fee), msj || 'descuento transaccion de saldo alpha', target.username || target.phone);
  db.prepare('INSERT INTO movements (user_id, type, amount_cents, description, counterparty) VALUES (?,?,?,?,?)')
    .run(target.id, 'recepcion_alpha', amountCents, msj, req.user.username || req.user.phone);
  const updated = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(req.user.id);
  res.json({
    new_balance: updated.balance_cents / 100,
    refer: `ALPHA-${Date.now()}`,
    sender_name: req.user.full_name || req.user.username,
    sender_phone: req.user.phone,
    recipient_name: target.full_name || target.username,
    recipient_phone: target.phone,
    amount: Number(amount),
    fecha: new Date().toISOString(),
  });
});

// API-038 · POST /api/consult-banco-alpha-user
router.post('/api/consult-banco-alpha-user', requireAuth, (req, res) => {
  const usuario = String((req.body || {}).usuario || '').trim();
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(usuario);
  if (!user) return res.status(404).json({ detail: 'No encontramos un usuario con ese nombre en Bancolombia Alpha.' });
  res.json({ exists: true, usuario: user.username, NumeroCuenta: user.key_value || String(user.id).padStart(10, '0') });
});

// API-039 · POST /api/transfer-banco-alpha
router.post('/api/transfer-banco-alpha', requireAuth, (req, res) => {
  const { usuario_destino, amount } = req.body || {};
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ success: false, detail: 'Monto inválido' });
  }
  const db = getDb();
  const target = db.prepare('SELECT * FROM users WHERE username = ?').get(String(usuario_destino || '').trim());
  if (!target) return res.status(404).json({ detail: 'No encontramos un usuario con ese nombre en Bancolombia Alpha.' });
  const total = amountCents + Math.round(0.1 * amountCents);
  if (req.user.balance_cents < total) {
    return res.status(400).json({ success: false, detail: 'Saldo insuficiente' });
  }
  db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(total, req.user.id);
  db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, target.id);
  db.prepare('INSERT INTO movements (user_id, type, amount_cents, description, counterparty) VALUES (?,?,?,?,?)')
    .run(req.user.id, 'transfer_banco_alpha', -total, 'descuento transaccion de saldo alpha', target.username);
  db.prepare('INSERT INTO movements (user_id, type, amount_cents, description, counterparty) VALUES (?,?,?,?,?)')
    .run(target.id, 'recepcion_banco_alpha', amountCents, '', req.user.username || req.user.phone);
  const updated = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(req.user.id);
  res.json({
    new_balance: updated.balance_cents / 100,
    refer: `BALPHA-${Date.now()}`,
    sender_name: req.user.full_name || req.user.username,
    sender_phone: req.user.phone,
    recipient_usuario: target.username,
    recipient_numero_cuenta: target.key_value,
    amount: Number(amount),
    fecha: new Date().toISOString(),
  });
});

module.exports = router;
