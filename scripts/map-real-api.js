// Mapeo de la API real api.nequialpha.com
// Uso: node scripts/map-real-api.js
const fs = require('fs');
const BASE = 'https://api.nequialpha.com';
const PHONE = '3992233222';
const PIN = '0000';

const PLATFORM_HEADERS = {
  'X-Device-ID': 'mapeo-test-0001',
  'X-Platform': 'web',
  'X-App-Version': '3.0.0',
};

async function jfetch(url, opts = {}) {
  const started = Date.now();
  try {
    const res = await fetch(url, { cache: 'no-store', ...opts });
    let body;
    const text = await res.text();
    try { body = JSON.parse(text); } catch { body = text.slice(0, 400); }
    return { status: res.status, ms: Date.now() - started, body };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

(async () => {
  const report = { base: BASE, phone: PHONE, login: null, endpoints: {} };

  const login = await jfetch(`${BASE}/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...PLATFORM_HEADERS },
    body: JSON.stringify({ phone_number: PHONE, pin: PIN }),
  });
  report.login = login;
  console.log('LOGIN:', login.status, JSON.stringify(login.body).slice(0, 500));
  // Preferimos el token real del login; fallback al Bearer del usuario
  const token = (login.body && login.body.access_token) || (process.env.REAL_TOKEN || '');
  if (!token) {
    fs.writeFileSync(__dirname + '/real-api-map.json', JSON.stringify(report, null, 2));
    console.log('No se obtuvo token, ver real-api-map.json');
    return;
  }
  const H = { Authorization: `Bearer ${token}`, ...PLATFORM_HEADERS };
  const HJSON = { ...H, 'Content-Type': 'application/json' };

  // --- Catálogo a probar (solo lectura / inofensivos) ---
  const tests = [
    // [nombre, metodo, ruta, body]
    ['WALLET_BALANCE', 'GET', '/v1/wallet/balance'],
    ['PROFILE_ME', 'GET', '/v1/profile'],
    ['PROFILE_FEATURES', 'GET', '/v1/profile/features'],
    ['CLIENT_USER_PROFILE', 'GET', '/api/client/user-profile'],
    ['CLIENT_HOME_BOOTSTRAP', 'GET', '/api/client/home-bootstrap'],
    ['CLIENT_APP_CONFIG', 'GET', '/api/client/app-config'],
    ['CLIENT_SUGERIDOS', 'GET', '/v1/content/home-sugeridos'],
    ['CLIENT_FAVORITES', 'GET', '/api/client/favorites'],
    ['CLIENT_ITEMS_CATALOG', 'GET', '/api/client/items-catalog'],
    ['CLIENT_INBOX', 'GET', '/api/client/inbox'],
    ['V3_CONTACTS_SAVED', 'GET', '/v1/contacts/saved'],
    ['V3_MOVEMENTS', 'GET', '/v1/movements?limit=3'],
    ['V3_MOVEMENTS_INCOMING', 'GET', '/v1/movements/incoming'],
    ['NEQUI_BLOCKING_STATUS', 'GET', '/api/client/nequi-blocking/status'],
    ['SHARED_APP_RECHARGED_COUNT', 'GET', '/v1/shared-app/recharged-count'],
    ['USER_STATS', 'GET', '/api/stats/users'],
    ['NEQUI_PROMOS', 'GET', '/api/promos/nequi'],
    ['NEQUI_PRICING', 'GET', '/api/pricing'],
    ['SURVEY_ACTIVE', 'GET', '/api/surveys/active'],
    ['EVENTO', 'GET', '/api/evento'],
    ['NOMBRES_ME', 'GET', '/api/nombres/me'],
    ['WELCOME_USERNAME', 'GET', '/api/profile/welcome-username'],
    ['CURRENT_USER_DATA', 'GET', '/api/current-user-data'],
    ['VALIDATE_PHONE', 'POST', '/v1/auth/validate-phone', { phone_number: PHONE }],
    ['RESOLVE_NEQUI_EXTERNO', 'GET', '/v1/nequi/resolve_nequi?phone_number=3000000000'],
    ['RESOLVE_NEQUI_PROPIO', 'GET', `/v1/nequi/resolve_nequi?phone_number=${PHONE}`],
    ['RESOLVE_BREB_LLAVE', 'GET', '/v1/breb/resolve_llave?key=test-llave-inexistente'],
    ['RESOLVE_BANCOLOMBIA', 'GET', '/v1/bancolombia/resolve_account?account_number=12345678901&account_type=S'],
    ['PROFILE_SMS_ON', 'PUT', '/v1/profile/sms-on', { sms_on: true }],
    ['SECURITY_CONFIG_GET', 'GET', '/api/security-config'],
  ];

  for (const [name, method, path, body] of tests) {
    const r = await jfetch(`${BASE}${path}`, {
      method,
      headers: body ? HJSON : H,
      body: body ? JSON.stringify(body) : undefined,
    });
    report.endpoints[name] = { method, path, ...r };
    console.log(`${name} [${method}] ${r.status} (${r.ms}ms): ${JSON.stringify(r.body).slice(0, 200)}`);
  }

  fs.writeFileSync(__dirname + '/real-api-map.json', JSON.stringify(report, null, 2));
  console.log('\nGuardado en scripts/real-api-map.json');
})();
