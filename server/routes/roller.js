const express = require('express');
const { db } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const { SISTEMLER } = require('../utils/sistemler');

const router = express.Router();

const VARSAYILAN_ROLLER = [
  { isim: 'SDR/RF', harita_dosya: 'sdr_rf.json', renk: '#185FA5' },
  { isim: 'Embedded/HW', harita_dosya: 'embedded_hw.json', renk: '#0F6E56' },
  { isim: 'AI/UI/Backend', harita_dosya: 'ai_ui_backend.json', renk: '#854F0B' },
  { isim: 'SMU Harita', harita_dosya: 'smu_harita.json', renk: '#7C3AED' },
];

function varsayilanRolleriGarantiEt() {
  const ekle = db.prepare('INSERT INTO roller (isim, harita_dosya, renk, sistem) VALUES (?, ?, ?, ?)');
  for (const rol of VARSAYILAN_ROLLER) {
    const mevcut = db.prepare('SELECT id FROM roller WHERE isim = ? AND sistem = ?').get(rol.isim, SISTEMLER.TEKNOFEST);
    if (!mevcut) ekle.run(rol.isim, rol.harita_dosya, rol.renk, SISTEMLER.TEKNOFEST);
  }
}

// GET /api/roller
router.get('/', authMiddleware, (req, res) => {
  varsayilanRolleriGarantiEt();
  const roller = db.prepare('SELECT * FROM roller WHERE sistem = ? ORDER BY id').all(req.aktifSistem);
  res.json(roller);
});

// POST /api/roller — Yeni rol ekle (admin)
router.post('/', authMiddleware, adminMiddleware, (req, res) => {
  const { isim, harita_dosya, renk } = req.body;
  if (!isim) return res.status(400).json({ hata: 'Rol ismi gerekli' });

  const mevcut = db.prepare('SELECT id FROM roller WHERE isim = ? AND sistem = ?').get(isim, req.aktifSistem);
  if (mevcut) return res.status(400).json({ hata: 'Bu isimde bir rol zaten var' });

  const sonuc = db.prepare('INSERT INTO roller (isim, harita_dosya, renk, sistem) VALUES (?, ?, ?, ?)').run(
    isim, harita_dosya || null, renk || '#185FA5', req.aktifSistem
  );
  res.status(201).json({ id: sonuc.lastInsertRowid, isim, harita_dosya, renk });
});

// PUT /api/roller/:id — Rol güncelle (admin)
router.put('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const { isim, harita_dosya, renk } = req.body;
  const rol = db.prepare('SELECT * FROM roller WHERE id = ? AND sistem = ?').get(req.params.id, req.aktifSistem);
  if (!rol) return res.status(404).json({ hata: 'Rol bulunamadı' });

  if (isim && isim !== rol.isim) {
    const mevcut = db.prepare('SELECT id FROM roller WHERE isim = ? AND sistem = ? AND id != ?').get(isim, req.aktifSistem, req.params.id);
    if (mevcut) return res.status(400).json({ hata: 'Bu isimde bir rol zaten var' });
  }

  db.prepare('UPDATE roller SET isim = ?, harita_dosya = ?, renk = ? WHERE id = ? AND sistem = ?').run(
    isim ?? rol.isim,
    harita_dosya ?? rol.harita_dosya,
    renk ?? rol.renk,
    req.params.id,
    req.aktifSistem
  );
  res.json({ mesaj: 'Rol güncellendi' });
});

// DELETE /api/roller/:id — Rol sil (admin)
router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const kullaniciVar = db.prepare('SELECT id FROM kullanicilar WHERE rol_id = ?').get(req.params.id);
  if (kullaniciVar) return res.status(400).json({ hata: 'Bu role atanmış üyeler var, önce onları güncelle' });

  db.prepare('DELETE FROM roller WHERE id = ? AND sistem = ?').run(req.params.id, req.aktifSistem);
  res.json({ mesaj: 'Rol silindi' });
});

module.exports = router;
