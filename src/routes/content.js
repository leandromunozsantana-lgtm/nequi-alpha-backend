const express = require('express');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');

const router = express.Router();

// API-066 · POST /v1/qr/process
router.post('/v1/qr/process', requireAuth, (req, res) => {
  const qr = String((req.body || {}).qr_content || '').trim();
  if (!qr) return res.status(400).json({ detail: 'No pudimos procesar el QR' });
  const db = getDb();
  // El contenido del QR puede ser una llave Bre-B, un número Nequi o un comercio
  const byKey = db.prepare('SELECT * FROM users WHERE key_value = ?').get(qr);
  if (byKey) {
    return res.json({
      key: qr,
      is_breb_key: true,
      is_personal: true,
      merchant_name: byKey.full_name || byKey.username || '',
      nequi_number: null,
    });
  }
  const byPhone = db.prepare('SELECT * FROM users WHERE phone = ?').get(qr);
  if (byPhone) {
    return res.json({
      key: null,
      is_breb_key: false,
      is_personal: true,
      merchant_name: byPhone.full_name || byPhone.username || '',
      nequi_number: byPhone.phone,
    });
  }
  // QR de comercio: formato "merchant|amount" u otros
  const [merchant] = qr.split('|');
  return res.json({
    key: qr,
    is_breb_key: false,
    is_personal: false,
    merchant_name: merchant || qr,
    nequi_number: null,
  });
});

// Lista de accesos directos — réplica de la real (imágenes públicas de la real)
const SHORTCUT_ITEMS = [
  { id: 'mi_negocio', item: 'mi_negocio', pos: 1, name: 'App Nequi Negocios', url_image: 'https://api.nequialpha.com/media/items/negocio.svg', url: 'https://app.nequialpha.com' },
  { id: 'tigo', item: 'tigo', pos: 2, name: 'Tigo', url_image: 'https://api.nequialpha.com/media/items/logo-tigo.svg', url: 'https://app.nequialpha.com' },
  { id: 'vZAkrMO9onmeVRLxiaZC', item: 'vZAkrMO9onmeVRLxiaZC', pos: 3, name: 'Claro', url_image: 'https://api.nequialpha.com/media/items/Claro.png', url: 'https://app.nequialpha.com' },
  { id: 'tienda_virtual', item: 'tienda_virtual', pos: 4, name: 'Tienda \nvirtual', url_image: 'https://api.nequialpha.com/media/items/Tienda_virtual.png', url: 'https://app.nequialpha.com' },
  { id: 'bre-b', item: 'bre-b', pos: 5, name: 'Bre-B', url_image: 'https://api.nequialpha.com/media/items/logo-bre-b.svg', url: 'https://app.nequialpha.com' },
  { id: 'credits', item: 'credits', pos: 6, name: 'Creditos', url_image: 'https://api.nequialpha.com/media/items/credits.svg', url: 'https://app.nequialpha.com' },
];

// Favoritos: mismo catálogo, otro orden (para que no espeje a Sugeridos)
const FAVORITE_ITEMS = [
  SHORTCUT_ITEMS[1], // tigo
  SHORTCUT_ITEMS[4], // bre-b
  SHORTCUT_ITEMS[0], // mi_negocio
  SHORTCUT_ITEMS[2], // claro
  SHORTCUT_ITEMS[5], // credits
  SHORTCUT_ITEMS[3], // tienda_virtual
].map((it, i) => ({ ...it, pos: i + 1 }));

// API-089 · GET /v1/content/home-sugeridos (formato réplica de la real)
router.get('/v1/content/home-sugeridos', requireAuth, (req, res) => {
  res.json({ success: true, sugeridos: SHORTCUT_ITEMS });
});

// API-090 · GET /api/client/favorites (formato réplica de la real)
router.get('/api/client/favorites', requireAuth, (req, res) => {
  res.json({ success: true, favoritos: FAVORITE_ITEMS });
});

// API-091 · GET /api/client/items-catalog (formato réplica de la real)
router.get('/api/client/items-catalog', requireAuth, (req, res) => {
  res.json({ success: true, message: 'OK', items: SHORTCUT_ITEMS });
});

// API-092 · GET /api/client/app-config (formato réplica de la real)
router.get('/api/client/app-config', requireAuth, (req, res) => {
  res.json({ success: true, message: 'OK', config: { transfer_saldo_alpha_enabled: true } });
});

// API-094 · GET /api/client/home-bootstrap (formato réplica de la real)
router.get('/api/client/home-bootstrap', requireAuth, (req, res) => {
  res.json({
    success: true,
    message: 'OK',
    profile: {
      username: req.user.username,
      phone_number: req.user.phone,
      balance_available: req.user.balance_cents / 100,
      balance_reserve: req.user.reserve_cents / 100,
      account_type: req.user.account_type || 'deposit',
    },
    sugeridos: SHORTCUT_ITEMS,
    favoritos: FAVORITE_ITEMS,
    banners: [],
  });
});

// API-033 · GET /api/security-config
router.get('/api/security-config', requireAuth, (req, res) => {
  res.json({ success: true, configured: !!req.user.security_question });
});

// API-031 · GET /api/stats/users
router.get('/api/stats/users', (req, res) => {
  const db = getDb();
  const n = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  res.json({ success: true, total_users: n, downloads: n });
});

// API-032 · GET /api/download/app
router.get('/api/download/app', (req, res) => {
  res.json({ url: 'https://nequi.com/recharges', version: '3.0.0' });
});

module.exports = router;
