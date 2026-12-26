const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
const J = async (u, o) => { const r = await fetch(B + u, o); return [r.status, await r.text()]; };
(async () => {
  await sleep(21000);
  let [s, t] = await J('/v1/transfers/qr-vouch', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, recipient: 'Mi Tienda' }) });
  console.log('V3 QR-VOUCH -> ' + s + ' ' + t.slice(0, 600));
  await sleep(21000);
  [s, t] = await J('/v1/transfers/qr-breb', { method: 'POST', headers: H, body: JSON.stringify({ amount: 50, recipient: 'Prueba Dest', keyVoucher: 'alpha-3992233222', banco: 'Bancolombia', sender: '', msj: '', isQrBreB: true }) });
  console.log('V3 QR-BREB -> ' + s + ' ' + t.slice(0, 600));
  // qr/process con llave breb y variantes
  for (const q of ['alpha-3992233222', '@alpha-3992233222', '00020101021126180014Calle 0 # 0 -05204729953031705802CO5925MARIA IRENE OJEDA MONTILL600106221021031170172900703CEL64350002ES0125MARIA IRENE OJEDA MONTILL92290012co.com.nequi0109P2P.NEQUI6304F69B']) {
    [s, t] = await J('/v1/qr/process', { method: 'POST', headers: H, body: JSON.stringify({ qr_content: q }) });
    console.log('PROCESS "' + q.slice(0, 20) + '" -> ' + s + ' ' + t.slice(0, 400));
  }
})();
