const express = require('express');
const fs = require('fs');
const path = require('path');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const { mesajAra, konularListe, forumKategoriler, konuGetir, konuMesajlari } = require('../db/forumArsivi');

const GECERLI_DURUM = new Set(['cevapli', 'acik', 'kismi']);

const SSS_DOSYA = path.resolve(__dirname, '..', '..', 'docs', 'forum-elektronik-harp-sss.md');

const router = express.Router();

// limit/offset güvenli ayrıştırma: NaN → varsayılan; alt sınır 1/0; üst sınır tavan.
// (LIMIT negatif olursa SQLite "sınırsız" sayar — bunu engelliyoruz.)
function sayfalama(req, varsayilanLimit, maxLimit) {
  const ham = parseInt(req.query.limit, 10);
  const limit = Math.min(Math.max(Number.isInteger(ham) ? ham : varsayilanLimit, 1), maxLimit);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  return { limit, offset };
}

// Aramayı kullanıcı başına sınırlA (kimlik doğrulanmış da olsa FTS CPU/disk koruması).
const araLimiti = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyFn: (req) => `forum-ara:${req.kullanici?.id || req.ip}`,
});

// GET /api/forum/ara?q=...&limit&offset — FTS5 prefix araması (bm25 sıralı)
router.get('/ara', authMiddleware, araLimiti, (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ hata: 'q parametresi gerekli' });

  const { limit, offset } = sayfalama(req, 30, 100);
  res.json({ sonuclar: mesajAra(db, q, { limit, offset }) });
});

// GET /api/forum/konular?limit&offset&durum&kategori — konu listesi (son mesaja göre)
router.get('/konular', authMiddleware, (req, res) => {
  const { limit, offset } = sayfalama(req, 50, 200);
  const durumHam = String(req.query.durum || '').trim();
  const durum = GECERLI_DURUM.has(durumHam) ? durumHam : null;
  const kategori = String(req.query.kategori || '').trim() || null;
  res.json({ konular: konularListe(db, { limit, offset, durum, kategori }) });
});

// GET /api/forum/kategoriler — konu kategori özeti
router.get('/kategoriler', authMiddleware, (req, res) => {
  res.json({ kategoriler: forumKategoriler(db) });
});

// GET /api/forum/sss — ekip içi SSS özeti (markdown)
router.get('/sss', authMiddleware, (req, res) => {
  try {
    const icerik = fs.readFileSync(SSS_DOSYA, 'utf8');
    res.json({ icerik, dosya: 'forum-elektronik-harp-sss.md' });
  } catch {
    res.status(404).json({ hata: 'SSS dosyası bulunamadı' });
  }
});

// GET /api/forum/konular/:id — konunun mesajları (tarih sırasıyla)
router.get('/konular/:id', authMiddleware, (req, res) => {
  const konuId = parseInt(req.params.id, 10);
  if (!Number.isInteger(konuId)) return res.status(400).json({ hata: 'Geçersiz konu id' });

  const konu = konuGetir(db, konuId);
  if (!konu) return res.status(404).json({ hata: 'Konu bulunamadı' });

  res.json({ konu, mesajlar: konuMesajlari(db, konuId) });
});

module.exports = router;
