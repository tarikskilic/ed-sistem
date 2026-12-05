// Upload imzalama: kısa ömürlü, tek-dosyaya scope'lu HMAC imzalı URL.
// Amaç: session JWT'sini URL'de TAŞIMAMAK. İmza sızsa bile yalnızca o dosyaya,
// yalnızca süre dolana kadar erişim verir — hesap ele geçmez.

const crypto = require('crypto');

const VARSAYILAN_TTL_SN = 300; // 5 dakika

function imzaSirri() {
  // Ayrı bir sır tercih edilir; yoksa JWT_SECRET'a düşer (ikisi de env'den).
  const sir = process.env.UPLOAD_SIGN_SECRET || process.env.JWT_SECRET;
  if (!sir) throw new Error('UPLOAD_SIGN_SECRET veya JWT_SECRET tanımlı olmalı');
  return sir;
}

function hmac(yol, exp) {
  return crypto
    .createHmac('sha256', imzaSirri())
    .update(`${yol}|${exp}`)
    .digest('base64url');
}

// Verilen dosya yolu için { exp, sig } üretir. yol kanonik biçimde olmalı
// (ör. "/uploads/kaynaklar/dosya.pdf").
function imzaUret(yol, ttlSn = VARSAYILAN_TTL_SN) {
  const exp = Date.now() + ttlSn * 1000;
  return { exp, sig: hmac(yol, exp) };
}

// İmzayı ve süreyi doğrular. Sabit-zamanlı karşılaştırma kullanır.
function imzaDogrula(yol, exp, sig) {
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || Date.now() > expNum) return false;
  if (typeof sig !== 'string' || sig.length === 0) return false;

  const beklenen = hmac(yol, expNum);
  const a = Buffer.from(sig);
  const b = Buffer.from(beklenen);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = { imzaUret, imzaDogrula, VARSAYILAN_TTL_SN };
