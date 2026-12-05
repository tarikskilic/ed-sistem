const express = require('express');
const { db } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const {
  gecerliGrupRolu,
  grupYonetebilir,
  birincilGrupAyarla,
  kullaniciGrupUyeligi,
} = require('../utils/grupUtils');

const router = express.Router();

function grupOzeti(grup) {
  const sayi = db.prepare(`
    SELECT COUNT(*) as sayi FROM grup_uyelikleri WHERE grup_id = ?
  `).get(grup.id);
  return { ...grup, uye_sayisi: sayi.sayi };
}

// GET /api/gruplar
router.get('/', authMiddleware, (req, res) => {
  let gruplar;
  if (req.kullanici.admin) {
    gruplar = db.prepare(`
      SELECT g.*, k.isim as olusturan_isim
      FROM gruplar g
      LEFT JOIN kullanicilar k ON g.olusturan_id = k.id
      WHERE g.aktif = 1 AND g.sistem = ?
      ORDER BY g.isim ASC
    `).all(req.aktifSistem);
  } else {
    gruplar = db.prepare(`
      SELECT g.*, gu.grup_rolu, gu.birincil, k.isim as olusturan_isim
      FROM gruplar g
      JOIN grup_uyelikleri gu ON gu.grup_id = g.id
      LEFT JOIN kullanicilar k ON g.olusturan_id = k.id
      WHERE g.aktif = 1 AND g.sistem = ? AND gu.kullanici_id = ?
      ORDER BY gu.birincil DESC, g.isim ASC
    `).all(req.aktifSistem, req.kullanici.id);
  }
  res.json(gruplar.map(grupOzeti));
});

// POST /api/gruplar
router.post('/', authMiddleware, adminMiddleware, (req, res) => {
  const isim = String(req.body.isim || '').trim();
  const aciklama = String(req.body.aciklama || '').trim();
  const renk = String(req.body.renk || '#185FA5').trim();

  if (!isim) return res.status(400).json({ hata: 'Ekip ismi gerekli' });
  if (isim.length > 80) return res.status(400).json({ hata: 'Ekip ismi en fazla 80 karakter olabilir' });

  const mevcut = db.prepare('SELECT id FROM gruplar WHERE isim = ? AND aktif = 1 AND sistem = ?').get(isim, req.aktifSistem);
  if (mevcut) return res.status(400).json({ hata: 'Bu isimde aktif bir ekip zaten var' });

  const sonuc = db.prepare(`
    INSERT INTO gruplar (isim, aciklama, renk, olusturan_id, sistem)
    VALUES (?, ?, ?, ?, ?)
  `).run(isim, aciklama || null, renk, req.kullanici.id, req.aktifSistem);

  const grup = db.prepare('SELECT * FROM gruplar WHERE id = ? AND sistem = ?').get(sonuc.lastInsertRowid, req.aktifSistem);
  res.status(201).json(grupOzeti(grup));
});

