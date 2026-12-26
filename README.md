# NequiAlpha Backend

Backend réplica de `https://api.nequialpha.com` — Node.js + Express + SQLite (`node:sqlite`, sin compilación nativa).

## Ejecutar

```bash
npm install
npm start
```

El servidor escucha en `http://localhost:3000` (puerto configurable con `PORT`).

## Usuarios de prueba

| Teléfono | PIN | Nombre |
|---|---|---|
| 3012345678 | 1234 | prueba1 |
| 3098765432 | 1234 | prueba2 |

Llaves Bre-B: `alpha-3012345678` / `alpha-3098765432`. Para sembrar datos de prueba:

```bash
node scripts/seed.js
```

## Endpoints principales

- **Auth**: `POST /v1/auth/login`, `POST /v1/auth/validate-phone`, validación con pregunta de seguridad y PIN.
- **Wallet/perfil**: saldo, perfil, app-config, home-bootstrap.
- **Transferencias**: Nequi, Bre-B (`/v1/transfers/breb`, `/v1/transfers/qr-breb`, `/api/keybreb`, `/api/qrkeybreb`), Bancolombia, QR comercio (`/v1/transfers/qr-vouch`, `/api/qr_vouch`), cooldown 20s.
- **QR**: `POST /v1/qr/process` (parser EMVCo: tag 59 → comercio, tag 62 → número, tag 92 → banco/personal).
- **Movimientos**: `GET /v1/movements`, `GET /v1/movements/:id`, `PATCH`/`DELETE`, y `POST /v1/movements/incoming` (pedir plata, crea movimiento tipo `INCOMING`).
- **Contactos**: víctimas/llaves CRUD + `/v1/contacts/saved` + `resolve_account`.
- **Llaves Bre-B**: consulta/creación de llaves.

## Deploy

Funciona en cualquier host con Node.js >= 22 (usa `node:sqlite`). En Railway/Render/Fly: `npm start` con `PORT` del entorno. La base de datos se crea sola en el primer arranque (`data.sqlite`).

## Estructura

```
src/
  index.js         # servidor y montaje de rutas
  db.js            # esquema + migraciones SQLite
  auth.js          # JWT + middleware requireAuth
  real-format.js   # formatos réplica de la real (fechas, refs, movimientos)
  routes/          # login, wallet, profile, transfers, movements, contacts, content, misc...
scripts/           # sondas contra la real + seed
```
