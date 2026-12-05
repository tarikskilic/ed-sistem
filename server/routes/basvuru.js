const express = require('express');
const { db } = require('../db/database');
const { basvuruLimiti } = require('../middleware/rateLimit');
const { gecerliEposta } = require('../utils/validate');

const router = express.Router();

// POST /api/basvuru - Herkes başvurabilir
router.post('/', basvuruLimiti, (req, res) => {
  const { isim, eposta, neden, kvkk_onay: rawKvkk } = req.body;
  if (!isim || !eposta) return res.status(400).json({ hata: 'İsim ve e-posta gerekli' });
  if (!gecerliEposta(eposta)) return res.status(400).json({ hata: 'Geçerli bir e-posta adresi girin' });
  if (!rawKvkk) return res.status(400).json({ hata: 'KVKK aydınlatma onayı gerekli' });

  const mevcutBasvuru = db.prepare("SELECT id FROM basvurular WHERE eposta = ? AND durum = 'bekliyor'").get(eposta);
  if (mevcutBasvuru) return res.status(400).json({ hata: 'Bu e-posta ile zaten bir başvuru mevcut' });

  db.prepare(`
    INSERT INTO basvurular (isim, eposta, neden, kvkk_onay, kvkk_onay_tarihi)
    VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)
  `).run(isim, eposta, neden || '');

  db.prepare("INSERT INTO aktiviteler (tip, mesaj) VALUES (?, ?)").run('basvuru', `${isim} üyelik başvurusunda bulundu`);

  res.status(201).json({ mesaj: 'Başvurunuz alındı' });
});

module.exports = router;
