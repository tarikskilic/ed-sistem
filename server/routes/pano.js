const express = require('express');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

const RENKLER = new Set(['#FEF3C7', '#DCFCE7', '#DBEAFE', '#FCE7F3', '#EDE9FE', '#FFEDD5']);
const REAKSIYONLAR = new Set(['👍', '✅', '💡', '🔥']);

function notlaraReaksiyonEkle(notlar, kullaniciId) {
  if (!notlar.length) return notlar;
  const ids = notlar.map((not) => not.id);
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT not_id, reaksiyon, COUNT(*) as sayi,
           MAX(CASE WHEN kullanici_id = ? THEN 1 ELSE 0 END) as benim
    FROM pano_reaksiyonlari
    WHERE not_id IN (${placeholders})
    GROUP BY not_id, reaksiyon
  `).all(kullaniciId, ...ids);

  const map = {};
  for (const row of rows) {
    if (!map[row.not_id]) map[row.not_id] = {};
    map[row.not_id][row.reaksiyon] = { sayi: row.sayi, benim: Boolean(row.benim) };
  }

  return notlar.map((not) => ({ ...not, reaksiyonlar: map[not.id] || {} }));
}

function notlaraYorumEkle(notlar, kullanici) {
  if (!notlar.length) return notlar;
  const ids = notlar.map((not) => not.id);
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT y.id, y.kaynak_id as not_id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           CASE WHEN k.isim_gizli = 1 AND k.id != ? AND ? != 1 THEN NULL ELSE k.isim END as isim,
           k.isim_renk, k.isim_efekt, k.profil_foto
    FROM yorumlar y
    JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.kaynak_turu = 'pano_notu' AND y.kaynak_id IN (${placeholders})
    ORDER BY y.olusturma_tarihi ASC
  `).all(kullanici.id, kullanici.admin ? 1 : 0, ...ids);

  const map = {};
  for (const row of rows) {
    if (!map[row.not_id]) map[row.not_id] = [];
    map[row.not_id].push(row);
  }

  return notlar.map((not) => ({ ...not, yorumlar: map[not.id] || [] }));
}

function okunmaKaydet(kullaniciId, sistem) {
  db.prepare(`
    INSERT INTO pano_okunma (kullanici_id, sistem, son_okuma_tarihi)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(kullanici_id, sistem) DO UPDATE SET son_okuma_tarihi = CURRENT_TIMESTAMP
  `).run(kullaniciId, sistem);
}

router.get('/', authMiddleware, (req, res) => {
  const notlar = db.prepare(`
    SELECT p.id, p.kullanici_id, p.icerik, p.renk, p.sabit, p.olusturma_tarihi,
           CASE WHEN k.isim_gizli = 1 AND k.id != ? AND ? != 1 THEN NULL ELSE k.isim END as yazar_isim,
           k.isim_renk as yazar_isim_renk, k.isim_efekt as yazar_isim_efekt,
           k.isim_gizli as yazar_isim_gizli, k.admin as yazar_admin, r.isim as rol_isim, r.renk as rol_renk
    FROM pano_notlari p
    JOIN kullanicilar k ON p.kullanici_id = k.id
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE p.sistem = ?
    ORDER BY p.sabit DESC, p.olusturma_tarihi DESC
  `).all(req.kullanici.id, req.kullanici.admin ? 1 : 0, req.aktifSistem);

  okunmaKaydet(req.kullanici.id, req.aktifSistem);
  const reaksiyonluNotlar = notlaraReaksiyonEkle(notlar, req.kullanici.id);
  res.json(notlaraYorumEkle(reaksiyonluNotlar, req.kullanici));
});

