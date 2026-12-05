const jwt = require('jsonwebtoken');
const { db } = require('../db/database');
const { aktifSistemAl, sistemeGirebilirMi } = require('../utils/sistemler');

function authMiddleware(req, res, next) {
  const header = req.headers['authorization'];
  if (!header) return res.status(401).json({ hata: 'Token gerekli' });

  const token = header.split(' ')[1];
  if (!token) return res.status(401).json({ hata: 'Token gerekli' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const kullanici = db.prepare('SELECT * FROM kullanicilar WHERE id = ? AND aktif = 1').get(decoded.id);
    if (!kullanici) return res.status(401).json({ hata: 'Geçersiz token' });
    const aktifSistem = aktifSistemAl(req);
    if (!sistemeGirebilirMi(kullanici, aktifSistem)) {
      return res.status(403).json({ hata: 'Bu sisteme erisim yetkin yok' });
    }
    req.kullanici = kullanici;
    req.aktifSistem = aktifSistem;

    // Son aktiflik — en fazla 5 dakikada bir güncelle
    const sonGiris = kullanici.son_giris ? new Date(kullanici.son_giris) : null;
    const simdi = new Date();
    if (!sonGiris || (simdi - sonGiris) > 5 * 60 * 1000) {
      db.prepare('UPDATE kullanicilar SET son_giris = CURRENT_TIMESTAMP WHERE id = ?').run(kullanici.id);
    }

    next();
  } catch {
    return res.status(401).json({ hata: 'Geçersiz veya süresi dolmuş token' });
  }
}

function adminMiddleware(req, res, next) {
  if (!req.kullanici?.admin) return res.status(403).json({ hata: 'Admin yetkisi gerekli' });
  next();
}

const { ustAdminMi } = require('../utils/ustAdmin');

function anaAdminMiddleware(req, res, next) {
  if (!ustAdminMi(req.kullanici)) return res.status(403).json({ hata: 'Ana admin yetkisi gerekli' });
  next();
}

module.exports = { authMiddleware, adminMiddleware, anaAdminMiddleware };
