const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const { sistemeGirebilirMi } = require('../utils/sistemler');

const router = express.Router();

function sistemBildirimAlicilari(gonderenId, sistem) {
  return db.prepare(`
    SELECT id, admin, ana_admin, baba_admin, sistem_yetkileri
    FROM kullanicilar
    WHERE aktif = 1 AND id != ?
  `).all(gonderenId).filter((uye) => sistemeGirebilirMi(uye, sistem));
}

const uploadDir = path.join(__dirname, '..', 'uploads', 'kaynaklar');
fs.mkdirSync(uploadDir, { recursive: true });
const izinliUzantilar = new Set([
  '.pdf',
  '.doc', '.docx',
  '.xls', '.xlsx',
  '.ppt', '.pptx',
  '.txt', '.csv',
  '.zip', '.rar', '.7z',
  '.jpg', '.jpeg', '.png', '.gif', '.webp',
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const safeBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'kaynak';
    cb(null, `kaynak_${req.kullanici.id}_${Date.now()}_${safeBase}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!izinliUzantilar.has(ext)) {
      return cb(new Error('Bu dosya türü desteklenmiyor. PDF, Word, Excel, PowerPoint, resim veya arşiv yükleyebilirsin.'));
    }
    cb(null, true);
  },
});

function tekDosyaYukle(req, res, next) {
  upload.single('dosya')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ hata: 'Dosya en fazla 50MB olabilir' });
    }
    return res.status(400).json({ hata: err.message || 'Dosya yüklenemedi' });
  });
}

function cokluDosyaYukle(req, res, next) {
  upload.array('dosyalar', 20)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ hata: 'Dosya en fazla 50MB olabilir' });
    }
    return res.status(400).json({ hata: err.message || 'Dosya yüklenemedi' });
  });
}

function kategoriTemizle(kategori) {
  const temiz = String(kategori || 'Genel').trim();
  return temiz.slice(0, 40) || 'Genel';
}

function dosyalariEkle(kaynaklar) {
  if (kaynaklar.length === 0) return kaynaklar;
  const ids = kaynaklar.map((kaynak) => kaynak.id);
  const dosyalar = db.prepare(`
    SELECT * FROM kaynak_dosyalari
    WHERE kaynak_id IN (${ids.map(() => '?').join(',')})
    ORDER BY id ASC
  `).all(...ids);

  const dosyaHarita = dosyalar.reduce((acc, dosya) => {
    if (!acc[dosya.kaynak_id]) acc[dosya.kaynak_id] = [];
    acc[dosya.kaynak_id].push(dosya);
    return acc;
  }, {});

  return kaynaklar.map((kaynak) => ({
    ...kaynak,
    dosyalar: dosyaHarita[kaynak.id] || (kaynak.url?.startsWith('/uploads')
      ? [{ id: `legacy-${kaynak.id}`, kaynak_id: kaynak.id, dosya_adi: kaynak.baslik, url: kaynak.url, boyut: 0 }]
      : []),
  }));
}

router.get('/', authMiddleware, (req, res) => {
  const kaynaklar = db.prepare(`
    SELECT k.*, u.isim as ekleyen_isim, u.isim_gizli as ekleyen_gizli, r.isim as rol_isim
    FROM kaynaklar k
    JOIN kullanicilar u ON k.ekleyen_id = u.id
    LEFT JOIN roller r ON u.rol_id = r.id
    WHERE k.sistem = ?
    ORDER BY k.olusturma_tarihi DESC
  `).all(req.aktifSistem);

  const gorunurKaynaklar = kaynaklar.map((kaynak) => ({
    ...kaynak,
    ekleyen_isim: (!req.kullanici.admin && kaynak.ekleyen_gizli && kaynak.ekleyen_id !== req.kullanici.id)
      ? null
      : kaynak.ekleyen_isim,
  }));

  res.json(dosyalariEkle(gorunurKaynaklar));
});

router.post('/coklu', authMiddleware, cokluDosyaYukle, (req, res) => {
  const baslik = String(req.body.baslik || '').trim();
  const kategori = kategoriTemizle(req.body.kategori);
  const aciklama = String(req.body.aciklama || '').trim();
  const dosyalar = req.files || [];

  if (!baslik || dosyalar.length === 0) {
    dosyalar.forEach((dosya) => fs.rmSync(dosya.path, { force: true }));
    return res.status(400).json({ hata: 'Başlık ve dosya gerekli' });
  }

  let kaynakId;
  try {
    const tx = db.transaction(() => {
      const ilkUrl = `/uploads/kaynaklar/${dosyalar[0].filename}`;
      const sonuc = db.prepare(`
        INSERT INTO kaynaklar (ekleyen_id, baslik, url, kategori, aciklama, sistem)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(req.kullanici.id, baslik, ilkUrl, kategori, aciklama, req.aktifSistem);

      const dosyaEkle = db.prepare(`
        INSERT INTO kaynak_dosyalari (kaynak_id, dosya_adi, url, boyut)
        VALUES (?, ?, ?, ?)
      `);
      dosyalar.forEach((dosya) => {
        dosyaEkle.run(
          sonuc.lastInsertRowid,
          dosya.originalname,
          `/uploads/kaynaklar/${dosya.filename}`,
          dosya.size || 0
        );
      });
      return sonuc.lastInsertRowid;
    });
    kaynakId = tx();
  } catch {
    dosyalar.forEach((dosya) => fs.rmSync(dosya.path, { force: true }));
    return res.status(500).json({ hata: 'Kaynak kaydedilemedi' });
  }

  const kaynak = db.prepare(`
    SELECT k.*, u.isim as ekleyen_isim, u.isim_gizli as ekleyen_gizli, r.isim as rol_isim
    FROM kaynaklar k
    JOIN kullanicilar u ON k.ekleyen_id = u.id
    LEFT JOIN roller r ON u.rol_id = r.id
    WHERE k.id = ? AND k.sistem = ?
  `).get(kaynakId, req.aktifSistem);

  const bildirimEkle = db.prepare('INSERT INTO bildirimler (kullanici_id, mesaj, sistem) VALUES (?, ?, ?)');
  const uyeler = sistemBildirimAlicilari(req.kullanici.id, req.aktifSistem);
  for (const uye of uyeler) {
    bildirimEkle.run(uye.id, `${req.kullanici.isim} yeni kaynak ekledi: ${baslik}`, req.aktifSistem);
  }
  db.prepare(`
    INSERT INTO aktiviteler (kullanici_id, tip, mesaj, kaynak_turu, kaynak_id, sistem)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    req.kullanici.id,
    'kaynak',
    `${req.kullanici.isim} yeni kaynak ekledi: ${baslik}`,
    'kaynak',
    kaynakId,
    req.aktifSistem
  );

  res.status(201).json(dosyalariEkle([kaynak])[0]);
});

router.post('/', authMiddleware, tekDosyaYukle, (req, res) => {
  const baslik = String(req.body.baslik || '').trim();
  const kategori = kategoriTemizle(req.body.kategori);
  const aciklama = String(req.body.aciklama || '').trim();
  let url = String(req.body.url || '').trim();

  if (req.file) {
    url = `/uploads/kaynaklar/${req.file.filename}`;
  }

  if (!baslik || !url) return res.status(400).json({ hata: 'Başlık ve link veya dosya gerekli' });
  if (!req.file && !/^https?:\/\//i.test(url)) {
    return res.status(400).json({ hata: 'Link http:// veya https:// ile başlamalı' });
  }

  let sonuc;
  try {
    sonuc = db.prepare(`
      INSERT INTO kaynaklar (ekleyen_id, baslik, url, kategori, aciklama, sistem)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(req.kullanici.id, baslik, url, kategori, aciklama, req.aktifSistem);
  } catch {
    if (req.file) fs.rmSync(req.file.path, { force: true });
    return res.status(500).json({ hata: 'Kaynak kaydedilemedi' });
  }

  const kaynak = db.prepare(`
    SELECT k.*, u.isim as ekleyen_isim, u.isim_gizli as ekleyen_gizli, r.isim as rol_isim
    FROM kaynaklar k
    JOIN kullanicilar u ON k.ekleyen_id = u.id
    LEFT JOIN roller r ON u.rol_id = r.id
    WHERE k.id = ? AND k.sistem = ?
  `).get(sonuc.lastInsertRowid, req.aktifSistem);

  if (req.file) {
    db.prepare(`
      INSERT INTO kaynak_dosyalari (kaynak_id, dosya_adi, url, boyut)
      VALUES (?, ?, ?, ?)
    `).run(kaynak.id, req.file.originalname, url, req.file.size || 0);
  }

  const bildirimEkle = db.prepare('INSERT INTO bildirimler (kullanici_id, mesaj, sistem) VALUES (?, ?, ?)');
  const uyeler = sistemBildirimAlicilari(req.kullanici.id, req.aktifSistem);
  for (const uye of uyeler) {
    bildirimEkle.run(uye.id, `${req.kullanici.isim} yeni kaynak ekledi: ${baslik}`, req.aktifSistem);
  }
  db.prepare(`
    INSERT INTO aktiviteler (kullanici_id, tip, mesaj, kaynak_turu, kaynak_id, sistem)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    req.kullanici.id,
    'kaynak',
    `${req.kullanici.isim} yeni kaynak ekledi: ${baslik}`,
    'kaynak',
    kaynak.id,
    req.aktifSistem
  );

  res.status(201).json(dosyalariEkle([kaynak])[0]);
});

router.delete('/:id', authMiddleware, (req, res) => {
  const kaynak = db.prepare('SELECT * FROM kaynaklar WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!kaynak) return res.status(404).json({ hata: 'Kaynak bulunamadı' });
  if (!req.kullanici.admin && kaynak.ekleyen_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Bu kaynağı silme yetkin yok' });
  }

  const sil = db.transaction(() => {
    const dosyalar = db.prepare('SELECT url FROM kaynak_dosyalari WHERE kaynak_id = ?').all(req.params.id);
    db.prepare("DELETE FROM yorumlar WHERE kaynak_turu = 'kaynak' AND kaynak_id = ?").run(req.params.id);
    db.prepare("DELETE FROM aktiviteler WHERE kaynak_turu = 'kaynak' AND kaynak_id = ? AND sistem = ?").run(req.params.id, req.aktifSistem);
    db.prepare('DELETE FROM kaynak_dosyalari WHERE kaynak_id = ?').run(req.params.id);
    db.prepare('DELETE FROM kaynaklar WHERE id = ? AND sistem = ?').run(req.params.id, req.aktifSistem);
    // Dosya silme işlemini transaction DIŞINA bırak: yol listesini topla, DB commit
    // sonrası diskten sil. Aksi halde fs hatası transaction'ı geri alır / 500 üretir.
    const silinecekUrller = dosyalar.map((d) => d.url);
    if (kaynak.url) silinecekUrller.push(kaynak.url);
    return silinecekUrller;
  });

  const silinecekUrller = sil();

  // DB transaction commit edildi; dosyaları şimdi sil. Dosya hatası isteği bozmasın.
  for (const url of silinecekUrller) {
    if (url?.startsWith('/uploads/kaynaklar/')) {
      try {
        fs.rmSync(path.join(__dirname, '..', url.replace('/uploads/', 'uploads/')), { force: true });
      } catch {}
    }
  }

  res.json({ mesaj: 'Kaynak silindi' });
});

// GET /api/kaynaklar/:id/yorumlar
router.get('/:id/yorumlar', authMiddleware, (req, res) => {
  const kaynakId = parseInt(req.params.id);
  const kaynak = db.prepare('SELECT id FROM kaynaklar WHERE id = ? AND sistem = ?').get(kaynakId, req.aktifSistem);
  if (!kaynak) return res.status(404).json({ hata: 'Kaynak bulunamadı' });

  const yorumlar = db.prepare(`
    SELECT y.id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           k.isim, k.profil_foto, k.isim_renk, k.isim_efekt
    FROM yorumlar y
    JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.kaynak_turu = 'kaynak' AND y.kaynak_id = ?
    ORDER BY y.olusturma_tarihi ASC
  `).all(kaynakId);

  res.json(yorumlar);
});

// POST /api/kaynaklar/:id/yorumlar
router.post('/:id/yorumlar', authMiddleware, (req, res) => {
  const kaynakId = parseInt(req.params.id);
  const kaynak = db.prepare('SELECT id FROM kaynaklar WHERE id = ? AND sistem = ?').get(kaynakId, req.aktifSistem);
  if (!kaynak) return res.status(404).json({ hata: 'Kaynak bulunamadı' });

  const icerik = String(req.body.icerik || '').trim();
  if (!icerik) return res.status(400).json({ hata: 'Yorum içeriği gerekli' });
  if (icerik.length > 500) return res.status(400).json({ hata: 'Yorum en fazla 500 karakter olabilir' });

  const sonuc = db.prepare(
    `INSERT INTO yorumlar (kullanici_id, kaynak_turu, kaynak_id, icerik) VALUES (?, 'kaynak', ?, ?)`
  ).run(req.kullanici.id, kaynakId, icerik);

  const yorum = db.prepare(`
    SELECT y.id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           k.isim, k.profil_foto, k.isim_renk, k.isim_efekt
    FROM yorumlar y
    JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.id = ?
  `).get(sonuc.lastInsertRowid);

  res.status(201).json(yorum);
});

// DELETE /api/kaynaklar/:id/yorumlar/:yorumId
router.delete('/:id/yorumlar/:yorumId', authMiddleware, (req, res) => {
  const yorum = db.prepare(
    `SELECT * FROM yorumlar WHERE id = ? AND kaynak_turu = 'kaynak' AND kaynak_id = ?`
  ).get(req.params.yorumId, req.params.id);
  if (!yorum) return res.status(404).json({ hata: 'Yorum bulunamadı' });
  if (!req.kullanici.admin && yorum.kullanici_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Yetki yok' });
  }

  db.prepare('DELETE FROM yorumlar WHERE id = ?').run(req.params.yorumId);
  res.json({ mesaj: 'Yorum silindi' });
});

module.exports = router;
