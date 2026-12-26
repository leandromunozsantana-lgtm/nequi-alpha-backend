const crypto = require('crypto');
const express = require('express');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');
const { maskName, maskAsterisk, fechaEs, recordMovement, checkCooldown, markTransferTime, qrDataFor } = require('../real-format');

const router = express.Router();

// API-061 · POST /v1/transfers/nequi — contrato réplica de la real.
// Funciona aunque el número destino no esté registrado (la real lo permite).
router.post('/v1/transfers/nequi', requireAuth, (req, res) => {
  const { amount, numeronequi, recipient, msj = '' } = req.body || {};
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ success: false, detail: 'Monto inválido' });
  }
  const db = getDb();
  if (!checkCooldown(db, req.user, res)) return;

  const destino = String(numeronequi || '').replace(/\s/g, '');
  if (!/^3\d{9}$/.test(destino)) {
    return res.status(400).json({ success: false, detail: 'El número no es válido' });
  }
  if (destino === req.user.phone) {
    return res.status(400).json({ success: false, detail: 'No puedes enviarte plata a ti mismo' });
  }
  if (req.user.balance_cents < amountCents) {
    return res.status(400).json({ success: false, detail: 'No tienes suficiente saldo visible' });
  }

  const target = db.prepare('SELECT * FROM users WHERE phone = ?').get(destino);
  const recipientName = recipient || (target && (target.full_name || target.username)) || destino;
  const masked = maskName(recipientName);

  db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, req.user.id);
  if (target) {
    db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, target.id);
    recordMovement(db, target.id, 'NEQUI', amountCents, msj, maskName(req.user.full_name || req.user.phone), {
      numeroDestino: destino,
      numeroRemitente: req.user.phone,
    });
  }
  const ref = recordMovement(db, req.user.id, 'NEQUI', -amountCents, msj, masked, {
    numeroDestino: destino,
    numeroRemitente: req.user.phone,
  });
  markTransferTime(db, req.user.id);

  const updated = db.prepare('SELECT balance_cents, reserve_cents FROM users WHERE id = ?').get(req.user.id);
  res.json({
    amount: Number(amount),
    balance_available: updated.balance_cents / 100,
    balance_reserve: updated.reserve_cents / 100,
    blocking: { enabled: false, scheduled: false },
    fecha: fechaEs(),
    mensaje: msj,
    numeronequi: destino,
    numeroremitente: req.user.phone,
    qr_data: qrDataFor(ref),
    recipient: recipientName,
    recipient_formatted: masked,
    refer: ref,
    sms: { remaining: req.user.sms_credits || 0, sent: false, skip_reason: 'sin créditos sms' },
    success: true,
    texto: 'Disponible',
  });
});

