// Sondeo de transferencias en la API real.
const fs = require('fs');
const BASE = 'https://api.nequialpha.com';
const TOKEN = JSON.parse(fs.readFileSync(__dirname + '/real-api-map.json', 'utf8')).login.body.access_token;
const H = {
  Authorization: `Bearer ${TOKEN}`,
  'X-Device-ID': 'mapeo-test-0001',
  'X-Platform': 'web',
  'X-App-Version': '3.0.0',
};

async function probe(name, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { ...H, 'Content-Type': 'application/json' } : H,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  console.log(`\n=== ${name} [${method}] ${path} → ${res.status}`);
  console.log(text.slice(0, 600));
  return { status: res.status, body: text.slice(0, 2000) };
}

(async () => {
  const out = {};
  // 1. resolve_nequi con número NO registrado
  out.resolve_unregistered = await probe('RESOLVE_NO_REGISTRADO', 'GET', '/v1/nequi/resolve_nequi?phone_number=3000000000');
  // 2. resolve_nequi con número propio (registrado)
  out.resolve_self = await probe('RESOLVE_PROPIO', 'GET', '/v1/nequi/resolve_nequi?phone_number=3992233222');
  // 3. Transferencia real de monto mínimo (100 pesos) a un número no registrado
  out.transfer_unregistered = await probe('TRANSFER_NO_REGISTRADO', 'POST', '/v1/transfers/nequi', {
    amount: 100,
    numeronequi: '3000000000',
    recipient: 'Test No Registrado',
    msj: 'prueba mapeo',
  });
  // 4. Transferencia real a nosotros mismos (registrado) por 100
  out.transfer_self = await probe('TRANSFER_PROPIO', 'POST', '/v1/transfers/nequi', {
    amount: 100,
    numeronequi: '3992233222',
    recipient: 'test',
    msj: 'prueba mapeo propio',
  });
  // 5. Saldo después
  out.balance_after = await probe('BALANCE_DESPUES', 'GET', '/v1/wallet/balance');
  // 6. Movimientos para ver cómo quedó registrada la transacción
  out.movements = await probe('MOVIMIENTOS', 'GET', '/v1/movements?limit=3');
  fs.writeFileSync(__dirname + '/real-transfer-map.json', JSON.stringify(out, null, 2));
  console.log('\nGuardado en scripts/real-transfer-map.json');
})();
