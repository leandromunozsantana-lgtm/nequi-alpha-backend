const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
const J = async (u, o) => { const r = await fetch(B + u, o); return [r.status, await r.text()]; };
(async () => {
  for (const k of ['recipient', 'destinatario', 'to', 'numero', 'phone_number', 'nequi_number', 'keyVoucher', 'nombreComercio']) {
    const [s, t] = await J('/api/qr_vouch', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, [k]: 'Mi Tienda' }) });
    console.log('VOUCH ' + k + ' -> ' + s + ' ' + t.slice(0, 150));
  }
  // keybreb con recipient
  const [s2, t2] = await J('/api/keybreb', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, keyVoucher: 'alpha-3992233222', recipient: 'Prueba Dest' }) });
  console.log('KEYBREB FULL -> ' + s2 + ' ' + t2.slice(0, 800));
})();
