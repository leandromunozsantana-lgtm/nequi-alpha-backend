const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
(async () => {
  for (const u of ['/v1/movements/incoming', '/v1/movements?limit=5', '/api/nequi_incoming', '/v1/movements/incoming?limit=5']) {
    const r = await fetch(B + u, { headers: H });
    console.log(u + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 1200));
    console.log('---');
  }
})();
