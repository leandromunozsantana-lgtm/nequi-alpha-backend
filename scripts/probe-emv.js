const crypto = require('crypto');
const EMV = '00020101021126180014Calle 0 # 0 -05204729953031705802CO5925MARIA IRENE OJEDA MONTILL600106221021031170172900703CEL64350002ES0125MARIA IRENE OJEDA MONTILL92290012co.com.nequi0109P2P.NEQUI6304F69B';

function parseTlv(str) {
  const out = [];
  let i = 0;
  while (i + 4 <= str.length) {
    const tag = str.slice(i, i + 2); i += 2;
    const len = parseInt(str.slice(i, i + 2), 10); i += 2;
    if (!Number.isFinite(len) || i + len > str.length) { out.push({ tag, len, value: str.slice(i), truncated: true }); break; }
    out.push({ tag, len, value: str.slice(i, i + len) });
    i += len;
  }
  return out;
}
const top = parseTlv(EMV);
for (const t of top) {
  console.log('TAG', t.tag, 'len', t.len, JSON.stringify(t.value).slice(0, 80));
  if (['26', '62', '63'].includes(t.tag)) {
    for (const s of parseTlv(t.tag === '63' ? t.value.slice(4) || '' : t.value)) console.log('   >', s.tag, s.len, JSON.stringify(s.value).slice(0, 60));
  }
}
console.log('merchant_id:', 'QR-' + crypto.createHash('sha256').update('MARIA IRENE OJEDA MONTILL').digest('hex').slice(0, 8));
