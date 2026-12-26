const base = 'http://localhost:3000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await sleep(1500);
  const r = await fetch(base + '/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Device-ID': 'dev-test' },
    body: JSON.stringify({ phone_number: '3012345678', pin: '1234' }),
  });
  const H = { Authorization: 'Bearer ' + (await r.json()).access_token, 'Content-Type': 'application/json' };
  const p = await fetch(base + '/v1/movements/incoming', { method: 'POST', headers: H, body: JSON.stringify({ nombre: '3117017290', amount: 5000, msj: 'pago almuerzo' }) });
  console.log('POST -> ' + p.status + ' ' + (await p.text()));
  await sleep(1000);
  const l = (await (await fetch(base + '/v1/movements?limit=2', { headers: H })).json()).movements;
  console.log('LISTA[0]: ' + JSON.stringify(l[0]));
  const d = await (await fetch(base + '/v1/movements/' + l[0].id, { headers: H })).json();
  console.log('DETALLE: ' + JSON.stringify(d));
})();