router.get('/okunmamis', authMiddleware, (req, res) => {
  const okuma = db.prepare('SELECT son_okuma_tarihi FROM pano_okunma WHERE kullanici_id = ? AND sistem = ?').get(req.kullanici.id, req.aktifSistem);
  const params = okuma ? [req.kullanici.id, req.aktifSistem, okuma.son_okuma_tarihi] : [req.kullanici.id, req.aktifSistem];
  const sorgu = okuma
    ? `SELECT COUNT(*) as sayi FROM pano_notlari WHERE kullanici_id != ? AND sistem = ? AND olusturma_tarihi > ?`
    : `SELECT COUNT(*) as sayi FROM pano_notlari WHERE kullanici_id != ? AND sistem = ?`;

  const sonuc = db.prepare(sorgu).get(...params);
  res.json({ sayi: sonuc.sayi });
});

router.post('/', authMiddleware, (req, res) => {
  const icerik = String(req.body.icerik || '').trim();
  const renk = RENKLER.has(req.body.renk) ? req.body.renk : '#FEF3C7';

  if (!icerik) return res.status(400).json({ hata: 'Not icerigi gerekli' });
  if (icerik.length > 500) return res.status(400).json({ hata: 'Not en fazla 500 karakter olabilir' });

  const sonuc = db.prepare(`
    INSERT INTO pano_notlari (kullanici_id, icerik, renk, sistem)
    VALUES (?, ?, ?, ?)
  `).run(req.kullanici.id, icerik, renk, req.aktifSistem);

  db.prepare(`
    INSERT INTO aktiviteler (kullanici_id, tip, mesaj, kaynak_turu, kaynak_id, sistem)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(req.kullanici.id, 'pano', `${req.kullanici.isim} panoya yeni bir not birakti`, 'pano_notu', sonuc.lastInsertRowid, req.aktifSistem);

  const not = db.prepare(`
    SELECT p.id, p.kullanici_id, p.icerik, p.renk, p.sabit, p.olusturma_tarihi,
           k.isim as yazar_isim, k.isim_renk as yazar_isim_renk, k.isim_efekt as yazar_isim_efekt,
           k.isim_gizli as yazar_isim_gizli, k.admin as yazar_admin,
           r.isim as rol_isim, r.renk as rol_renk
    FROM pano_notlari p
    JOIN kullanicilar k ON p.kullanici_id = k.id
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE p.id = ? AND p.sistem = ?
  `).get(sonuc.lastInsertRowid, req.aktifSistem);

  res.status(201).json({ ...not, reaksiyonlar: {}, yorumlar: [] });
});

router.put('/:id/sabit', authMiddleware, (req, res) => {
  const notId = parseInt(req.params.id);
  const not = db.prepare('SELECT * FROM pano_notlari WHERE id = ? AND sistem = ?').get(notId, req.aktifSistem);
  if (!not) return res.status(404).json({ hata: 'Not bulunamadi' });

  const sabitleyebilir = req.kullanici.admin || not.kullanici_id === req.kullanici.id;
  if (!sabitleyebilir) return res.status(403).json({ hata: 'Bu notu sabitleme yetkin yok' });

  const yeniSabit = req.body.sabit ? 1 : 0;
  db.prepare('UPDATE pano_notlari SET sabit = ? WHERE id = ? AND sistem = ?').run(yeniSabit, notId, req.aktifSistem);
  res.json({ id: notId, sabit: yeniSabit });
});

router.post('/:id/reaksiyon', authMiddleware, (req, res) => {
  const notId = parseInt(req.params.id);
  const reaksiyon = String(req.body.reaksiyon || '').trim();
  if (!REAKSIYONLAR.has(reaksiyon)) return res.status(400).json({ hata: 'Gecersiz reaksiyon' });

  const not = db.prepare('SELECT id FROM pano_notlari WHERE id = ? AND sistem = ?').get(notId, req.aktifSistem);
  if (!not) return res.status(404).json({ hata: 'Not bulunamadi' });

  const mevcut = db.prepare('SELECT id FROM pano_reaksiyonlari WHERE not_id = ? AND kullanici_id = ? AND reaksiyon = ?')
    .get(notId, req.kullanici.id, reaksiyon);

  if (mevcut) {
    db.prepare('DELETE FROM pano_reaksiyonlari WHERE id = ?').run(mevcut.id);
  } else {
    db.prepare('INSERT INTO pano_reaksiyonlari (not_id, kullanici_id, reaksiyon) VALUES (?, ?, ?)')
      .run(notId, req.kullanici.id, reaksiyon);
  }

  const guncel = notlaraReaksiyonEkle([{ id: notId }], req.kullanici.id)[0].reaksiyonlar;
  res.json({ reaksiyonlar: guncel });
});

router.post('/:id/yorumlar', authMiddleware, (req, res) => {
  const notId = parseInt(req.params.id);
  const icerik = String(req.body.icerik || '').trim();

  if (!icerik) return res.status(400).json({ hata: 'Yorum icerigi gerekli' });
  if (icerik.length > 500) return res.status(400).json({ hata: 'Yorum en fazla 500 karakter olabilir' });

  const not = db.prepare('SELECT id FROM pano_notlari WHERE id = ? AND sistem = ?').get(notId, req.aktifSistem);
  if (!not) return res.status(404).json({ hata: 'Not bulunamadi' });

  const sonuc = db.prepare(`
    INSERT INTO yorumlar (kullanici_id, kaynak_turu, kaynak_id, icerik)
    VALUES (?, 'pano_notu', ?, ?)
  `).run(req.kullanici.id, notId, icerik);

  const yorum = db.prepare(`
    SELECT y.id, y.kaynak_id as not_id, y.kullanici_id, y.icerik, y.olusturma_tarihi,
           CASE WHEN k.isim_gizli = 1 AND k.id != ? AND ? != 1 THEN NULL ELSE k.isim END as isim,
           k.isim_renk, k.isim_efekt, k.profil_foto
    FROM yorumlar y
    JOIN kullanicilar k ON y.kullanici_id = k.id
    WHERE y.id = ?
  `).get(req.kullanici.id, req.kullanici.admin ? 1 : 0, sonuc.lastInsertRowid);

  res.status(201).json(yorum);
});

router.delete('/:id/yorumlar/:yorumId', authMiddleware, (req, res) => {
  const yorum = db.prepare(`
    SELECT *
    FROM yorumlar
    WHERE id = ? AND kaynak_turu = 'pano_notu' AND kaynak_id = ?
  `).get(req.params.yorumId, req.params.id);

  if (!yorum) return res.status(404).json({ hata: 'Yorum bulunamadi' });
  if (!req.kullanici.admin && yorum.kullanici_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Bu yorumu silme yetkin yok' });
  }

  db.prepare('DELETE FROM yorumlar WHERE id = ?').run(yorum.id);
  res.json({ mesaj: 'Yorum silindi' });
});

router.delete('/:id', authMiddleware, (req, res) => {
  const not = db.prepare('SELECT * FROM pano_notlari WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!not) return res.status(404).json({ hata: 'Not bulunamadi' });
  if (!req.kullanici.admin && not.kullanici_id !== req.kullanici.id) {
    return res.status(403).json({ hata: 'Bu notu silme yetkin yok' });
  }

  const sil = db.transaction(() => {
    const aktiviteSilindi = db.prepare(
      'DELETE FROM aktiviteler WHERE kaynak_turu = ? AND kaynak_id = ? AND sistem = ?'
    ).run('pano_notu', not.id, req.aktifSistem);
    if (aktiviteSilindi.changes === 0) {
      db.prepare(`
        DELETE FROM aktiviteler
        WHERE id IN (
          SELECT id FROM aktiviteler
          WHERE tip = 'pano'
            AND kullanici_id = ?
            AND sistem = ?
            AND kaynak_turu IS NULL
            AND mesaj LIKE '%panoya yeni bir not%'
          ORDER BY olusturma_tarihi DESC
          LIMIT 1
        )
      `).run(not.kullanici_id, req.aktifSistem);
    }
    db.prepare("DELETE FROM yorumlar WHERE kaynak_turu = 'pano_notu' AND kaynak_id = ?").run(not.id);
    db.prepare('DELETE FROM pano_notlari WHERE id = ? AND sistem = ?').run(not.id, req.aktifSistem);
  });

  sil();
  res.json({ mesaj: 'Not silindi' });
});

module.exports = router;