// API-062/063 · POST /v1/transfers/breb y /v1/transfers/qr-breb (+ /api/keybreb,
// /api/qrkeybreb). Respuesta real mapeada: sin balance_reserve ni texto; incluye
// isQrBreB, iskeybreb, keyVoucher, sender eco y recipient_formatted con asteriscos.
// Real: breb → iskeybreb:true,isQrBreB:false · qr-breb → iskeybreb:false,isQrBreB:true.
function brebHandler(isQr, isKey) {
  return (req, res) => {
    const { amount, recipient, keyVoucher, banco = 'Bancolombia', sender = '', msj = '' } = req.body || {};
    const amountCents = Math.round(Number(amount) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      return res.status(400).json({ success: false, detail: 'El monto debe ser mayor a cero' });
    }
    if (!keyVoucher) return res.status(400).json({ success: false, detail: 'La llave es requerida' });
    if (!recipient) return res.status(400).json({ success: false, detail: 'El nombre del destinatario es requerido' });
    const db = getDb();
    if (!checkCooldown(db, req.user, res)) return;
    if (req.user.balance_cents < amountCents) {
      return res.status(400).json({ success: false, detail: 'No tienes suficiente saldo visible' });
    }
    db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, req.user.id);
    // Real: guarda el nombre completo; la máscara solo va en recipient_formatted.
    const ref = recordMovement(db, req.user.id, isQr ? 'QR_BREB' : 'KEY_BREB', -amountCents, msj, recipient || '', {
      numeroRemitente: req.user.phone,
      keyVoucher,
    });
    markTransferTime(db, req.user.id);
    const updated = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(req.user.id);
    res.json({
      amount: Number(amount),
      balance_available: updated.balance_cents / 100,
      banco,
      fecha: fechaEs(),
      isQrBreB: Boolean(isQr),
      iskeybreb: Boolean(isKey),
      keyVoucher: keyVoucher || '',
      mensaje: msj,
      msj,
      qr_data: qrDataFor(ref),
      recipient: recipient || '',
      recipient_formatted: maskAsterisk(recipient),
      refer: ref,
      sender: sender || req.user.phone,
      sms: { remaining: req.user.sms_credits || 0, sent: false, skip_reason: 'sin créditos sms' },
      success: true,
    });
  };
}
router.post('/v1/transfers/breb', requireAuth, brebHandler(false, true));
router.post('/v1/transfers/qr-breb', requireAuth, brebHandler(true, false));
router.post('/api/keybreb', requireAuth, brebHandler(false, true));
router.post('/api/qrkeybreb', requireAuth, brebHandler(true, false));

// API-030/065 · POST /api/qr_vouch y /v1/transfers/qr-vouch — pago en QR de comercio.
// Real mapeada: {amount, recipient} → {amount, balance_available, fecha, qr_data,
// recipient, refer, success, texto:"Disponible", title:"Pago realizado", type:"qr_vouch"}.
function qrVouchHandler() {
  return (req, res) => {
    const { amount, recipient } = req.body || {};
    const amountCents = Math.round(Number(amount) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      return res.status(400).json({ success: false, detail: 'El monto debe ser mayor a cero' });
    }
    if (!recipient) return res.status(400).json({ success: false, detail: 'El nombre del comercio es requerido' });
    const db = getDb();
    if (!checkCooldown(db, req.user, res)) return;
    if (req.user.balance_cents < amountCents) {
      return res.status(400).json({ success: false, detail: 'No tienes suficiente saldo visible' });
    }
    db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, req.user.id);
    const ref = recordMovement(db, req.user.id, 'QR_VOUCH', -amountCents, '', recipient || '', {
      numeroRemitente: req.user.phone,
    });
    markTransferTime(db, req.user.id);
    const updated = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(req.user.id);
    res.json({
      amount: Number(amount),
      balance_available: updated.balance_cents / 100,
      fecha: fechaEs(),
      qr_data: qrDataFor(ref),
      recipient: recipient || '',
      refer: ref,
      success: true,
      texto: 'Disponible',
      title: 'Pago realizado',
      type: 'qr_vouch',
    });
  };
}
router.post('/api/qr_vouch', requireAuth, qrVouchHandler());
router.post('/v1/transfers/qr-vouch', requireAuth, qrVouchHandler());

