const express = require('express');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const { sistemeGirebilirMi } = require('../utils/sistemler');
const { yorumMaskele } = require('../utils/yorum');

const router = express.Router();

function bildirimAlicilar(isteyenId, sistem) {
  const birincil = db.prepare(`
    SELECT grup_id FROM grup_uyelikleri WHERE kullanici_id = ? AND birincil = 1 LIMIT 1
  `).get(isteyenId);

  const filtrele = (uyeler) => uyeler.filter((uye) => sistemeGirebilirMi(uye, sistem));

  if (!birincil?.grup_id) {
    return filtrele(db.prepare(`
      SELECT id, admin, ana_admin, baba_admin, sistem_yetkileri
      FROM kullanicilar
      WHERE aktif = 1 AND id != ?
    `).all(isteyenId));
  }

  return filtrele(db.prepare(`
    SELECT k.id, k.admin, k.ana_admin, k.baba_admin, k.sistem_yetkileri FROM kullanicilar k
    JOIN grup_uyelikleri gu ON gu.kullanici_id = k.id
    WHERE gu.grup_id = ? AND k.aktif = 1 AND k.id != ?
  `).all(birincil.grup_id, isteyenId));
}

function konuMesaji(talep) {
  return talep.konu_baslik + (talep.faz_baslik ? ` (${talep.faz_baslik})` : '');
}

// LIKE joker karakterlerini (% _ \) kaçışlar — başlık bunları içerse bile
// kalıbın yanlış eşleşmesini önler (ESCAPE '\' ile birlikte kullanılır).
function likeKac(s) {
  return String(s).replace(/[\\%_]/g, (c) => `\\${c}`);
}

router.get('/', authMiddleware, (req, res) => {
  const talepler = db.prepare(`
    SELECT y.*, i.isim as isteyen_isim, i.isim_renk as isteyen_isim_renk, i.isim_efekt as isteyen_isim_efekt, i.isim_gizli as isteyen_gizli,
           h.isim as yardimci_isim, h.isim_renk as yardimci_isim_renk, h.isim_efekt as yardimci_isim_efekt, h.isim_gizli as yardimci_gizli,
           r.isim as isteyen_rol, r.renk as isteyen_rol_renk
    FROM yardim_talepleri y
    JOIN kullanicilar i ON y.isteyen_id = i.id
    LEFT JOIN kullanicilar h ON y.yardimci_id = h.id
    LEFT JOIN roller r ON i.rol_id = r.id
    WHERE y.sistem = ?
    ORDER BY CASE y.durum WHEN 'acik' THEN 0 WHEN 'yardim_ediliyor' THEN 1 ELSE 2 END,
             y.olusturma_tarihi DESC
    LIMIT 100
  `).all(req.aktifSistem);

  res.json(talepler.map((talep) => ({
    ...talep,
    isteyen_isim: (!req.kullanici.admin && talep.isteyen_gizli && talep.isteyen_id !== req.kullanici.id) ? null : talep.isteyen_isim,
    yardimci_isim: (!req.kullanici.admin && talep.yardimci_gizli && talep.yardimci_id !== req.kullanici.id) ? null : talep.yardimci_isim,
  })));
});