// GET /api/gruplar/:id
router.get('/:id', authMiddleware, (req, res) => {
  const grupId = parseInt(req.params.id);
  const grup = db.prepare('SELECT * FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
  if (!grup) return res.status(404).json({ hata: 'Ekip bulunamadı' });

  if (!req.kullanici.admin && !kullaniciGrupUyeligi(db, req.kullanici.id, grupId)) {
    return res.status(403).json({ hata: 'Bu gruba erişim yetkin yok' });
  }

  res.json(grupOzeti(grup));
});

// PUT /api/gruplar/:id
router.put('/:id', authMiddleware, (req, res) => {
  const grupId = parseInt(req.params.id);
  const grup = db.prepare('SELECT * FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
  if (!grup) return res.status(404).json({ hata: 'Ekip bulunamadı' });
  if (!grupYonetebilir(req.kullanici, grupId, db)) {
    return res.status(403).json({ hata: 'Ekip düzenleme yetkisi yok' });
  }

  const isim = req.body.isim !== undefined ? String(req.body.isim).trim() : grup.isim;
  const aciklama = req.body.aciklama !== undefined ? String(req.body.aciklama).trim() : grup.aciklama;
  const renk = req.body.renk !== undefined ? String(req.body.renk).trim() : grup.renk;

  if (!isim) return res.status(400).json({ hata: 'Ekip ismi gerekli' });

  if (isim !== grup.isim) {
    const mevcut = db.prepare('SELECT id FROM gruplar WHERE isim = ? AND aktif = 1 AND sistem = ? AND id != ?').get(isim, req.aktifSistem, grupId);
    if (mevcut) return res.status(400).json({ hata: 'Bu isimde aktif bir ekip zaten var' });
  }

  db.prepare('UPDATE gruplar SET isim = ?, aciklama = ?, renk = ? WHERE id = ?').run(
    isim, aciklama || null, renk, grupId
  );
  res.json(grupOzeti(db.prepare('SELECT * FROM gruplar WHERE id = ? AND sistem = ?').get(grupId, req.aktifSistem)));
});

// DELETE /api/gruplar/:id — soft delete
router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const grupId = parseInt(req.params.id);
  const grup = db.prepare('SELECT * FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
  if (!grup) return res.status(404).json({ hata: 'Ekip bulunamadı' });

  const varsayilan = db.prepare("SELECT id FROM gruplar WHERE isim = 'Genel Ekip' AND aktif = 1 AND sistem = ?").get(req.aktifSistem);
  if (varsayilan && varsayilan.id === grupId) {
    return res.status(400).json({ hata: 'Varsayılan ekip silinemez' });
  }

  const tx = db.transaction(() => {
    db.prepare('UPDATE gruplar SET aktif = 0 WHERE id = ?').run(grupId);
    db.prepare('DELETE FROM grup_uyelikleri WHERE grup_id = ?').run(grupId);
  });
  tx();
  res.json({ mesaj: 'Ekip pasifleştirildi' });
});

// GET /api/gruplar/:id/uyeler
router.get('/:id/uyeler', authMiddleware, (req, res) => {
  const grupId = parseInt(req.params.id);
  const grup = db.prepare('SELECT id FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
  if (!grup) return res.status(404).json({ hata: 'Ekip bulunamadı' });

  if (!req.kullanici.admin && !kullaniciGrupUyeligi(db, req.kullanici.id, grupId)) {
    return res.status(403).json({ hata: 'Bu gruba erişim yetkin yok' });
  }

  const uyeler = db.prepare(`
    SELECT gu.grup_rolu, gu.birincil, gu.olusturma_tarihi,
           k.id, k.isim, k.kullanici_adi, k.profil_foto, k.aktif,
           r.isim as egitim_rolu, r.renk as egitim_rol_renk
    FROM grup_uyelikleri gu
    JOIN kullanicilar k ON gu.kullanici_id = k.id
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE gu.grup_id = ?
    ORDER BY
      CASE gu.grup_rolu WHEN 'lider' THEN 0 WHEN 'mentor' THEN 1 ELSE 2 END,
      k.isim ASC
  `).all(grupId);

  res.json(uyeler);
});

// POST /api/gruplar/:id/uyeler
router.post('/:id/uyeler', authMiddleware, (req, res) => {
  const grupId = parseInt(req.params.id);
  const grup = db.prepare('SELECT * FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
  if (!grup) return res.status(404).json({ hata: 'Ekip bulunamadı' });
  if (!grupYonetebilir(req.kullanici, grupId, db)) {
    return res.status(403).json({ hata: 'Üye ekleme yetkisi yok' });
  }

  const kullaniciId = parseInt(req.body.kullanici_id);
  const grupRolu = req.body.grup_rolu || 'uye';
  const birincil = req.body.birincil ? 1 : 0;

  if (!Number.isInteger(kullaniciId) || kullaniciId <= 0) {
    return res.status(400).json({ hata: 'Geçerli kullanıcı gerekli' });
  }
  if (!gecerliGrupRolu(grupRolu)) return res.status(400).json({ hata: 'Geçersiz ekip rolü' });

  const hedef = db.prepare('SELECT id FROM kullanicilar WHERE id = ? AND aktif = 1').get(kullaniciId);
  if (!hedef) return res.status(400).json({ hata: 'Kullanıcı bulunamadı' });

  const mevcut = kullaniciGrupUyeligi(db, kullaniciId, grupId);
  if (mevcut) return res.status(400).json({ hata: 'Kullanıcı zaten bu ekipte' });

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO grup_uyelikleri (grup_id, kullanici_id, grup_rolu, birincil)
      VALUES (?, ?, ?, ?)
    `).run(grupId, kullaniciId, grupRolu, birincil);
    if (birincil) birincilGrupAyarla(db, kullaniciId, grupId);
    else {
      const baskaBirincil = db.prepare(
        'SELECT id FROM grup_uyelikleri WHERE kullanici_id = ? AND birincil = 1'
      ).get(kullaniciId);
      if (!baskaBirincil) {
        db.prepare('UPDATE grup_uyelikleri SET birincil = 1 WHERE grup_id = ? AND kullanici_id = ?')
          .run(grupId, kullaniciId);
      }
    }
  });
  tx();

  res.status(201).json({ mesaj: 'Üye gruba eklendi' });
});

// PUT /api/gruplar/:id/uyeler/:kullaniciId
router.put('/:id/uyeler/:kullaniciId', authMiddleware, (req, res) => {
  const grupId = parseInt(req.params.id);
  const kullaniciId = parseInt(req.params.kullaniciId);

  const grup = db.prepare('SELECT id FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
  if (!grup) return res.status(404).json({ hata: 'Ekip bulunamadı' });
  if (!grupYonetebilir(req.kullanici, grupId, db)) {
    return res.status(403).json({ hata: 'Üye düzenleme yetkisi yok' });
  }

  const uyelik = kullaniciGrupUyeligi(db, kullaniciId, grupId);
  if (!uyelik) return res.status(404).json({ hata: 'Üyelik bulunamadı' });

  const grupRolu = req.body.grup_rolu !== undefined ? req.body.grup_rolu : uyelik.grup_rolu;
  if (!gecerliGrupRolu(grupRolu)) return res.status(400).json({ hata: 'Geçersiz ekip rolü' });

  const birincil = req.body.birincil !== undefined ? (req.body.birincil ? 1 : 0) : uyelik.birincil;

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE grup_uyelikleri SET grup_rolu = ?, birincil = ? WHERE grup_id = ? AND kullanici_id = ?
    `).run(grupRolu, birincil, grupId, kullaniciId);
    if (birincil) birincilGrupAyarla(db, kullaniciId, grupId);
  });
  tx();

  res.json({ mesaj: 'Üyelik güncellendi' });
});

