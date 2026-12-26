const crypto = require('crypto');
const EMV = '00020101021126180014Calle 0 # 0 -05204729953031705802CO5925MARIA IRENE OJEDA MONTILL600106221021031170172900703CEL64350002ES0125MARIA IRENE OJEDA MONTILL92290012co.com.nequi0109P2P.NEQUI6304F69B';
const candidates = {
  'emv': EMV,
  'emv-sin-crc': EMV.slice(0, -8),
  'emv-sin-6304F69B': EMV.replace('6304F69B', ''),
  'merchant_name': 'MARIA IRENE OJEDA MONTILL',
  'phone': '3117017290',
  'name+phone': 'MARIA IRENE OJEDA MONTILL3117017290',
  'phone+name': '3117017290MARIA IRENE OJEDA MONTILL',
  'Calle': 'Calle 0 # 0 -',
  'id047299': '047299',
};
for (const [k, v] of Object.entries(candidates)) {
  for (const algo of ['md5', 'sha1', 'sha256']) {
    const h = crypto.createHash(algo).update(v).digest('hex');
    if (h.startsWith('e1e9bd79')) console.log('MATCH', algo, k, h);
    else console.log(algo.padEnd(6), k.padEnd(20), h.slice(0, 12));
  }
}
