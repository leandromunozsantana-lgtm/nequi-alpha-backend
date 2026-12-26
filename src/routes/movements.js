const express = require('express');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');
const { fechaEs, maskAsterisk, recordMovement } = require('../real-format');

const router = express.Router();

// Formato de lista réplica de la real:
// {success, message:"OK", movements:[{id:"M26428023", amount:"250", date_ms,
//  mvalue:"M26428023", MVALUE:"M26428023", name, qr_data, type, ...}]}
// Real (mapeada): KEY_BREB/QR_BREB añaden banco, keyVoucher, isQrBreB, isQrPayment,
// iskeybreb; QR_VOUCH añade qr_voucher_not_key:true.
function serializeListItem(m) {
  const ref = m.ref || `M${m.id}`;
  const toMs = (s) => new Date(String(s).replace(' ', 'T') + 'Z').getTime();
  const s = String(m.type || '').toUpperCase();
  const isKeyBreb = s === 'KEY_BREB';
  const isQrBreb = s === 'QR_BREB';
  const isQrVouch = s === 'QR_VOUCH';
  const item = {
    id: ref,
    amount: String(Math.abs(m.amount_cents) / 100),
    date_ms: toMs(m.created_at),
    mvalue: ref,
    MVALUE: ref,
    name: m.counterparty || '',
    qr_data: Buffer.from(`signatureDetail:-${ref.slice(1)}`).toString('base64'),
    type: s,
  };
  if (isKeyBreb || isQrBreb) {
    item.banco = 'Bancolombia';
    item.isQrBreB = isQrBreb;
    item.isQrPayment = isQrBreb;
    item.iskeybreb = isKeyBreb;
    item.keyVoucher = m.key_voucher || '';
  } else if (isQrVouch) {
    item.isQrPayment = false;
    item.iskeybreb = false;
    item.qr_voucher_not_key = true;
  } else {
    item.isQrPayment = false;
    item.iskeybreb = false;
  }
  return item;
}

// Detalle réplica de la real (v1/movements/M26428023)
function serializeDetail(m) {
  const item = serializeListItem(m);
  const incoming = m.amount_cents > 0;
  const s = String(m.type || '').toUpperCase();
  const isQrVouch = s === 'QR_VOUCH';
  const isBreb = s === 'KEY_BREB' || s === 'QR_BREB';
  const detail = {
    ...item,
    success: true,
    message: 'Movimiento encontrado correctamente',
    date: fechaEs(new Date(item.date_ms)),
    isQrBreB: s === 'QR_BREB',
    mensaje: m.msj || '',
    msj: m.msj || '',
    numeronequi: incoming ? '' : (isBreb || isQrVouch ? '' : (m.numero_destino || '')),
    numeroremitente: m.numero_remitente || '',
    recipient: s === 'INCOMING' ? (m.counterparty || '') : incoming ? m.numero_destino || '' : (m.counterparty || ''),
    sender: formatPhone(m.numero_remitente || ''),
    type_formatted: typeFormatted(m.type),
  };
  // Real: el detalle no incluye id ni date_ms (solo mvalue/MVALUE).
  delete detail.id;
  delete detail.date_ms;
  if (isBreb) detail.recipient_formatted = maskAsterisk(m.counterparty || '');
  if (isQrVouch) {
    detail.texto = 'Disponible';
    detail.title = 'Pago realizado';
  }
  return detail;
}

function formatPhone(p) {
  const d = String(p || '').replace(/\s/g, '');
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
}

function typeFormatted(t) {
  const s = String(t || '').toUpperCase();
  if (s === 'QR_VOUCH') return 'Pago realizado';
  if (s === 'KEY_BREB' || s === 'QR_BREB') return 'Envío realizado';
  if (s === 'INCOMING') return 'Envío recibido';
  if (s.includes('RECEPCION')) return 'Recibido';
  if (s.includes('BANCOLOMBIA')) return 'Envío Bancolombia';
  if (s.includes('ALPHA')) return 'Envío Bancolombia Alpha';
  if (s.includes('RECARGA')) return 'Recarga';
  return 'Envío realizado';
}

// API-071 · GET /v1/movements?limit=N
router.get('/v1/movements', requireAuth, (req, res) => {
  const limit = req.query.limit ? Math.min(parseInt(req.query.limit, 10) || 50, 200) : 50;
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM movements WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(req.user.id, limit);
  res.json({ success: true, message: 'OK', movements: rows.map(serializeListItem) });
});

// API-029 · POST /v1/movements/incoming — "Pedir plata" (incomingMovementV3).
// Real: {nombre, amount, msj} -> {"success":true}; NO crea movimiento.
// Validaciones: nombre requerido -> 400 {"detail":"nombre requerido","success":false};
// amount>0 -> 400 {"detail":"El monto debe ser mayor a cero","success":false}.
router.post('/v1/movements/incoming', requireAuth, (req, res) => {
  const { nombre, amount } = req.body || {};
  if (!nombre || !String(nombre).trim()) {
    return res.status(400).json({ detail: 'nombre requerido', success: false });
  }
  if (!(Number(amount) > 0)) {
    return res.status(400).json({ detail: 'El monto debe ser mayor a cero', success: false });
  }
  // Real: crea un movimiento de entrada type INCOMING (nombre y msj tal cual,
  // sin afectar saldo, sin numeroremitente).
  const db = getDb();
  recordMovement(db, req.user.id, 'INCOMING', Math.round(Number(amount) * 100), req.body.msj || '', String(nombre).trim());
  res.json({ success: true });
});

// API-073/074 · GET|PATCH|DELETE /v1/movements/:id  (API-075/076 · /api/movements/:id)
// El update del frontend envía PATCH con {name}
router
  .route('/:base(v1|api)/movements/:movementId')
  .all(requireAuth)
  .get((req, res) => {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM movements WHERE (ref = ? OR id = ?) AND user_id = ?')
      .get(req.params.movementId, Number(req.params.movementId) || -1, req.user.id);
    if (!row) {
      return res.status(404).json({
        success: false,
        message: `No se encontró el movimiento con ID/mvalue: ${req.params.movementId}`,
      });
    }
    res.json(serializeDetail(row));
  })
  .patch((req, res) => {
    const db = getDb();
    const { name } = req.body || {};
    const info = db
      .prepare('UPDATE movements SET counterparty = ? WHERE (ref = ? OR id = ?) AND user_id = ?')
      .run(String(name ?? ''), req.params.movementId, Number(req.params.movementId) || -1, req.user.id);
    if (info.changes === 0) return res.status(404).json({ success: false, detail: 'Movimiento no encontrado' });
    res.json({ success: true, message: 'OK' });
  })
  .put((req, res) => {
    const db = getDb();
    const { name } = req.body || {};
    const info = db
      .prepare('UPDATE movements SET counterparty = ? WHERE (ref = ? OR id = ?) AND user_id = ?')
      .run(String(name ?? ''), req.params.movementId, Number(req.params.movementId) || -1, req.user.id);
    if (info.changes === 0) return res.status(404).json({ success: false, detail: 'Movimiento no encontrado' });
    res.json({ success: true, message: 'OK' });
  })
  .delete((req, res) => {
    const db = getDb();
    db.prepare('DELETE FROM movements WHERE (ref = ? OR id = ?) AND user_id = ?')
      .run(req.params.movementId, Number(req.params.movementId) || -1, req.user.id);
    res.json({ success: true, message: 'OK' });
  });

module.exports = router;
