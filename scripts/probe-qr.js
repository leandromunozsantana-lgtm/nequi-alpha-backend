const fs = require('fs');
const crypto = require('crypto');
const TOKEN = JSON.parse(fs.readFileSync('C:/Users/anciz/Downloads/backend/scripts/real-api-map.json', 'utf8')).login.body.access_token;
const H = { Authorization: 'Bearer ' + TOKEN, 'X-Device-ID': 'mapeo-test-0001', 'X-Platform': 'web', 'X-App-Version': '3.0.0', 'Content-Type': 'application/json' };
const B = 'https://api.nequialpha.com';
const EMV = '00020101021126180014Calle 0 # 0 -05204729953031705802CO5925MARIA IRENE OJEDA MONTILL600106221021031170172900703CEL64350002ES0125MARIA IRENE OJEDA MONTILL92290012co.com.nequi0109P2P.NEQUI6304F69B';
(async () => {
  for (const algo of ['md5', 'sha1', 'sha256']) {
    console.log(algo + ': ' + crypto.createHash(algo).update(EMV).digest('hex').slice(0, 16));
  }
  for (const payload of ['signatureDetail:-88073600', 'c2lnbmF0dXJlRGV0YWlsOi04ODA3MzYwMA==']) {
    const r = await fetch(B + '/v1/qr/process', { method: 'POST', headers: H, body: JSON.stringify({ qr_content: payload }) });
    console.log('PROCESS "' + payload.slice(0, 30) + '" -> ' + r.status + ' ' + (await r.text()).slice(0, 300));
  }
})();
