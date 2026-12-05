const express = require('express');
const { db } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const {
  duyuruYayinlayabilir,
  birincilGrupId,
  grupYonetebilir,
} = require('../utils/grupUtils');

const router = express.Router();

function duyuruSorgusu(ekWhere = '', params = []) {
  return db.prepare(`
    SELECT d.*, k.isim as admin_isim, g.isim as grup_isim, g.renk as grup_renk
    FROM duyurular d
    LEFT JOIN kullanicilar k ON d.admin_id = k.id
    LEFT JOIN gruplar g ON d.grup_id = g.id
    ${ekWhere}
  `).get(...params);
}

// GET /api/duyurular/aktif
router.get('/aktif', authMiddleware, (req, res) => {
  const global = duyuruSorgusu(
    'WHERE d.aktif = 1 AND d.sistem = ? AND d.grup_id IS NULL ORDER BY d.olusturma_tarihi DESC LIMIT 1',
    [req.aktifSistem]
  );

  const birincilGrup = birincilGrupId(db, req.kullanici.id);
  const grup = birincilGrup
    ? duyuruSorgusu(
      'WHERE d.aktif = 1 AND d.sistem = ? AND d.grup_id = ? ORDER BY d.olusturma_tarihi DESC LIMIT 1',
      [req.aktifSistem, birincilGrup]
    )
    : null;

  res.json({ global: global || null, grup: grup || null });
});

// GET /api/duyurular
router.get('/', authMiddleware, adminMiddleware, (req, res) => {
  const duyurular = db.prepare(`
    SELECT d.*, k.isim as admin_isim, g.isim as grup_isim, g.renk as grup_renk
    FROM duyurular d
    LEFT JOIN kullanicilar k ON d.admin_id = k.id
    LEFT JOIN gruplar g ON d.grup_id = g.id
    WHERE d.sistem = ?
    ORDER BY d.olusturma_tarihi DESC
    LIMIT 30
  `).all(req.aktifSistem);
  res.json(duyurular);
});

// POST /api/duyurular
router.post('/', authMiddleware, (req, res) => {
  const icerik = String(req.body.icerik || '').trim();
  const grupId = req.body.grup_id ? parseInt(req.body.grup_id, 10) : null;

  if (!icerik) return res.status(400).json({ hata: 'Duyuru metni gerekli' });
  if (icerik.length > 240) return res.status(400).json({ hata: 'Duyuru en fazla 240 karakter olabilir' });
  if (!duyuruYayinlayabilir(req.kullanici, grupId, db)) {
    return res.status(403).json({ hata: 'Duyuru yayinlama yetkisi yok' });
  }

  if (grupId) {
    const grup = db.prepare('SELECT id FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
    if (!grup) return res.status(400).json({ hata: 'Gecersiz ekip' });
  }

  const tx = db.transaction(() => {
    if (grupId) {
      db.prepare(`
        UPDATE duyurular SET aktif = 0, kaldirma_tarihi = CURRENT_TIMESTAMP
        WHERE aktif = 1 AND sistem = ? AND grup_id = ?
      `).run(req.aktifSistem, grupId);
    } else {
      db.prepare(`
        UPDATE duyurular SET aktif = 0, kaldirma_tarihi = CURRENT_TIMESTAMP
        WHERE aktif = 1 AND sistem = ? AND grup_id IS NULL
      `).run(req.aktifSistem);
    }

    const sonuc = db.prepare(`
      INSERT INTO duyurular (admin_id, icerik, aktif, grup_id, sistem)
      VALUES (?, ?, 1, ?, ?)
    `).run(req.kullanici.id, icerik, grupId || null, req.aktifSistem);

    const grupIsim = grupId
      ? db.prepare('SELECT isim FROM gruplar WHERE id = ? AND sistem = ?').get(grupId, req.aktifSistem)?.isim
      : null;
    const etiket = grupIsim ? `${grupIsim} ekibi` : 'ekip';
    db.prepare(`
      INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, ?, ?, ?)
    `).run(req.kullanici.id, 'duyuru', `${req.kullanici.isim} ${etiket} duyurusu yayinladi: ${icerik}`, req.aktifSistem);

    return sonuc.lastInsertRowid;
  });

  const id = tx();
  res.status(201).json(duyuruSorgusu('WHERE d.id = ? AND d.sistem = ?', [id, req.aktifSistem]));
});

// PUT /api/duyurular/:id/kaldir
router.put('/:id/kaldir', authMiddleware, (req, res) => {
  const id = Number(req.params.id);
  const duyuru = db.prepare('SELECT * FROM duyurular WHERE id = ? AND sistem = ?').get(id, req.aktifSistem);
  if (!duyuru) return res.status(404).json({ hata: 'Duyuru bulunamadi' });

  const kaldirabilir = req.kullanici.admin
    || (duyuru.grup_id && grupYonetebilir(req.kullanici, duyuru.grup_id, db));
  if (!kaldirabilir) return res.status(403).json({ hata: 'Duyuru kaldirma yetkisi yok' });

  db.prepare(`
    UPDATE duyurular SET aktif = 0, kaldirma_tarihi = CURRENT_TIMESTAMP
    WHERE id = ? AND sistem = ?
  `).run(id, req.aktifSistem);
  res.json({ mesaj: 'Duyuru kaldirildi' });
});

module.exports = router;
