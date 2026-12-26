const express = require('express');
const crypto = require('crypto');
const { requireAuth } = require('../auth');
const { getDb } = require('../db');

const router = express.Router();

function newContactKey() {
  return crypto.randomUUID();
}

function classifyContact(numero) {
  const digits = String(numero).replace(/\D/g, '');
  return digits.length === 10 && digits.startsWith('3') ? 'nequi' : 'bancolombia';
}

// API-051 · GET /v1/contacts/saved
// Formato réplica del backend real: success/message + arrays con key (uuid),
// timestamp (ms epoch). El frontend clasifica victimas por prefijo "3" + 10 dígitos.
router.get('/v1/contacts/saved', requireAuth, (req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM contacts WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id);
  const toTs = (s) => new Date(s.replace(' ', 'T') + 'Z').getTime();
  const victimas = rows
    .filter((r) => r.kind === 'victima')
    .map((r) => ({ key: r.contact_key, nombre: r.nombre, numero: r.value, timestamp: toTs(r.created_at) }));
  const llaves = rows
    .filter((r) => r.kind === 'llave')
    .map((r) => ({ doc_id: r.contact_key, nombre: r.nombre, llave: r.value, banco: r.banco || 'Desconocido', timestamp: toTs(r.created_at) }));
  res.json({ success: true, message: 'OK', victimas, llaves });
});

// API-052 · POST /v1/contacts/victima
router.post('/v1/contacts/victima', requireAuth, (req, res) => {
  const { nombre, numero } = req.body || {};
  if (!nombre || !numero) return res.status(400).json({ success: false, detail: 'nombre y numero requeridos' });
  const db = getDb();
  const key = newContactKey();
  db.prepare('INSERT INTO contacts (user_id, kind, nombre, value, contact_key) VALUES (?,?,?,?,?)')
    .run(req.user.id, 'victima', String(nombre).trim(), String(numero).replace(/\s/g, ''), key);
  res.json({ success: true, message: 'Contacto guardado', key });
});

// API-053 · POST /v1/contacts/victima/update
router.post('/v1/contacts/victima/update', requireAuth, (req, res) => {
  const { contact_key, nombre, numero } = req.body || {};
  const db = getDb();
  const info = db
    .prepare('UPDATE contacts SET nombre = ?, value = ? WHERE contact_key = ? AND user_id = ? AND kind = ?')
    .run(String(nombre || '').trim(), String(numero || '').replace(/\s/g, ''), contact_key, req.user.id, 'victima');
  if (info.changes === 0) return res.status(404).json({ detail: 'Contacto no encontrado' });
  res.json({ success: true, message: 'Contacto actualizado' });
});

// API-054 · DELETE /v1/contacts/victima/:contactId
// Real: {"message":"Contacto eliminado","success":true}
router.delete('/v1/contacts/victima/:contactId', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM contacts WHERE contact_key = ? AND user_id = ? AND kind = ?').run(req.params.contactId, req.user.id, 'victima');
  res.json({ success: true, message: 'Contacto eliminado' });
});

// API-055 · POST /v1/contacts/llave
// Real: exige nombre, llave y banco → {"message":"Llave guardada","success":true}
router.post('/v1/contacts/llave', requireAuth, (req, res) => {
  const { nombre, llave, banco } = req.body || {};
  if (!nombre || !llave || !banco) {
    return res.status(400).json({ detail: 'Nombre, llave y banco son obligatorios' });
  }
  const db = getDb();
  const key = newContactKey();
  db.prepare('INSERT INTO contacts (user_id, kind, nombre, value, banco, contact_key) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, 'llave', String(nombre).trim(), String(llave).trim(), String(banco).trim(), key);
  res.json({ success: true, message: 'Llave guardada' });
});

// API-056 · POST /v1/contacts/llave/update
// Real: contact_key = doc_id (uuid); tras actualizar asigna un doc_id nuevo.
router.post('/v1/contacts/llave/update', requireAuth, (req, res) => {
  const { contact_key, nombre, llave, banco } = req.body || {};
  if (!contact_key || !nombre || !llave || !banco) {
    return res.status(400).json({ detail: 'Nombre, llave y banco son obligatorios' });
  }
  const db = getDb();
  const row = db
    .prepare("SELECT id FROM contacts WHERE contact_key = ? AND user_id = ? AND kind = 'llave'")
    .get(contact_key, req.user.id);
  if (!row) return res.status(400).json({ detail: 'Identificador inválido' });
  db.prepare('UPDATE contacts SET nombre = ?, value = ?, banco = ?, contact_key = ? WHERE id = ?')
    .run(String(nombre).trim(), String(llave).trim(), String(banco).trim(), newContactKey(), row.id);
  res.json({ success: true, message: 'Llave actualizada' });
});

// API-057 · DELETE /v1/contacts/llave/:contactId
// Real: {"message":"Llave eliminada","success":true}
router.delete('/v1/contacts/llave/:contactId', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM contacts WHERE contact_key = ? AND user_id = ? AND kind = ?').run(req.params.contactId, req.user.id, 'llave');
  res.json({ success: true, message: 'Llave eliminada' });
});

