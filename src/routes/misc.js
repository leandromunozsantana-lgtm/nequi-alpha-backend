const express = require('express');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');

const router = express.Router();

// API-095 · GET /api/promos/nequi
router.get('/api/promos/nequi', (req, res) => {
  res.json({ promos: [] });
});

// API-096 · GET /api/pricing
router.get('/api/pricing', (req, res) => {
  res.json({ plans: [], offer: null, vip: { price_final: 0 } });
});

// API-093 · GET /api/client/inbox
router.get('/api/client/inbox', requireAuth, (req, res) => {
  res.json({ messages: [] });
});

// API-097 · GET /api/surveys/active
router.get('/api/surveys/active', (req, res) => {
  res.json({ available: false });
});

// API-098 · POST /api/surveys/submit
router.post('/api/surveys/submit', requireAuth, (req, res) => {
  const { numero, answers } = req.body || {};
  if (!/^3\d{9}$/.test(String(numero || ''))) {
    return res.status(422).json({ detail: 'Número inválido' });
  }
  if (!answers || typeof answers !== 'object') {
    return res.status(422).json({ detail: 'Respuestas inválidas' });
  }
  if (String(numero) !== req.user.phone) {
    return res.status(403).json({ detail: 'El número no coincide con tu cuenta' });
  }
  const db = getDb();
  const already = db.prepare('SELECT id FROM survey_answers WHERE user_id = ?').get(req.user.id);
  if (already) return res.status(409).json({ detail: 'Ya respondiste esta encuesta' });
  db.prepare('INSERT INTO survey_answers (user_id, numero, answers_json) VALUES (?,?,?)')
    .run(req.user.id, numero, JSON.stringify(answers));
  res.json({ success: true });
});

// API-042 · GET /v1/shared-app/recharged-count
router.get('/v1/shared-app/recharged-count', requireAuth, (req, res) => {
  res.json({
    success: true,
    recharged_count: 0,
    show_referral_code_button: true,
    referrer_pending_warning: false,
    referrer_phone: null,
    referido_pending_announcement: false,
    referido_phone_pending: null,
  });
});

// API-043 · POST /v1/shared-app/ingresar-referido
router.post('/v1/shared-app/ingresar-referido', requireAuth, (req, res) => {
  const referrerPhone = String((req.body || {}).referrer_phone || '').replace(/\s/g, '');
  if (!/^3\d{9}$/.test(referrerPhone)) {
    return res.status(422).json({ detail: 'Número inválido' });
  }
  const db = getDb();
  const referrer = db.prepare('SELECT id FROM users WHERE phone = ?').get(referrerPhone);
  if (!referrer) return res.status(400).json({ detail: 'El usuario que te invitó no está registrado' });
  if (referrer.id === req.user.id) return res.status(400).json({ detail: 'No puedes referirte a ti mismo' });
  const existing = db.prepare('SELECT id FROM referrals WHERE referred_id = ?').get(req.user.id);
  if (existing) return res.status(409).json({ detail: 'Ya tienes un referido registrado' });
  db.prepare('INSERT INTO referrals (referrer_id, referred_id) VALUES (?,?)').run(referrer.id, req.user.id);
  res.json({ success: true });
});

// API-028 · GET /api/nequi_incoming
router.get('/api/nequi_incoming', requireAuth, (req, res) => {
  res.json({ incoming: [] });
});

// API-025/026/027 · Nequi blocking
router.get('/api/client/nequi-blocking/status', requireAuth, (req, res) => {
  res.json({
    linked: false,
    blocking_subscription_active: false,
    auto_block_enabled: false,
    blocking_remaining_seconds: 0,
  });
});
router.post('/v1/nequi-blocking/confirm', requireAuth, (req, res) => {
  const { code } = req.body || {};
  if (!/^\d{6}$/.test(String(code || ''))) {
    return res.status(400).json({ detail: 'Código inválido' });
  }
  res.json({
    linked: true,
    blocking_subscription_active: true,
    auto_block_enabled: false,
    blocking_remaining_seconds: 0,
  });
});
router.post('/v1/nequi-blocking/toggle', requireAuth, (req, res) => {
  const { enabled } = req.body || {};
  res.json({
    linked: true,
    blocking_subscription_active: true,
    auto_block_enabled: !!enabled,
    blocking_remaining_seconds: 0,
  });
});

// API-041 · GET /api/evento
router.get('/api/evento', (req, res) => {
  res.json({ success: true, evento: null });
});

// API-040 · GET /api/nombres/me
router.get('/api/nombres/me', requireAuth, (req, res) => {
  res.json({ nombres: [] });
});

// API-044-050 legacy contacts (sin v3) — mismo formato que /v1/contacts/saved
router.get('/api/contacts/saved', requireAuth, (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM contacts WHERE user_id = ?').all(req.user.id);
  const toTs = (s) => new Date(s.replace(' ', 'T') + 'Z').getTime();
  res.json({
    success: true,
    message: 'OK',
    victimas: rows.filter((r) => r.kind === 'victima').map((r) => ({ key: r.contact_key, nombre: r.nombre, numero: r.value, timestamp: toTs(r.created_at) })),
    llaves: rows.filter((r) => r.kind === 'llave').map((r) => ({ key: r.contact_key, nombre: r.nombre, llave: r.value, banco: r.banco, timestamp: toTs(r.created_at) })),
  });
});

module.exports = router;
