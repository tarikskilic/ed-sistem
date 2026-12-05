const express = require('express');
const { db } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const {
  gorevOlusturabilir,
  grupUyeIdleri,
  grupYonetebilir,
  liderOlduguGruplar,
} = require('../utils/grupUtils');

const router = express.Router();

const DURUM_ETIKETLERI = {
  bekliyor: 'Yapilacak',
  devam: 'Devam ediyor',
  test: 'Test edilecek',
  tamamlandi: 'Tamamlandi',
};

const GOREV_SELECT = `
  SELECT g.*, k.isim as atanan_isim, r.isim as atanan_rol,
         atayan.isim as atayan_isim,
         gr.isim as grup_isim, gr.renk as grup_renk
  FROM gorevler g
  LEFT JOIN kullanicilar k ON g.atanan_id = k.id
  LEFT JOIN kullanicilar atayan ON g.atayan_id = atayan.id
  LEFT JOIN roller r ON k.rol_id = r.id
  LEFT JOIN gruplar gr ON g.grup_id = gr.id
`;

function gorevGorebilir(kullanici, gorev) {
  if (kullanici.admin) return true;
  if (gorev.atanan_id === kullanici.id) return true;
  if (gorev.grup_id && grupYonetebilir(kullanici, gorev.grup_id, db)) return true;
  return false;
}

// GET /api/gorevler?grup_id=
router.get('/', authMiddleware, (req, res) => {
  const grupId = req.query.grup_id ? parseInt(req.query.grup_id, 10) : null;
  let gorevler;

  if (req.kullanici.admin) {
    if (grupId) {
      gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.grup_id = ? ORDER BY g.olusturma_tarihi DESC`).all(req.aktifSistem, grupId);
    } else {
      gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? ORDER BY g.olusturma_tarihi DESC`).all(req.aktifSistem);
    }
  } else {
    const liderGruplar = liderOlduguGruplar(db, req.kullanici.id).map((g) => g.id);

    if (grupId) {
      const grupta = db.prepare(
        'SELECT 1 FROM grup_uyelikleri WHERE kullanici_id = ? AND grup_id = ?'
      ).get(req.kullanici.id, grupId);
      if (!grupta && !liderGruplar.includes(grupId)) {
        return res.status(403).json({ hata: 'Bu ekibin görevlerine erişim yok' });
      }
      if (liderGruplar.includes(grupId)) {
        gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.grup_id = ? ORDER BY g.olusturma_tarihi DESC`).all(req.aktifSistem, grupId);
      } else {
        gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.grup_id = ? AND g.atanan_id = ? ORDER BY g.olusturma_tarihi DESC`)
          .all(req.aktifSistem, grupId, req.kullanici.id);
      }
    } else if (liderGruplar.length > 0) {
      const placeholders = liderGruplar.map(() => '?').join(',');
      gorevler = db.prepare(`
        ${GOREV_SELECT}
        WHERE g.sistem = ? AND (g.atanan_id = ? OR g.grup_id IN (${placeholders}))
        ORDER BY g.olusturma_tarihi DESC
      `).all(req.aktifSistem, req.kullanici.id, ...liderGruplar);
    } else {
      gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.atanan_id = ? ORDER BY g.olusturma_tarihi DESC`)
        .all(req.aktifSistem, req.kullanici.id);
    }
  }
  res.json(gorevler);
});

// POST /api/gorevler — Admin veya grup lideri
router.post('/', authMiddleware, (req, res) => {
  const { baslik, aciklama, atanan_id, atanan_ids, son_tarih, grup_id: rawGrupId } = req.body;
  const grupId = rawGrupId ? parseInt(rawGrupId, 10) : null;

  if (!gorevOlusturabilir(req.kullanici, grupId, db)) {
    return res.status(403).json({ hata: 'Görev oluşturma yetkisi yok' });
  }

  const hedefIds = Array.from(new Set(
    (Array.isArray(atanan_ids) ? atanan_ids : [atanan_id])
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0)
  ));

  if (!baslik || hedefIds.length === 0) return res.status(400).json({ hata: 'Başlık ve atanan kişi gerekli' });

  if (grupId) {
    const grup = db.prepare('SELECT id FROM gruplar WHERE id = ? AND aktif = 1 AND sistem = ?').get(grupId, req.aktifSistem);
    if (!grup) return res.status(400).json({ hata: 'Geçersiz ekip' });
    const grupUyeleri = new Set(grupUyeIdleri(db, grupId));
    if (!hedefIds.every((id) => grupUyeleri.has(id))) {
      return res.status(400).json({ hata: 'Atanan kişiler ekipte olmalı' });
    }
  }

  const hedefler = db.prepare(`
    SELECT id, isim FROM kullanicilar
    WHERE aktif = 1 AND id IN (${hedefIds.map(() => '?').join(',')})
  `).all(...hedefIds);

  if (hedefler.length !== hedefIds.length) return res.status(400).json({ hata: 'Geçersiz atanan kişi' });

  const gorevEkle = db.prepare(`
    INSERT INTO gorevler (baslik, aciklama, atanan_id, atayan_id, son_tarih, grup_id, sistem)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const bildirimEkle = db.prepare('INSERT INTO bildirimler (kullanici_id, mesaj, sistem) VALUES (?, ?, ?)');
  const aktiviteEkle = db.prepare('INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, ?, ?, ?)');

  const grupEtiketi = grupId
    ? db.prepare('SELECT isim FROM gruplar WHERE id = ? AND sistem = ?').get(grupId, req.aktifSistem)?.isim
    : null;

  const tx = db.transaction(() => {
    const gorevler = hedefler.map((hedef) => {
      const sonuc = gorevEkle.run(
        baslik, aciklama || '', hedef.id, req.kullanici.id, son_tarih || null, grupId, req.aktifSistem
      );
      const prefix = grupEtiketi ? `[${grupEtiketi}] ` : '';
      bildirimEkle.run(hedef.id, `${prefix}Size bir görev atandı: ${baslik}`, req.aktifSistem);
      return { id: sonuc.lastInsertRowid, atanan_id: hedef.id, atanan_isim: hedef.isim, atayan_isim: req.kullanici.isim };
    });

    const atananMetni = hedefler.length === 1
      ? `${hedefler[0].isim} adlı üyeye`
      : `${hedefler.map((h) => h.isim).join(', ')} adlı üyelere`;
    const grupMesaj = grupEtiketi ? ` (${grupEtiketi} ekibi)` : '';
    aktiviteEkle.run(
      req.kullanici.id, 'gorev_atandi', `"${baslik}" görevi ${atananMetni}${grupMesaj} atandı`, req.aktifSistem
    );

    return gorevler;
  });

  const gorevler = tx();
  res.status(201).json({ id: gorevler[0]?.id, gorevler, mesaj: 'Görev oluşturuldu' });
});

