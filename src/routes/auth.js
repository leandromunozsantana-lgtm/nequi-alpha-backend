const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db');
const { signToken, APP_VERSION } = require('../auth');

const router = express.Router();

function platformHeaders(req) {
  return {
    deviceId: req.headers['x-device-id'] || '',
    platform: req.headers['x-platform'] || 'web',
    appVersion: req.headers['x-app-version'] || APP_VERSION,
  };
}

// API-001 · POST /v1/auth/validate-phone
// Réplica de la real: {exists:true, message:"Usuario encontrado"}
router.post('/v1/auth/validate-phone', (req, res) => {
  const { phone_number } = req.body || {};
  const digits = String(phone_number || '').replace(/\s/g, '');
  if (digits.length !== 10 || !digits.startsWith('3')) {
    return res.status(400).json({ exists: false, message: 'Número inválido' });
  }
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(digits);
  if (!user) return res.json({ exists: false, message: 'Usuario no encontrado' });
  if (user.suspended_until && new Date(user.suspended_until) > new Date()) {
    return res.status(403).json({
      exists: true,
      status_reason_text: user.status_reason || 'Cuenta suspendida temporalmente',
      suspended_until: user.suspended_until,
    });
  }
  res.json({ exists: true, message: 'Usuario encontrado' });
});

// API-002 · POST /v1/auth/login
// Respuesta réplica de la real: token + datos básicos de la cuenta en una sola llamada.
function loginResponse(user, token) {
  return {
    access_token: token,
    account_type: user.account_type || 'deposit',
    balance_available: user.balance_cents / 100,
    balance_reserve: user.reserve_cents / 100,
    phone_number: user.phone,
    security_configured: !!user.security_question,
    token_type: 'Bearer',
    username: user.username,
  };
}

router.post('/v1/auth/login', (req, res) => {
  const { phone_number, pin } = req.body || {};
  const digits = String(phone_number || '').replace(/\s/g, '');
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(digits);
  if (!user) return res.status(401).json({ detail: 'PIN incorrecto' });
  if (!bcrypt.compareSync(String(pin || ''), user.pin_hash || '')) {
    return res.status(401).json({ detail: 'PIN incorrecto' });
  }
  const deviceId = platformHeaders(req).deviceId;
  if (deviceId) {
    const device = db.prepare('SELECT * FROM devices WHERE user_id = ? AND device_id = ?').get(user.id, deviceId);
    if (!device) {
      // Primer login desde este dispositivo: se autoriza automáticamente
      db.prepare('INSERT INTO devices (user_id, device_id, authorized) VALUES (?,?,1)').run(user.id, deviceId);
    } else if (!device.authorized) {
      db.prepare('UPDATE devices SET authorized = 1 WHERE id = ?').run(device.id);
    }
  }
  const token = signToken(user);
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?,?)').run(token, user.id);
  res.json(loginResponse(user, token));
});

// API-004 · POST /v1/auth/authorize-device
router.post('/v1/auth/authorize-device', (req, res) => {
  const { phone_number, pin, security_answer } = req.body || {};
  const digits = String(phone_number || '').replace(/\s/g, '');
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(digits);
  if (!user) return res.status(401).json({ detail: 'Respuesta incorrecta' });
  if (!bcrypt.compareSync(String(pin || ''), user.pin_hash || '')) {
    return res.status(401).json({ detail: 'Respuesta incorrecta' });
  }
  if (user.security_answer_hash && !bcrypt.compareSync(String(security_answer || '').toLowerCase(), user.security_answer_hash)) {
    return res.status(401).json({ detail: 'Respuesta incorrecta' });
  }
  const deviceId = platformHeaders(req).deviceId;
  if (!deviceId) return res.status(400).json({ detail: 'Falta X-Device-ID' });
  const existing = db.prepare('SELECT * FROM devices WHERE user_id = ? AND device_id = ?').get(user.id, deviceId);
  if (existing) {
    db.prepare('UPDATE devices SET authorized = 1 WHERE id = ?').run(existing.id);
  } else {
    db.prepare('INSERT INTO devices (user_id, device_id, authorized) VALUES (?,?,1)').run(user.id, deviceId);
  }
  res.json({ success: true });
});

// API-010 · POST /api/register-user (credenciales via headers)
router.post('/api/register-user', (req, res) => {
  const deviceId = req.headers['deviceid'] || '';
  const phone = String(req.headers['phone'] || '').replace(/\s/g, '');
  const pin = String(req.headers['clave'] || '');
  const { username } = req.body || {};
  if (phone.length !== 10 || pin.length !== 4) {
    return res.status(400).json({ success: false, detail: 'Datos de registro inválidos' });
  }
  const db = getDb();
  if (db.prepare('SELECT id FROM users WHERE phone = ?').get(phone)) {
    return res.status(400).json({ success: false, detail: 'El número ya está registrado' });
  }
  db.prepare(
    `INSERT INTO users (phone, username, pin_hash, balance_cents, key_value) VALUES (?,?,?,?,?)`
  ).run(phone, String(username || '').trim(), bcrypt.hashSync(pin, 8), 10_000_000_000, `alpha-${phone}`); // $100.000.000
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (deviceId) db.prepare('INSERT INTO devices (user_id, device_id, authorized) VALUES (?,?,1)').run(user.id, deviceId);
  res.json({ success: true });
});

module.exports = router;
