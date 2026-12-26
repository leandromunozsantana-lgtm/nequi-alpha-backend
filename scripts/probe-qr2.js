const fs = require('fs');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
const J = async (u, o) => { const r = await fetch(B + u, o); return [r.status, await r.text()]; };
(async () => {
  // keybreb con keyVoucher (igual que qrkeybreb)
  let [s, t] = await J('/api/keybreb', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, keyVoucher: 'alpha-3992233222' }) });
  console.log('KEYBREB {amount,keyVoucher} -> ' + s + ' ' + t.slice(0, 700));
  // qrkeybreb respuesta completa
  [s, t] = await J('/api/qrkeybreb', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, keyVoucher: 'alpha-3992233222', recipient: 'Prueba Dest' }) });
  console.log('QRKEYBREB FULL -> ' + s + ' ' + t);
  // qr_vouch: probar mas nombres de campo del comercio
  const fields = ['comercio', 'tradeName', 'nombreDelComercio', 'nombre', 'merchant_name', 'merchantName', 'seller', 'qr_vouch_name', 'vouch_name', 'description', 'concept', 'msj', 'nombreComercio'];
  for (const k of fields) {
    [s, t] = await J('/api/qr_vouch', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, [k]: 'Mi Tienda' }) });
    console.log('VOUCH ' + k + ' -> ' + s + ' ' + t.slice(0, 150));
  }
})();