// PUT /api/gorevler/:id/durum
router.put('/:id/durum', authMiddleware, (req, res) => {
  const { durum } = req.body;
  const gecerliDurumlar = ['bekliyor', 'devam', 'test', 'tamamlandi'];
  if (!gecerliDurumlar.includes(durum)) return res.status(400).json({ hata: 'Geçersiz durum' });

  const gorev = db.prepare('SELECT * FROM gorevler WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!gorev) return res.status(404).json({ hata: 'Görev bulunamadı' });
  if (!req.kullanici.admin && gorev.atanan_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Yetki yok' });
  }

  if (gorev.durum === durum) {
    return res.json({ mesaj: 'Durum guncellendi' });
  }

  db.prepare(`
    UPDATE gorevler 
    SET durum = ?,
        tamamlanma_tarihi = CASE WHEN ? = 'tamamlandi' THEN datetime('now', 'localtime') ELSE NULL END
    WHERE id = ? AND sistem = ?
  `).run(durum, durum, req.params.id, req.aktifSistem);
  const durumEtiketi = DURUM_ETIKETLERI[durum] || durum;
  const mesaj = `${req.kullanici.isim} "${gorev.baslik}" gorevini ${durumEtiketi} durumuna tasidi`;

  db.prepare('INSERT INTO aktiviteler (kullanici_id, tip, mesaj, kaynak_turu, kaynak_id, sistem) VALUES (?, ?, ?, ?, ?, ?)').run(
    req.kullanici.id, 'gorev_durum', mesaj, 'gorev', gorev.id, req.aktifSistem
  );

  const bildirimAlicilari = new Set([gorev.atanan_id, gorev.atayan_id].filter(Boolean));
  const adminler = db.prepare('SELECT id FROM kullanicilar WHERE admin = 1 AND aktif = 1').all();
  adminler.forEach((admin) => bildirimAlicilari.add(admin.id));
  bildirimAlicilari.delete(req.kullanici.id);

  const bildirimEkle = db.prepare('INSERT INTO bildirimler (kullanici_id, mesaj, sistem) VALUES (?, ?, ?)');
  for (const aliciId of bildirimAlicilari) {
    bildirimEkle.run(aliciId, mesaj, req.aktifSistem);
  }

  res.json({ mesaj: 'Durum güncellendi' });
});

// DELETE /api/gorevler/:id
router.delete('/:id', authMiddleware, (req, res) => {
  const gorev = db.prepare('SELECT * FROM gorevler WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!gorev) return res.status(404).json({ hata: 'Görev bulunamadı' });

  const silebilir = req.kullanici.admin
    || (gorev.grup_id && grupYonetebilir(req.kullanici, gorev.grup_id, db));
  if (!silebilir) return res.status(403).json({ hata: 'Görev silme yetkisi yok' });

  db.prepare("DELETE FROM yorumlar WHERE kaynak_turu = 'gorev' AND kaynak_id = ?").run(req.params.id);
  db.prepare('DELETE FROM gorevler WHERE id = ? AND sistem = ?').run(req.params.id, req.aktifSistem);
  res.json({ mesaj: 'Görev silindi' });
});

// GET /api/gorevler/:id/yorumlar
router.get('/:id/yorumlar', authMiddleware, (req, res) => {
  const gorevId = parseInt(req.params.id);
  const gorev = db.prepare('SELECT * FROM gorevler WHERE id = ? AND sistem = ?').get(gorevId, req.aktifSistem);
  if (!gorev) return res.status(404).json({ hata: 'Görev bulunamadı' });
  if (!gorevGorebilir(req.kullanici, gorev)) return res.status(403).json({ hata: 'Yetki yok' });

  const yorumlar = db.prepare(`
    SELECT y.id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           k.isim, k.profil_foto, k.isim_renk, k.isim_efekt
    FROM yorumlar y
    JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.kaynak_turu = 'gorev' AND y.kaynak_id = ?
    ORDER BY y.olusturma_tarihi ASC
  `).all(gorevId);
  res.json(yorumlar);
});

// POST /api/gorevler/:id/yorumlar
router.post('/:id/yorumlar', authMiddleware, (req, res) => {
  const gorevId = parseInt(req.params.id);
  const gorev = db.prepare('SELECT * FROM gorevler WHERE id = ? AND sistem = ?').get(gorevId, req.aktifSistem);
  if (!gorev) return res.status(404).json({ hata: 'Görev bulunamadı' });
  if (!gorevGorebilir(req.kullanici, gorev)) return res.status(403).json({ hata: 'Yetki yok' });

  const icerik = String(req.body.icerik || '').trim();
  if (!icerik) return res.status(400).json({ hata: 'Yorum içeriği gerekli' });
  if (icerik.length > 500) return res.status(400).json({ hata: 'Yorum en fazla 500 karakter olabilir' });

  const sonuc = db.prepare(
    `INSERT INTO yorumlar (kullanici_id, kaynak_turu, kaynak_id, icerik) VALUES (?, 'gorev', ?, ?)`
  ).run(req.kullanici.id, gorevId, icerik);

  const yorum = db.prepare(`
    SELECT y.id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           k.isim, k.profil_foto, k.isim_renk, k.isim_efekt
    FROM yorumlar y JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.id = ?
  `).get(sonuc.lastInsertRowid);
  res.status(201).json(yorum);
});

// DELETE /api/gorevler/:id/yorumlar/:yorumId
router.delete('/:id/yorumlar/:yorumId', authMiddleware, (req, res) => {
  const yorum = db.prepare(
    `SELECT * FROM yorumlar WHERE id = ? AND kaynak_turu = 'gorev' AND kaynak_id = ?`
  ).get(req.params.yorumId, req.params.id);
  if (!yorum) return res.status(404).json({ hata: 'Yorum bulunamadı' });
  if (!req.kullanici.admin && yorum.kullanici_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Yetki yok' });
  }
  db.prepare('DELETE FROM yorumlar WHERE id = ?').run(req.params.yorumId);
  res.json({ mesaj: 'Yorum silindi' });
});

module.exports = router;
