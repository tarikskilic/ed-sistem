const express = require('express');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const { liderOlduguGruplar } = require('../utils/grupUtils');

const router = express.Router();

function gorevIstatistik(grupId) {
  const satirlar = db.prepare(`
    SELECT durum, COUNT(*) as sayi FROM gorevler WHERE grup_id = ? GROUP BY durum
  `).all(grupId);
  const istatistik = { bekliyor: 0, devam: 0, tamamlandi: 0 };
  for (const s of satirlar) istatistik[s.durum] = s.sayi;
  return istatistik;
}

// GET /api/grubum — Grup lideri mini-dashboard özeti
router.get('/', authMiddleware, (req, res) => {
  const liderGruplar = liderOlduguGruplar(db, req.kullanici.id);
  if (liderGruplar.length === 0) {
    return res.status(403).json({ hata: 'Ekip lideri değilsiniz' });
  }

  const dashboard = liderGruplar.map((grup) => {
    const uyeSayisi = db.prepare(
      'SELECT COUNT(*) as sayi FROM grup_uyelikleri WHERE grup_id = ?'
    ).get(grup.id).sayi;

    const aktifDuyuru = db.prepare(`
      SELECT d.id, d.icerik, d.olusturma_tarihi, k.isim as yayinlayan_isim
      FROM duyurular d
      LEFT JOIN kullanicilar k ON d.admin_id = k.id
      WHERE d.grup_id = ? AND d.aktif = 1
      ORDER BY d.olusturma_tarihi DESC LIMIT 1
    `).get(grup.id);

    const sonGorevler = db.prepare(`
      SELECT g.id, g.baslik, g.durum, g.son_tarih, k.isim as atanan_isim
      FROM gorevler g
      LEFT JOIN kullanicilar k ON g.atanan_id = k.id
      WHERE g.grup_id = ?
      ORDER BY g.olusturma_tarihi DESC LIMIT 8
    `).all(grup.id);

    return {
      ...grup,
      uye_sayisi: uyeSayisi,
      gorev_istatistik: gorevIstatistik(grup.id),
      aktif_duyuru: aktifDuyuru || null,
      son_gorevler: sonGorevler,
    };
  });

  res.json(dashboard);
});

module.exports = router;