router.post('/', authMiddleware, (req, res) => {
  const konuBaslik = String(req.body.konu_baslik || '').trim();
  const konuId = req.body.konu_id ? String(req.body.konu_id) : null;
  const fazBaslik = req.body.faz_baslik ? String(req.body.faz_baslik).trim() : null;
  const aciklama = String(req.body.aciklama || '').trim();

  if (!konuBaslik) return res.status(400).json({ hata: 'Konu bilgisi gerekli' });
  if (!aciklama) return res.status(400).json({ hata: 'Nerede takıldığını kısaca açıkla' });
  if (aciklama.length > 500) return res.status(400).json({ hata: 'Açıklama en fazla 500 karakter olabilir' });

  // Mükerrer engeli: aynı konu için kullanıcının zaten kapanmamış (açık /
  // yardım ediliyor) bir talebi varsa yenisini açma (bildirim seli + kopya kayıt).
  if (konuId) {
    const acik = db.prepare(`
      SELECT id FROM yardim_talepleri
      WHERE isteyen_id = ? AND konu_id = ? AND sistem = ? AND durum != 'kapandi'
      LIMIT 1
    `).get(req.kullanici.id, konuId, req.aktifSistem);
    if (acik) return res.status(409).json({ hata: 'Bu konu için zaten açık bir yardım talebin var', talepId: acik.id });
  }

  const sonuc = db.prepare(`
    INSERT INTO yardim_talepleri (isteyen_id, konu_id, konu_baslik, faz_baslik, aciklama, sistem)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(req.kullanici.id, konuId, konuBaslik, fazBaslik, aciklama, req.aktifSistem);

  const talep = db.prepare('SELECT * FROM yardim_talepleri WHERE id = ? AND sistem = ?').get(sonuc.lastInsertRowid, req.aktifSistem);
  const mesaj = `${req.kullanici.isim} yardim istedi: ${konuMesaji(talep)}`;
  const bildirimEkle = db.prepare('INSERT INTO bildirimler (kullanici_id, mesaj, sistem) VALUES (?, ?, ?)');
  for (const uye of bildirimAlicilar(req.kullanici.id, req.aktifSistem)) {
    bildirimEkle.run(uye.id, mesaj, req.aktifSistem);
  }

  db.prepare('INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, ?, ?, ?)').run(
    req.kullanici.id, 'yardim', mesaj, req.aktifSistem
  );

  res.status(201).json(talep);
});

router.put('/:id/ustlen', authMiddleware, (req, res) => {
  const talep = db.prepare('SELECT * FROM yardim_talepleri WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!talep) return res.status(404).json({ hata: 'Yardim talebi bulunamadi' });
  if (talep.isteyen_id === req.kullanici.id) return res.status(400).json({ hata: 'Kendi talebini ustlenemezsin' });
  if (talep.durum === 'kapandi') return res.status(400).json({ hata: 'Bu talep kapandi' });

  db.prepare(`
    UPDATE yardim_talepleri SET yardimci_id = ?, durum = 'yardim_ediliyor'
    WHERE id = ? AND sistem = ?
  `).run(req.kullanici.id, req.params.id, req.aktifSistem);

  db.prepare('INSERT INTO bildirimler (kullanici_id, mesaj, sistem) VALUES (?, ?, ?)').run(
    talep.isteyen_id,
    `${req.kullanici.isim} yardim talebini ustlendi: ${konuMesaji(talep)}`,
    req.aktifSistem
  );

  res.json({ mesaj: 'Yardim talebi ustlenildi' });
});

router.put('/:id/kapat', authMiddleware, (req, res) => {
  const talep = db.prepare('SELECT * FROM yardim_talepleri WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!talep) return res.status(404).json({ hata: 'Yardim talebi bulunamadi' });
  if (!req.kullanici.admin && talep.isteyen_id !== req.kullanici.id && talep.yardimci_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Bu talebi kapatma yetkin yok' });
  }

  db.prepare(`
    UPDATE yardim_talepleri SET durum = 'kapandi', kapanma_tarihi = CURRENT_TIMESTAMP
    WHERE id = ? AND sistem = ?
  `).run(req.params.id, req.aktifSistem);

  res.json({ mesaj: 'Yardim talebi kapatildi' });
});

router.delete('/:id', authMiddleware, (req, res) => {
  const talep = db.prepare('SELECT * FROM yardim_talepleri WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!talep) return res.status(404).json({ hata: 'Yardim talebi bulunamadi' });
  if (!req.kullanici.admin && talep.isteyen_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Bu yardim talebini silme yetkin yok' });
  }

  const sil = db.transaction(() => {
    db.prepare("DELETE FROM yorumlar WHERE kaynak_turu = 'yardim' AND kaynak_id = ?").run(req.params.id);
    // Aktivite mesajı "... yardim istedi: <konu (faz)>" biçiminde yazılır;
    // tam sonek ile eşleştir (yalnız başlık substring'i ile DEĞİL) — aynı
    // kullanıcının başka talebini yanlışlıkla silmemek için.
    const izSoneki = `yardim istedi: ${konuMesaji(talep)}`;
    db.prepare(`
      DELETE FROM aktiviteler
      WHERE tip = 'yardim'
        AND kullanici_id = ?
        AND sistem = ?
        AND mesaj LIKE ? ESCAPE '\\'
    `).run(talep.isteyen_id, req.aktifSistem, `%${likeKac(izSoneki)}`);
    db.prepare('DELETE FROM yardim_talepleri WHERE id = ? AND sistem = ?').run(req.params.id, req.aktifSistem);
  });

  sil();
  res.json({ mesaj: 'Yardim talebi silindi' });
});

router.get('/:id/yorumlar', authMiddleware, (req, res) => {
  const talepId = parseInt(req.params.id);
  const talep = db.prepare('SELECT id FROM yardim_talepleri WHERE id = ? AND sistem = ?').get(talepId, req.aktifSistem);
  if (!talep) return res.status(404).json({ hata: 'Yardim talebi bulunamadi' });
  const yorumlar = db.prepare(`
    SELECT y.id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           k.isim, k.profil_foto, k.isim_renk, k.isim_efekt, k.isim_gizli
    FROM yorumlar y
    JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.kaynak_turu = 'yardim' AND y.kaynak_id = ?
    ORDER BY y.olusturma_tarihi ASC
  `).all(talepId);
  res.json(yorumlar.map((yorum) => yorumMaskele(yorum, req.kullanici)));
});

router.post('/:id/yorumlar', authMiddleware, (req, res) => {
  const talepId = parseInt(req.params.id);
  const talep = db.prepare('SELECT id FROM yardim_talepleri WHERE id = ? AND sistem = ?').get(talepId, req.aktifSistem);
  if (!talep) return res.status(404).json({ hata: 'Yardim talebi bulunamadi' });
  const icerik = String(req.body.icerik || '').trim();
  if (!icerik) return res.status(400).json({ hata: 'Yorum icerigi gerekli' });
  if (icerik.length > 500) return res.status(400).json({ hata: 'Yorum en fazla 500 karakter olabilir' });
  const sonuc = db.prepare(
    `INSERT INTO yorumlar (kullanici_id, kaynak_turu, kaynak_id, icerik) VALUES (?, 'yardim', ?, ?)`
  ).run(req.kullanici.id, talepId, icerik);
  const yorum = db.prepare(`
    SELECT y.id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           k.isim, k.profil_foto, k.isim_renk, k.isim_efekt, k.isim_gizli
    FROM yorumlar y JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.id = ?
  `).get(sonuc.lastInsertRowid);
  // Yazan kendisi olduğundan maskeleme uygulanmaz; yine de isim_gizli alanını ayıkla.
  res.status(201).json(yorumMaskele(yorum, req.kullanici));
});

router.delete('/:id/yorumlar/:yorumId', authMiddleware, (req, res) => {
  const talep = db.prepare('SELECT id FROM yardim_talepleri WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!talep) return res.status(404).json({ hata: 'Yardim talebi bulunamadi' });

  const yorum = db.prepare(
    `SELECT * FROM yorumlar WHERE id = ? AND kaynak_turu = 'yardim' AND kaynak_id = ?`
  ).get(req.params.yorumId, req.params.id);
  if (!yorum) return res.status(404).json({ hata: 'Yorum bulunamadi' });
  if (!req.kullanici.admin && yorum.kullanici_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Yetki yok' });
  }
  db.prepare('DELETE FROM yorumlar WHERE id = ?').run(req.params.yorumId);
  res.json({ mesaj: 'Yorum silindi' });
});

module.exports = router;
