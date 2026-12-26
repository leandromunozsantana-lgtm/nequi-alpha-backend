const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
(async () => {
  // detalle de un QR_BREB y de un QR_VOUCH
  for (const id of ['M21853879', 'M20662655', 'M26942300']) {
    const r = await fetch(B + '/v1/movements/' + id, { headers: H });
    console.log(id + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 900));
    console.log('---');
  }
  // POST /api/nequi_incoming
  const r2 = await fetch(B + '/api/nequi_incoming', { method: 'POST', headers: H, body: '{}' });
  console.log('POST /api/nequi_incoming -> ' + r2.status + ' ' + (await r2.text()).slice(0, 400));
})();
