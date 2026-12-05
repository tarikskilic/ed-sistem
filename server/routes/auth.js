const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const { girisLimiti } = require('../middleware/rateLimit');
const { grupLiderMi } = require('../utils/grupUtils');
const { SISTEMLER, SISTEM_LISTESI, aktifSistemAl, sistemYetkileriParse, kullaniciSistemleri, sistemeGirebilirMi } = require('../utils/sistemler');

const router = express.Router();

function misafirYetkileriParse(deger) {
  try {
    const parsed = JSON.parse(deger || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function kullaniciHaritalari(kullaniciId) {
  return db.prepare(`
    SELECT kh.harita_dosya, COALESCE(kh.baslik, r.isim, kh.harita_dosya) as baslik
    FROM kullanici_haritalari kh
    LEFT JOIN roller r ON r.harita_dosya = kh.harita_dosya
    WHERE kh.kullanici_id = ?
    ORDER BY kh.sira ASC, kh.id ASC
  `).all(kullaniciId);
}

// POST /api/auth/giris
router.post('/giris', girisLimiti, (req, res) => {
  const { kullanici_adi, sifre } = req.body;
  const aktifSistem = req.body.sistem || SISTEMLER.TEKNOFEST;
  if (!kullanici_adi || !sifre) return res.status(400).json({ hata: 'Kullanıcı adı ve şifre gerekli' });

  const kullanici = db.prepare(`
    SELECT k.*, r.isim as rol_isim, r.harita_dosya, r.renk as rol_renk
    FROM kullanicilar k
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE k.kullanici_adi = ? AND k.aktif = 1
  `).get(kullanici_adi);

  if (!kullanici) return res.status(401).json({ hata: 'Kullanıcı bulunamadı' });

  const dogru = bcrypt.compareSync(sifre, kullanici.sifre_hash);
  if (!dogru) return res.status(401).json({ hata: 'Yanlış şifre' });
  if (!sistemeGirebilirMi(kullanici, aktifSistem)) {
    return res.status(403).json({ hata: 'Bu sisteme erisim yetkin yok' });
  }

  db.prepare('UPDATE kullanicilar SET son_giris = CURRENT_TIMESTAMP WHERE id = ?').run(kullanici.id);

  const token = jwt.sign({ id: kullanici.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });

  const { sifre_hash, ...kullaniciBilgi } = kullanici;
  res.json({
    token,
    kullanici: {
      ...kullaniciBilgi,
      misafir_yetkiler: misafirYetkileriParse(kullaniciBilgi.misafir_yetkiler),
      sistem_yetkileri: sistemYetkileriParse(kullaniciBilgi.sistem_yetkileri),
      sistemler: kullaniciSistemleri(kullaniciBilgi),
      aktif_sistem: aktifSistem,
      haritalar: kullaniciHaritalari(kullanici.id),
      grup_lider: grupLiderMi(db, kullanici.id),
    },
  });
});

// GET /api/auth/ben
router.get('/ben', authMiddleware, (req, res) => {
  const aktifSistem = aktifSistemAl(req);
  const kullanici = db.prepare(`
    SELECT k.id, k.isim, k.kullanici_adi, k.eposta, k.rol_id, k.admin, k.ana_admin, k.baba_admin, k.profil_foto,
           k.hakkinda, k.isim_renk, k.isim_efekt, k.isim_gizli, k.aktif, k.ilk_giris, k.olusturma_tarihi,
           k.misafir, k.misafir_yetkiler, k.sistem_yetkileri,
           r.isim as rol_isim, r.harita_dosya, r.renk as rol_renk
    FROM kullanicilar k
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE k.id = ?
  `).get(req.kullanici.id);
  res.json({
    ...kullanici,
    misafir_yetkiler: misafirYetkileriParse(kullanici?.misafir_yetkiler),
    sistem_yetkileri: sistemYetkileriParse(kullanici?.sistem_yetkileri),
    sistemler: kullaniciSistemleri(kullanici),
    aktif_sistem: aktifSistem,
    sistem_listesi: SISTEM_LISTESI,
    haritalar: kullaniciHaritalari(req.kullanici.id),
    grup_lider: grupLiderMi(db, req.kullanici.id),
  });
});

// PUT /api/auth/sifre-degistir
router.put('/sifre-degistir', authMiddleware, (req, res) => {
  const { eski_sifre, yeni_sifre } = req.body;
  if (!yeni_sifre || yeni_sifre.length < 6) return res.status(400).json({ hata: 'Yeni şifre en az 6 karakter olmalı' });

  const kullanici = db.prepare('SELECT sifre_hash FROM kullanicilar WHERE id = ?').get(req.kullanici.id);

  // İlk girişte eski şifre kontrolü atla
  if (!req.kullanici.ilk_giris) {
    if (!eski_sifre) return res.status(400).json({ hata: 'Eski şifre gerekli' });
    if (!bcrypt.compareSync(eski_sifre, kullanici.sifre_hash)) {
      return res.status(401).json({ hata: 'Eski şifre yanlış' });
    }
  }

  const hash = bcrypt.hashSync(yeni_sifre, 10);
  db.prepare('UPDATE kullanicilar SET sifre_hash = ?, ilk_giris = 0 WHERE id = ?').run(hash, req.kullanici.id);
  res.json({ mesaj: 'Şifre güncellendi' });
});

module.exports = router;
