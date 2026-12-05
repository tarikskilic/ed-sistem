const express = require('express');
const path = require('path');
const fs = require('fs');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
const ORTAK_DOSYA = 'ortak_egitim.json';

function ortakIcerikYukle() {
  const dosyaYolu = path.join(__dirname, '..', '..', 'data', ORTAK_DOSYA);
  if (!fs.existsSync(dosyaYolu)) return null;
  return JSON.parse(fs.readFileSync(dosyaYolu, 'utf-8'));
}

function gecerliKonuId(konuId, icerik) {
  return (icerik?.konular || []).some((k) => k.id === konuId);
}

function konuBasligiBul(konuId, icerik) {
  return (icerik?.konular || []).find((k) => k.id === konuId)?.baslik || konuId;
}

function ilerlemeHaritasi(kullaniciId) {
  const rows = db.prepare(`
    SELECT konu_id, durum, tamamlanma_tarihi
    FROM konu_ilerlemesi
    WHERE kullanici_id = ? AND harita_dosya = ?
  `).all(kullaniciId, ORTAK_DOSYA);

  const map = {};
  for (const row of rows) map[row.konu_id] = row;
  return map;
}

function konularaIlerlemeEkle(icerik, ilerleme) {
  const konular = (icerik.konular || []).map((konu) => {
    const il = ilerleme[konu.id];
    const tamamlandi = il?.durum === 'tamamlandi';
    return {
      ...konu,
      durum: tamamlandi ? 'tamamlandi' : 'bekliyor',
      tamamlanma_tarihi: il?.tamamlanma_tarihi ?? null,
    };
  });
  return { ...icerik, konular };
}

// GET /api/ortak-egitim
router.get('/', authMiddleware, (req, res) => {
  const icerik = ortakIcerikYukle();
  if (!icerik) return res.status(404).json({ hata: 'Ortak eğitim içeriği bulunamadı' });

  const ilerleme = ilerlemeHaritasi(req.kullanici.id);
  const birlesik = konularaIlerlemeEkle(icerik, ilerleme);
  const tamamlanan = birlesik.konular.filter((k) => k.durum === 'tamamlandi').length;

  res.json({
    ...birlesik,
    tamamlanan,
    toplam: birlesik.konular.length,
    yuzde: birlesik.konular.length > 0
      ? Math.round((tamamlanan / birlesik.konular.length) * 100)
      : 0,
  });
});

// POST /api/ortak-egitim/konu/:konu_id/tamamla
router.post('/konu/:konu_id/tamamla', authMiddleware, (req, res) => {
  const icerik = ortakIcerikYukle();
  if (!icerik) return res.status(404).json({ hata: 'Ortak eğitim içeriği bulunamadı' });

  const konuId = req.params.konu_id;
  if (!gecerliKonuId(konuId, icerik)) return res.status(400).json({ hata: 'Geçersiz konu' });

  const tamamlandi = req.body.tamamlandi !== false && req.body.durum !== 'bekliyor';
  const durum = tamamlandi ? 'tamamlandi' : 'bekliyor';
  const tamamlanmaTarihi = tamamlandi ? new Date().toISOString() : null;

  db.prepare(`
    INSERT INTO konu_ilerlemesi (kullanici_id, konu_id, harita_dosya, durum, tamamlanma_tarihi)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(kullanici_id, konu_id, harita_dosya) DO UPDATE SET durum = ?, tamamlanma_tarihi = ?
  `).run(
    req.kullanici.id, konuId, ORTAK_DOSYA, durum, tamamlanmaTarihi,
    durum, tamamlanmaTarihi
  );

  if (tamamlandi) {
    const baslik = konuBasligiBul(konuId, icerik);
    db.prepare("INSERT INTO aktiviteler (kullanici_id, tip, mesaj) VALUES (?, ?, ?)").run(
      req.kullanici.id,
      'ortak_egitim',
      `${req.kullanici.isim} ortak eğitimde "${baslik}" konusunu tamamladı`
    );
  }

  res.json({ mesaj: 'İlerleme güncellendi', konu_id: konuId, durum });
});

// GET /api/ortak-egitim/ilerleme/ekip
router.get('/ilerleme/ekip', authMiddleware, (req, res) => {
  const icerik = ortakIcerikYukle();
  if (!icerik) return res.status(404).json({ hata: 'Ortak eğitim içeriği bulunamadı' });

  const toplam = (icerik.konular || []).length;
  const uyeler = db.prepare(`
    SELECT k.id, k.isim, k.isim_renk, k.isim_efekt, k.isim_gizli, k.profil_foto
    FROM kullanicilar k
    WHERE k.aktif = 1
  `).all();

  const sonuc = uyeler.map((uye) => {
    const ilerleme = ilerlemeHaritasi(uye.id);
    const tamamlanan = (icerik.konular || []).filter((k) => ilerleme[k.id]?.durum === 'tamamlandi').length;
    const gosterilecekIsim = (!req.kullanici.admin && uye.isim_gizli) ? null : uye.isim;

    return {
      id: uye.id,
      isim: gosterilecekIsim,
      isim_renk: uye.isim_renk,
      isim_efekt: uye.isim_efekt,
      isim_gizli: uye.isim_gizli,
      profil_foto: uye.profil_foto,
      tamamlanan,
      toplam,
      yuzde: toplam > 0 ? Math.round((tamamlanan / toplam) * 100) : 0,
    };
  });

  res.json(sonuc);
});

module.exports = router;
