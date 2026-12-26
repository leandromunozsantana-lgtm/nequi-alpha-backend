const jwt = require('jsonwebtoken');
const { getDb } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'nequi-alpha-local-secret';
const APP_VERSION = '3.0.0';

function signToken(user) {
  return jwt.sign(
    { sub: user.id, phone: user.phone, platform: 'web' },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

// Middleware: exige Authorization: Bearer <jwt> válido
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ success: false, error: 'Sin sesión' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (!user) return res.status(401).json({ success: false, error: 'Sin sesión' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ success: false, error: 'Sesión expirada' });
  }
}

// Headers de plataforma que el frontend envía
function platformHeaders(req, res, next) {
  req.platform = {
    appVersion: req.headers['app-version'] || APP_VERSION,
    deviceId: req.headers['device-id'] || req.headers['device_id'] || '',
    platform: req.headers['platform'] || 'web',
  };
  next();
}

module.exports = { signToken, requireAuth, platformHeaders, APP_VERSION };
