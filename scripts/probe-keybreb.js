const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
(async () => {
  for (const [m, u] of [['GET', '/api/keybreb'], ['POST', '/api/keybreb']]) {
    const r = await fetch(B + u, { method: m, headers: H, body: m === 'POST' ? '{}' : undefined });
    console.log(m + ' /api/keybreb -> ' + r.status + ' ' + (await r.text()).slice(0, 400));
  }
})();
