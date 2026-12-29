// Utilidades de formato réplica del backend real (derivadas del mapeo real-api).
const { getDb } = require('./db');

// Máscara: nombre completo sin recorte ("pepe perez" → "pepe perez").
function maskName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  return parts.join(' ');
}

// Máscara con asteriscos (Bre-B): "Llave Test 2" → "Lla** Tes*"
// (3 primeras letras de cada palabra + asteriscos, conservando mayúsculas/minúsculas).
function maskAsterisk(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 3 ? w : w.slice(0, 3) + '*'.repeat(w.length - 3)))
    .join(' ');
}

// Fecha real: "26 de diciembre de 2026 a las 12:28 a. m." (siempre hora de Bogotá)
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const BOGOTA_TZ = 'America/Bogota';
function bogotaParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: BOGOTA_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const parts = {};
  for (const p of fmt.formatToParts(new Date(date))) parts[p.type] = p.value;
  return parts;
}
function fechaEs(date = new Date()) {
  const p = bogotaParts(date);
  let h = Number(p.hour) % 24; // '24' posible en hour12:false
  const mer = h < 12 ? 'a. m.' : 'p. m.';
  h = h % 12 || 12;
  const hh = String(h).padStart(2, '0');
  const dia = Number(p.day);
  const mes = Number(p.month);
  return `${dia} de ${MESES[mes - 1]} de ${p.year} a las ${hh}:${p.minute} ${mer}`;
}

// Referencia tipo real: "M26428023" (M + 8 dígitos únicos)
function newRef(db) {
  for (;;) {
    const ref = 'M' + String(Math.floor(10000000 + Math.random() * 90000000));
    const exists = db.prepare('SELECT id FROM movements WHERE ref = ?').get(ref);
    if (!exists) return ref;
  }
}

function qrDataFor(ref) {
  return Buffer.from(`signatureDetail:-${ref.slice(1)}`).toString('base64');
}

// Inserta un movimiento con formato real y devuelve la referencia.
function recordMovement(db, userId, type, amountCents, msj, name, extra = {}) {
  const ref = newRef(db);
  db.prepare(
    'INSERT INTO movements (user_id, type, amount_cents, description, counterparty, ref, msj, numero_destino, numero_remitente, key_voucher) VALUES (?,?,?,?,?,?,?,?,?,?)'
  ).run(userId, type, amountCents, extra.description || '', name || '', ref, msj || '', extra.numeroDestino || '', extra.numeroRemitente || '', extra.keyVoucher || '');
  return ref;
}

// Cooldown de 20s entre transacciones (la real responde 429 con ese mensaje)
const COOLDOWN_MS = 20000;
function checkCooldown(db, user, res) {
  if (user.last_transfer_at) {
    const raw = String(user.last_transfer_at);
    const iso = /[zZ]|[+-]\d\d:\d\d$/.test(raw) ? raw : raw + 'Z';
    const elapsed = Date.now() - new Date(iso).getTime();
    if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < COOLDOWN_MS) {
      res.status(429).json({
        success: false,
        detail: 'Debes esperar 20 segundos antes de hacer otra transacción',
      });
      return false;
    }
  }
  return true;
}
function markTransferTime(db, userId) {
  db.prepare("UPDATE users SET last_transfer_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(userId);
}

module.exports = { maskName, maskAsterisk, fechaEs, newRef, qrDataFor, recordMovement, checkCooldown, markTransferTime, getDb };
