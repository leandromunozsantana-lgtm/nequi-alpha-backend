const express = require('express');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');

const router = express.Router();

// Endpoints de recargas (réplica de api.darklivery.com).
// Patrón: POST con query params, Authorization: Bearer, respuesta con estado
// de transacción: PENDING → polling con /nequi/transaccion/:id; APPROVED → éxito.

function createRecharge(type) {
  return (req, res) => {
    const q = req.query;
    const usuarioNumero = String(q.usuario_numero || '').replace(/\s/g, '');
    const valor = q.valor ? Number(q.valor) : null;
    if (!/^3\d{9}$/.test(usuarioNumero)) {
      return res.status(422).json({ detail: 'Número inválido' });
    }
    if (valor != null && (!Number.isFinite(valor) || valor <= 0)) {
      return res.status(422).json({ detail: 'Valor inválido' });
    }
    const db = getDb();
    const transactionId = `TX-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
    db.prepare(
      'INSERT INTO recharges (transaction_id, user_id, type, usuario_numero, valor, promo_id, estado) VALUES (?,?,?,?,?,?,?)'
    ).run(transactionId, req.user ? req.user.id : null, type, usuarioNumero, valor, q.promo_id || null, 'APPROVED');
    res.json({
      transaccion_id: transactionId,
      estado: 'APPROVED',
      status_message: 'Transacción aprobada',
      usuario_numero: usuarioNumero,
      valor,
      tipo: type,
    });
  };
}

// Efectivo: devuelve intención de pago (el frontend espera efectivo_listo)
function createRechargeCash(type) {
  const handler = createRecharge(type);
  return (req, res) => {
    handler(req, res, () => {});
    // Reusar lógica: generamos intención de pago además del estado
  };
}

router.get('/nequi/me', requireAuth, (req, res) => {
  res.json({
    numero_cel: req.user.phone,
    nombre: req.user.full_name || req.user.username,
    estado: 'ACTIVE',
  });
});

router.get('/nequi/planes', (req, res) => {
  res.json({ planes: [] });
});

router.post('/nequi/recargar', createRecharge('recarga'));
router.post('/nequi/pagar-paquete', createRecharge('paquete'));
router.post('/nequi/pagar-vip', createRecharge('vip'));
router.post('/nequi/pagar-vip-qr', createRecharge('vip_qr'));
router.post('/nequi/recargar-qr', createRecharge('recarga_qr'));
router.post('/nequi/pagar-vip-efectivo', createRecharge('vip_efectivo'));
router.post('/nequi/recargar-efectivo', createRecharge('recarga_efectivo'));
router.post('/nequi/pagar-paquete-efectivo', createRecharge('paquete_efectivo'));

router.get('/nequi/transaccion/:id', (req, res) => {
  const db = getDb();
  const tx = db.prepare('SELECT * FROM recharges WHERE transaction_id = ?').get(req.params.id);
  if (!tx) return res.status(404).json({ detail: 'Transacción no encontrada' });
  res.json({
    transaccion_id: tx.transaction_id,
    estado: tx.estado,
    status_message: tx.status_message || 'Transacción aprobada',
    valor: tx.valor,
    usuario_numero: tx.usuario_numero,
  });
});

module.exports = router;
