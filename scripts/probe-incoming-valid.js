const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
(async () => {
  for (const body of [{ nombre: '', amount: 5000, msj: '' }, { nombre: 'Prueba', amount: 0, msj: '' }, {}, { nombre: '3117017290', amount: 5000, msj: 'pago almuerzo' }]) {
    const r = await fetch(B + '/v1/movements/incoming', { method: 'POST', headers: H, body: JSON.stringify(body) });
    console.log('POST ' + JSON.stringify(body) + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 400));
    await new Promise((s) => setTimeout(s, 1500));
  }
})();
