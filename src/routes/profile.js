const express = require('express');
const bcrypt = require('bcryptjs');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');

const router = express.Router();

const DEFAULT_FEATURES = {
  sms_on: true,
  sms_credits: 0,
  real_names_on: false,
  nequi_blocking: {
    linked: false,
    blocking_subscription_active: false,
    auto_block_enabled: false,
    blocking_remaining_seconds: 0,
  },
};

function featuresFor(user) {
  return {
    ...DEFAULT_FEATURES,
    sms_on: !!user.sms_on,
    real_names_on: !!user.real_names_on,
  };
}

// API-087 · GET /api/client/user-profile (formato réplica de la real)
router.get('/api/client/user-profile', requireAuth, (req, res) => {
  res.json({
    success: true,
    account_status: 'active',
    account_type: req.user.account_type || 'deposit',
    balance_available: req.user.balance_cents / 100,
    balance_reserve: req.user.reserve_cents / 100,
    has_inbox_notifications: false,
    id: req.user.user_uuid,
    phone_number: req.user.phone,
    real_names_on: !!req.user.real_names_on,
    security_configured: !!req.user.security_question,
    sms_credits: req.user.sms_credits || 0,
    sms_on: !!req.user.sms_on,
    username: req.user.username,
  });
});

// API-078 · GET /v1/profile/features (formato réplica de la real)
router.get('/v1/profile/features', requireAuth, (req, res) => {
  res.json({
    success: true,
    sms_on: !!req.user.sms_on,
    sms_credits: req.user.sms_credits || 0,
    real_names_on: !!req.user.real_names_on,
    real_names_entitled: !!req.user.real_names_on,
    nequi_blocking: {
      success: true,
      linked: false,
      pending_link: false,
      auto_block_enabled: false,
      alpha_phone: req.user.phone,
      blocking_subscription_active: false,
      blocking_remaining_seconds: 0,
      message: 'OK',
    },
  });
});

// API-079 · PUT /v1/profile/sms-on
router.put('/v1/profile/sms-on', requireAuth, (req, res) => {
  const { sms_on } = req.body || {};
  const db = getDb();
  db.prepare('UPDATE users SET sms_on = ? WHERE id = ?').run(sms_on ? 1 : 0, req.user.id);
  res.json({ success: true });
});

// API-081 · PATCH /v1/profile/real-names-on
router.patch('/v1/profile/real-names-on', requireAuth, (req, res) => {
  const { real_names_on } = req.body || {};
  const db = getDb();
  db.prepare('UPDATE users SET real_names_on = ? WHERE id = ?').run(real_names_on ? 1 : 0, req.user.id);
  res.json({ success: true });
});

// API-082 · GET /v1/profile (formato réplica de la real)
router.get('/v1/profile', requireAuth, (req, res) => {
  res.json({
    account_status: 'active',
    account_type: req.user.account_type || 'deposit',
    id: req.user.user_uuid,
    phone_number: req.user.phone,
    real_names_entitled: !!req.user.real_names_on,
    real_names_on: !!req.user.real_names_on,
    security_configured: !!req.user.security_question,
    sms_credits: req.user.sms_credits || 0,
    sms_on: !!req.user.sms_on,
    username: req.user.username,
  });
});

// API-083 · PATCH/PUT /v1/profile/username
function setUsername(req, res) {
  const { username } = req.body || {};
  const value = String(username || '').trim();
  if (!value) return res.status(400).json({ success: false, detail: 'username requerido' });
  const db = getDb();
  const taken = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(value, req.user.id);
  if (taken) return res.status(400).json({ success: false, detail: 'Ese usuario ya existe' });
  db.prepare('UPDATE users SET username = ? WHERE id = ?').run(value, req.user.id);
  res.json({ username: value, success: true });
}
router.put('/v1/profile/username', requireAuth, setUsername);
router.patch('/v1/profile/username', requireAuth, setUsername);

// API-085 · PATCH /v1/profile/account-type
router.patch('/v1/profile/account-type', requireAuth, (req, res) => {
  const { account_type } = req.body || {};
  if (!account_type) return res.status(400).json({ success: false, detail: 'account_type requerido' });
  const db = getDb();
  db.prepare('UPDATE users SET account_type = ? WHERE id = ?').run(String(account_type), req.user.id);
  res.json({ success: true });
});

// API-086 · PATCH /v1/profile/fcm-token
router.patch('/v1/profile/fcm-token', requireAuth, (req, res) => {
  res.json({ success: true });
});

// API-034 · POST /api/security-question
router.post('/api/security-question', requireAuth, (req, res) => {
  const { security_question, security_answer } = req.body || {};
  if (!security_question || !security_answer) {
    return res.status(400).json({ success: false, detail: 'Faltan datos' });
  }
  const db = getDb();
  db.prepare('UPDATE users SET security_question = ?, security_answer_hash = ? WHERE id = ?')
    .run(String(security_question), bcrypt.hashSync(String(security_answer).toLowerCase(), 8), req.user.id);
  res.json({ success: true });
});

module.exports = router;
