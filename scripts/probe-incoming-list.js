const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
(async () => {
  const l = await (await fetch(B + '/v1/movements?limit=10', { headers: H })).json();
  for (const m of l.movements) console.log(JSON.stringify(m));
  // detalle del primero (debería ser la solicitud de plata)
  const d = await (await fetch(B + '/v1/movements/' + l.movements[0].id, { headers: H })).json();
  console.log('DETALLE: ' + JSON.stringify(d));
})();
