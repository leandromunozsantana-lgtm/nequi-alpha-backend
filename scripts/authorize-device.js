// Autoriza el dispositivo en la API real y guarda el token de sesión.
const fs = require('fs');
const BASE = 'https://api.nequialpha.com';
const PHONE = '3992233222';
const PIN = '0000';
const ANSWER = '222';
const DEVICE_ID = 'mapeo-test-0001';

(async () => {
  const res = await fetch(`${BASE}/v1/auth/authorize-device`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-ID': DEVICE_ID,
      'X-Platform': 'web',
      'X-App-Version': '3.0.0',
    },
    body: JSON.stringify({ phone_number: PHONE, pin: PIN, security_answer: ANSWER }),
  });
  const body = await res.text();
  console.log('AUTHORIZE:', res.status, body.slice(0, 500));
  let json = {};
  try { json = JSON.parse(body); } catch {}
  fs.writeFileSync(__dirname + '/real-auth-result.json', JSON.stringify({ status: res.status, body: json }, null, 2));
})();