// API-066 · POST /v1/qr/process — procesa el contenido escaneado del QR.
// Real mapeada con EMVCo real:
//  EMV "000201..." → {bank:"NEQUI", is_breb_key:false, is_personal:true, key:"",
//    merchant_id:"QR-"+sha256(merchant_name)[0..8], merchant_name: tag 59,
//    nequi_number: tag 62 → sub-tag 02}
//  llave de usuario registrada → is_breb_key:true, key, is_personal:true
//  resto → {bank:"UNKNOWN", is_breb_key:false, is_personal:false, key:"",
//    merchant_id:"", merchant_name:"", nequi_number:null}
function parseTlv(str) {
  const out = [];
  let i = 0;
  while (i + 4 <= str.length) {
    const tag = str.slice(i, i + 2);
    const len = parseInt(str.slice(i + 2, i + 4), 10);
    i += 4;
    if (!Number.isFinite(len) || i + len > str.length) break;
    out.push({ tag, value: str.slice(i, i + len) });
    i += len;
  }
  return out;
}
function findTag(tlvs, tag) {
  const hit = tlvs.find((t) => t.tag === tag);
  return hit ? hit.value : '';
}
function parseEmvQr(content) {
  const top = parseTlv(content);
  const merchantName = findTag(top, '59');
  if (!merchantName) return null;
  const merchantId = 'QR-' + crypto.createHash('sha256').update(merchantName).digest('hex').slice(0, 8);
  const t62 = parseTlv(findTag(top, '62'));
  const nequiNumber = findTag(t62, '02') || null;
  const t92 = parseTlv(findTag(top, '92'));
  const domain = findTag(t92, '00');
  const pointOfInitiation = findTag(t92, '01');
  const bank = domain === 'co.com.nequi' ? 'NEQUI' : 'UNKNOWN';
  const isPersonal = bank === 'NEQUI' && pointOfInitiation.includes('P2P');
  return {
    bank,
    is_breb_key: false,
    is_personal: isPersonal,
    key: '',
    merchant_id: merchantId,
    merchant_name: merchantName,
    nequi_number: nequiNumber,
  };
}
router.post('/v1/qr/process', requireAuth, (req, res) => {
  const content = String((req.body || {}).qr_content || '').trim();
  const empty = {
    bank: 'UNKNOWN', is_breb_key: false, is_personal: false,
    key: '', merchant_id: '', merchant_name: '', nequi_number: null,
  };
  if (!content) return res.json(empty);
  if (/^\d{4}/.test(content)) {
    const parsed = parseEmvQr(content);
    if (parsed) return res.json(parsed);
    return res.json(empty);
  }
  // Llave Bre-B escaneada (con o sin @)
  const db = getDb();
  const candidate = content.replace(/^@/, '');
  const user = db.prepare('SELECT * FROM users WHERE key_value = ? OR key_value = ?').get(content, candidate);
  if (user) {
    return res.json({
      bank: 'NEQUI',
      is_breb_key: true,
      is_personal: true,
      key: user.key_value,
      merchant_id: '',
      merchant_name: user.full_name || user.username || '',
      nequi_number: user.phone,
    });
  }
  res.json(empty);
});

// API-064 · POST /v1/transfers/bancolombia
// Respuesta real mapeada: {accountNumber, accountType, amount, balance_available,
// banco:"Bancolombia", fecha, qr_data, recipient, refer, success, texto:"Disponible"}
router.post('/v1/transfers/bancolombia', requireAuth, (req, res) => {
  const { amount, recipient, accountNumber, accountType } = req.body || {};
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ success: false, detail: 'Monto inválido' });
  }
  const db = getDb();
  if (!checkCooldown(db, req.user, res)) return;
  if (req.user.balance_cents < amountCents) {
    return res.status(400).json({ success: false, detail: 'No tienes suficiente saldo visible' });
  }
  db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, req.user.id);
  const ref = recordMovement(db, req.user.id, 'BANCOLOMBIA', -amountCents, '', recipient || '', {
    numeroRemitente: req.user.phone,
  });
  markTransferTime(db, req.user.id);
  const updated = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(req.user.id);
  res.json({
    accountNumber: accountNumber || '',
    accountType: accountType || '',
    amount: Number(amount),
    balance_available: updated.balance_cents / 100,
    banco: 'Bancolombia',
    fecha: fechaEs(),
    qr_data: qrDataFor(ref),
    recipient: recipient || '',
    refer: ref,
    success: true,
    texto: 'Disponible',
  });
});

// API-077 · PUT /v1/favorites/sync
router.put('/v1/favorites/sync', requireAuth, (req, res) => {
  const { items } = req.body || {};
  if (!Array.isArray(items)) return res.status(400).json({ success: false, error: 'items inválido' });
  res.json({ success: true });
});

module.exports = router;