// DELETE /api/gruplar/:id/uyeler/:kullaniciId
router.delete('/:id/uyeler/:kullaniciId', authMiddleware, (req, res) => {
  const grupId = parseInt(req.params.id);
  const kullaniciId = parseInt(req.params.kullaniciId);

  const grup = db.prepare('SELECT id FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
  if (!grup) return res.status(404).json({ hata: 'Ekip bulunamadı' });
  if (!grupYonetebilir(req.kullanici, grupId, db)) {
    return res.status(403).json({ hata: 'Üye çıkarma yetkisi yok' });
  }

  const uyelik = kullaniciGrupUyeligi(db, kullaniciId, grupId);
  if (!uyelik) return res.status(404).json({ hata: 'Üyelik bulunamadı' });

  db.prepare('DELETE FROM grup_uyelikleri WHERE grup_id = ? AND kullanici_id = ?').run(grupId, kullaniciId);

  if (uyelik.birincil) {
    const yedek = db.prepare(`
      SELECT grup_id FROM grup_uyelikleri WHERE kullanici_id = ? ORDER BY olusturma_tarihi ASC LIMIT 1
    `).get(kullaniciId);
    if (yedek) {
      db.prepare('UPDATE grup_uyelikleri SET birincil = 1 WHERE grup_id = ? AND kullanici_id = ?')
        .run(yedek.grup_id, kullaniciId);
    }
  }

  res.json({ mesaj: 'Üye ekipten çıkarıldı' });
});

module.exports = router;
