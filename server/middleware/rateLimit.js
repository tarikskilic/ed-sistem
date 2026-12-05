const buckets = new Map();

function temizleEski(now, windowMs) {
  for (const [key, bucket] of buckets) {
    if (now - bucket.start > windowMs) buckets.delete(key);
  }
}

// En uzun pencere; periyodik temizlik bundan eski kayıtları siler ki hâlâ
// geçerli bir limiter penceresindeki bucket'lar erken silinmesin.
let enUzunPencere = 15 * 60 * 1000;

// Periyodik temizlik: buckets.size eşiğe ulaşmasa bile süresi dolmuş kayıtları
// düzenli aralıkla at. unref() ile testlerde/process kapanışında olayı engellemez.
const TEMIZLIK_ARALIGI = 5 * 60 * 1000;
const temizlikTimer = setInterval(() => {
  temizleEski(Date.now(), enUzunPencere);
}, TEMIZLIK_ARALIGI);
if (typeof temizlikTimer.unref === 'function') temizlikTimer.unref();

function rateLimit({ windowMs = 15 * 60 * 1000, max = 20, keyFn }) {
  if (windowMs > enUzunPencere) enUzunPencere = windowMs;
  return (req, res, next) => {
    const now = Date.now();
    if (buckets.size > 5000) temizleEski(now, windowMs);

    const key = keyFn(req);
    let bucket = buckets.get(key);
    if (!bucket || now - bucket.start > windowMs) {
      bucket = { start: now, count: 0 };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > max) {
      return res.status(429).json({ hata: 'Çok fazla istek. Lütfen biraz bekleyin.' });
    }
    next();
  };
}

const ipAdresi = (req) => req.ip || req.socket?.remoteAddress || 'unknown';

const girisLimiti = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFn: (req) => `giris:${ipAdresi(req)}`,
});

const basvuruLimiti = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyFn: (req) => `basvuru:${ipAdresi(req)}`,
});

module.exports = { rateLimit, girisLimiti, basvuruLimiti };
