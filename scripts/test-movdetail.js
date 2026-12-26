const base = 'http://localhost:3000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const r = await fetch(base + '/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Device-ID': 'dev-test' },
    body: JSON.stringify({ phone_number: '3012345678', pin: '1234' }),
  });
  const H = { Authorization: 'Bearer ' + (await r.json()).access_token, 'Content-Type': 'application/json' };
  // nuevo envío breb con nombre completo
  await sleep(2000);
  await fetch(base + '/v1/transfers/breb', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, recipient: 'Nombre Completo Test', keyVoucher: 'alpha-3098765432', banco: 'Bancolombia', sender: '', msj: '', isQrBreB: false }) });
  await sleep(21000);
  const list = (await (await fetch(base + '/v1/movements?limit=2', { headers: H })).json()).movements;
  console.log('LISTA[0]: ' + JSON.stringify(list[0]));
  const d = await (await fetch(base + '/v1/movements/' + list[0].id, { headers: H })).json();
  console.log('DETALLE: ' + JSON.stringify(d));
  const inc = await fetch(base + '/v1/movements/incoming', { headers: H });
  console.log('INCOMING: ' + inc.status + ' ' + await inc.text());
})();