// API-058 · GET /v1/nequi/resolve_nequi?phone_number=
// Comportamiento real mapeado:
//  - número propio → resolved:false, manual_required:true (no puedes enviarte a ti mismo)
//  - usuario registrado → resolved:true con nombre de la cuenta
//  - número guardado en victimas del usuario → resolved:true, source:"victimas"
//  - resto → resolved:false, manual_required:true
router.get('/v1/nequi/resolve_nequi', requireAuth, (req, res) => {
  const phone = String(req.query.phone_number || '').replace(/\s/g, '');
  if (!phone) return res.status(400).json({ detail: 'phone_number requerido' });
  const db = getDb();
  if (phone === req.user.phone) {
    return res.json({
      manual_required: true, ok: false, phone_number: phone,
      real_names_active: false, resolved: false, success: true,
    });
  }
  const base = {
    manual_required: false, ok: true, phone_number: phone,
    real_names_active: false, success: true,
  };
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (user) {
    const name = user.full_name || user.username || '';
    return res.json({ ...base, name, nombre_completo: name, resolved: true, source: 'usuarios' });
  }
  const contact = db
    .prepare("SELECT * FROM contacts WHERE user_id = ? AND kind = 'victima' AND value = ? ORDER BY id DESC")
    .get(req.user.id, phone);
  if (contact) {
    return res.json({ ...base, name: contact.nombre, nombre_completo: contact.nombre, resolved: true, source: 'victimas' });
  }
  return res.json({
    manual_required: true, ok: false, phone_number: phone,
    real_names_active: false, resolved: false, success: true,
  });
});

// API-059 · GET /v1/breb/resolve_llave?key=
// Comportamiento real mapeado (200 siempre salvo falta de key):
//  - llave guardada en contactos del usuario → resolved:true, source:"llaves"
//  - resto → resolved:false, manual_required:true, ok:false (con key/llave eco)
router.get('/v1/breb/resolve_llave', requireAuth, (req, res) => {
  const key = String(req.query.key || '').trim();
  if (!key) return res.status(400).json({ detail: 'llave no válida' });
  const db = getDb();
  const contact = db
    .prepare("SELECT * FROM contacts WHERE user_id = ? AND kind = 'llave' AND value = ? ORDER BY id DESC")
    .get(req.user.id, key);
  if (contact) {
    const banco = contact.banco || 'Desconocido';
    return res.json({
      banco, bank: banco, key, llave: key, manual_required: false,
      name: contact.nombre, nombre: contact.nombre, ok: true,
      resolved: true, source: 'llaves', success: true,
    });
  }
  const user = db.prepare('SELECT * FROM users WHERE key_value = ?').get(key);
  if (user && user !== undefined && user.id !== req.user.id) {
    const name = user.full_name || user.username || '';
    return res.json({
      banco: 'Bancolombia', bank: 'Bancolombia', key, llave: key, manual_required: false,
      name, nombre: name, ok: true, resolved: true, source: 'usuarios', success: true,
    });
  }
  return res.json({
    key, llave: key, manual_required: true, ok: false, resolved: false, success: true,
  });
});

// API-060 · GET /v1/bancolombia/resolve_account?account_number=&account_type=
// Comportamiento real mapeado (account_type se hace eco tal cual, "S" → "S"):
//  - cuenta guardada en victimas del usuario → resolved:true, source:"victimas",
//    valid:true, name/nombre_completo, real_names_active:false
//  - usuario registrado con ese número → resolved:true, source:"usuarios"
//  - resto → resolved:false, manual_required:true, valid:false (200)
router.get('/v1/bancolombia/resolve_account', requireAuth, (req, res) => {
  const account = String(req.query.account_number || '').replace(/\s/g, '');
  const accountType = String(req.query.account_type || '').trim();
  if (!account) return res.status(400).json({ detail: 'Error al validar cuenta' });
  const db = getDb();
  const base = { account_number: account, account_type: accountType, success: true };
  const contact = db
    .prepare("SELECT * FROM contacts WHERE user_id = ? AND kind = 'victima' AND value = ? ORDER BY id DESC")
    .get(req.user.id, account);
  if (contact) {
    return res.json({
      ...base, manual_required: false, ok: true,
      name: contact.nombre, nombre_completo: contact.nombre,
      real_names_active: false, resolved: true, source: 'victimas', valid: true,
    });
  }
  const user = db.prepare('SELECT * FROM users WHERE phone = ? OR key_value = ?').get(account, account);
  if (user) {
    const name = user.full_name || user.username || '';
    return res.json({
      ...base, manual_required: false, ok: true,
      name, nombre_completo: name,
      real_names_active: false, resolved: true, source: 'usuarios', valid: true,
    });
  }
  return res.json({
    ...base, manual_required: true, ok: false, resolved: false, valid: false,
  });
});

module.exports = router;
