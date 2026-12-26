const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
(async () => {
  for (const body of [{ nombre: '3992233222', amount: 50, msj: '' }, { nombre: 'Prueba', amount: 5000, msj: 'hola' }]) {
    const r = await fetch(B + '/v1/movements/incoming', { method: 'POST', headers: H, body: JSON.stringify(body) });
    console.log('POST ' + JSON.stringify(body) + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 800));
    await new Promise((s) => setTimeout(s, 21000));
  }
  const g = await fetch(B + '/v1/movements?limit=3', { headers: H });
  console.log('LISTA -> ' + (await g.text()).slice(0, 600));
})();
