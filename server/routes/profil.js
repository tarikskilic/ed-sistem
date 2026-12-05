const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = express.Router();

const DATA_DIR = path.resolve(__dirname, '..', '..', 'data');

// Harita JSON'unu güvenli (path-traversal korumalı) şekilde yükler. Yoksa null.
function haritaYukle(haritaDosya) {
  if (!haritaDosya) return null;
  try {
    const dosyaYolu = path.resolve(DATA_DIR, haritaDosya);
    if (!dosyaYolu.startsWith(DATA_DIR + path.sep)) return null;
    return JSON.parse(fs.readFileSync(dosyaYolu, 'utf-8'));
  } catch {
    return null;
  }
}

// Haritadaki her fazın (konu id ön ekine göre, ör. "y1") toplam konu sayısı.
function fazKonuSayilari(harita) {
  const sayac = new Map();
  for (const faz of harita?.fazlar || []) {
    for (const konu of faz.konular || []) {
      const onek = String(konu.id || '').slice(0, 2);
      if (!onek) continue;
      sayac.set(onek, (sayac.get(onek) || 0) + 1);
    }
  }
  return sayac;
}

// En az bir fazın TÜM konuları tamamlanmış mı? (harita yoksa false)
function fazUstasiMi(kullaniciId, harita, haritaDosya) {
  const fazToplam = fazKonuSayilari(harita);
  if (fazToplam.size === 0 || !haritaDosya) return false;
  const tamamlananlar = db.prepare(`
    SELECT substr(konu_id, 1, 2) as faz, COUNT(*) as sayi
    FROM konu_ilerlemesi
    WHERE kullanici_id = ? AND durum = 'tamamlandi' AND harita_dosya = ?
    GROUP BY substr(konu_id, 1, 2)
  `).all(kullaniciId, haritaDosya);
  return tamamlananlar.some((r) => {
    const toplam = fazToplam.get(r.faz);
    return toplam > 0 && r.sayi >= toplam;
  });
}

// Kategori renkleri (rozetler kademeli olarak gruplanır).
const ROZET_RENK = {
  ogrenme: '#185FA5',
  gorev: '#0F6E56',
  yardim: '#D97706',
  paylasim: '#6D5BFF',
  topluluk: '#0E7490',
  aidiyet: '#B45309',
};

// Tek kaynak: hem kendi profil hem başkasının profili aynı rozet setini üretir.
function rozetleriHesapla({ kullaniciId, sistem, haritaDosya, harita }) {
  if (harita === undefined) harita = haritaYukle(haritaDosya);

  // kullanici_id + opsiyonel sistem parametresiyle tek COUNT döndürür.
  const say = (sql, ...ekstra) => db.prepare(sql).get(kullaniciId, ...ekstra).sayi;

  const tamamlanan = say(
    "SELECT COUNT(*) as sayi FROM konu_ilerlemesi WHERE kullanici_id = ? AND durum = 'tamamlandi'"
  );
  const gorev = say(
    "SELECT COUNT(*) as sayi FROM gorevler WHERE atanan_id = ? AND durum = 'tamamlandi' AND sistem = ?", sistem
  );
  const yardimCozulen = say(
    "SELECT COUNT(*) as sayi FROM yardim_talepleri WHERE yardimci_id = ? AND durum = 'kapandi' AND sistem = ?", sistem
  );
  const yardimAcilan = say(
    "SELECT COUNT(*) as sayi FROM yardim_talepleri WHERE isteyen_id = ? AND sistem = ?", sistem
  );
  const kaynak = say(
    "SELECT COUNT(*) as sayi FROM kaynaklar WHERE ekleyen_id = ? AND sistem = ?", sistem
  );
  const yorum = say(
    "SELECT COUNT(*) as sayi FROM yorumlar WHERE kullanici_id = ?"
  );
  const pano = say(
    "SELECT COUNT(*) as sayi FROM pano_notlari WHERE kullanici_id = ? AND sistem = ?", sistem
  );

  // Mezuniyet: kullanıcının yol haritasındaki tüm konular tamamlanmış mı?
  let toplamKonu = 0;
  for (const faz of harita?.fazlar || []) toplamKonu += (faz.konular || []).length;
  const haritaTamam = haritaDosya
    ? say(
        "SELECT COUNT(*) as sayi FROM konu_ilerlemesi WHERE kullanici_id = ? AND durum = 'tamamlandi' AND harita_dosya = ?",
        haritaDosya
      )
    : 0;
  const mezun = toplamKonu > 0 && haritaTamam >= toplamKonu;

  // Profil eksiksiz mi? (foto + hakkında + GitHub + LinkedIn)
  const k = db.prepare(
    'SELECT profil_foto, hakkinda, github_url, linkedin_url FROM kullanicilar WHERE id = ?'
  ).get(kullaniciId) || {};
  const dolu = (v) => typeof v === 'string' && v.trim() !== '';
  const profilTam = dolu(k.profil_foto) && dolu(k.hakkinda) && dolu(k.github_url) && dolu(k.linkedin_url);

  const R = (id, ad, ikon, kategori, kazanildi, aciklama) =>
    ({ id, ad, ikon, kategori, renk: ROZET_RENK[kategori], kazanildi: Boolean(kazanildi), aciklama });

  return [
    // Öğrenme
    R('ilk-konu', 'İlk Konu', 'Medal', 'ogrenme', tamamlanan >= 1, 'İlk konunu tamamla'),
    R('konu-5', 'Hevesli', 'Sparkles', 'ogrenme', tamamlanan >= 5, '5 konu tamamla'),
    R('konu-10', 'Azimli', 'Flame', 'ogrenme', tamamlanan >= 10, '10 konu tamamla'),
    R('konu-25', 'Konu Avcısı', 'Target', 'ogrenme', tamamlanan >= 25, '25 konu tamamla'),
    R('faz-ustasi', 'Faz Ustası', 'Layers', 'ogrenme', fazUstasiMi(kullaniciId, harita, haritaDosya), 'Bir fazın tüm konularını tamamla'),
    R('mezun', 'Mezun', 'GraduationCap', 'ogrenme', mezun, 'Yol haritandaki tüm konuları tamamla'),
    // Görevler
    R('gorev-1', 'Göreve Hazır', 'CheckCircle2', 'gorev', gorev >= 1, 'İlk görevini tamamla'),
    R('gorev-10', 'Görev Ustası', 'Zap', 'gorev', gorev >= 10, '10 görev tamamla'),
    R('gorev-25', 'Üretken', 'Rocket', 'gorev', gorev >= 25, '25 görev tamamla'),
    // Yardımlaşma
    R('yardim-1', 'Yardımsever', 'Handshake', 'yardim', yardimCozulen >= 1, 'Bir yardım talebini çöz'),
    R('yardim-5', 'Dayanışmacı', 'Heart', 'yardim', yardimCozulen >= 5, '5 yardım talebini çöz'),
    R('yardim-10', 'Kurtarıcı', 'ShieldCheck', 'yardim', yardimCozulen >= 10, '10 yardım talebini çöz'),
    R('soru-1', 'Meraklı', 'HelpCircle', 'yardim', yardimAcilan >= 1, 'İlk yardım talebini aç'),
    // Paylaşım
    R('kaynakci', 'Kaynakçı', 'BookOpen', 'paylasim', kaynak >= 1, 'Bir kaynak paylaş'),
    R('kaynak-5', 'Kütüphaneci', 'Library', 'paylasim', kaynak >= 5, '5 kaynak paylaş'),
    R('kaynak-10', 'Bilgi Hazinesi', 'Gem', 'paylasim', kaynak >= 10, '10 kaynak paylaş'),
    // Topluluk
    R('yorum-1', 'İlk Söz', 'MessageCircle', 'topluluk', yorum >= 1, 'İlk yorumunu yap'),
    R('yorum-10', 'Sohbetçi', 'MessageSquare', 'topluluk', yorum >= 10, '10 yorum yap'),
    R('pano-1', 'Pano Sakini', 'StickyNote', 'topluluk', pano >= 1, 'Panoya not bırak'),
    // Aidiyet
    R('profil-tam', 'Tam Profil', 'UserCheck', 'aidiyet', profilTam, 'Profilini eksiksiz doldur (foto, hakkında, GitHub, LinkedIn)'),
  ];
}

const HAZIR_AVATARLAR = new Set([
  'avatar:rocket',
  'avatar:cpu',
  'avatar:radio',
  'avatar:bot',
  'avatar:code',
  'avatar:bolt',
  'avatar:satellite',
  'avatar:shield',
]);

const MIME_UZANTI = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  filename: (req, file, cb) => {
    const ext = MIME_UZANTI[file.mimetype];
    if (!ext) return cb(new Error('Desteklenmeyen resim türü'));
    cb(null, `profil_${req.kullanici.id}_${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Sadece resim yüklenebilir'));
    cb(null, true);
  },
});

// POST /api/profil/foto
router.post('/foto', authMiddleware, upload.single('foto'), (req, res) => {
  if (!req.file) return res.status(400).json({ hata: 'Dosya yüklenemedi' });
  const url = `/uploads/${req.file.filename}`;
  db.prepare('UPDATE kullanicilar SET profil_foto = ? WHERE id = ?').run(url, req.kullanici.id);
  res.json({ url });
});

// PUT /api/profil/avatar
router.put('/avatar', authMiddleware, (req, res) => {
  const { avatar } = req.body;
  if (!HAZIR_AVATARLAR.has(avatar)) {
    return res.status(400).json({ hata: 'Geçersiz avatar' });
  }

  db.prepare('UPDATE kullanicilar SET profil_foto = ? WHERE id = ?').run(avatar, req.kullanici.id);
  res.json({ url: avatar });
});

// GET /api/profil/aktiviteler
router.get('/aktiviteler', authMiddleware, (req, res) => {
  const aktiviteler = db.prepare(`
    SELECT a.*, k.isim as kullanici_isim, k.profil_foto, k.isim_renk, k.isim_efekt, k.isim_gizli, k.admin,
           r.isim as rol_isim, r.renk as rol_renk
    FROM aktiviteler a
    LEFT JOIN kullanicilar k ON a.kullanici_id = k.id
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE a.sistem = ?
      AND NOT (a.tip = 'konu_tamamlandi' AND a.mesaj LIKE '%bir konuyu tamamladı%')
      AND NOT (
        a.tip = 'pano'
        AND a.kaynak_turu IS NULL
        AND NOT EXISTS (SELECT 1 FROM pano_notlari p WHERE p.kullanici_id = a.kullanici_id)
      )
      AND NOT (
        a.kaynak_turu IS NOT NULL
        AND a.kaynak_turu = 'pano_notu'
        AND NOT EXISTS (SELECT 1 FROM pano_notlari p WHERE p.id = a.kaynak_id)
      )
    ORDER BY a.olusturma_tarihi DESC LIMIT 10
  `).all(req.aktifSistem);
  res.json(aktiviteler);
});

// DELETE /api/profil/aktiviteler/:id - Admin son aktivitelerden kayit siler
router.delete('/aktiviteler/:id', authMiddleware, adminMiddleware, (req, res) => {
  const sonuc = db.prepare('DELETE FROM aktiviteler WHERE id = ? AND sistem = ?').run(req.params.id, req.aktifSistem);
  if (sonuc.changes === 0) return res.status(404).json({ hata: 'Aktivite bulunamadi' });
  res.json({ mesaj: 'Aktivite silindi' });
});

// GET /api/profil/rozetler
router.get('/rozetler', authMiddleware, (req, res) => {
  const rol = db.prepare(
    'SELECT r.harita_dosya FROM kullanicilar k LEFT JOIN roller r ON k.rol_id = r.id WHERE k.id = ?'
  ).get(req.kullanici.id);
  const rozetler = rozetleriHesapla({
    kullaniciId: req.kullanici.id,
    sistem: req.aktifSistem,
    haritaDosya: rol?.harita_dosya,
  });
  res.json(rozetler);
});

// GET /api/profil/u/:id - Ekip icinde gorulebilen profil ozeti
router.get('/u/:id', authMiddleware, (req, res) => {
  const hedefId = parseInt(req.params.id);
  const kullanici = db.prepare(`
    SELECT k.id, k.isim, k.profil_foto, k.hakkinda, k.isim_renk, k.isim_efekt,
           k.isim_gizli, k.admin, k.aktif, k.github_url, k.linkedin_url,
           r.isim as rol_isim, r.renk as rol_renk, r.harita_dosya
    FROM kullanicilar k
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE k.id = ? AND k.aktif = 1
  `).get(hedefId);

  if (!kullanici) return res.status(404).json({ hata: 'Kullanıcı bulunamadı' });

  const kendisi = req.kullanici.id === hedefId;
  const gizli = Boolean(kullanici.isim_gizli && !kendisi && !req.kullanici.admin);
  const tamamlanan = db.prepare(`
    SELECT COUNT(*) as sayi FROM konu_ilerlemesi WHERE kullanici_id = ? AND durum = 'tamamlandi'
  `).get(hedefId).sayi;
  const kaynak = db.prepare(
    'SELECT COUNT(*) as sayi FROM kaynaklar WHERE ekleyen_id = ? AND sistem = ?'
  ).get(hedefId, req.aktifSistem).sayi;
  const yardim = db.prepare(
    "SELECT COUNT(*) as sayi FROM yardim_talepleri WHERE yardimci_id = ? AND durum = 'kapandi' AND sistem = ?"
  ).get(hedefId, req.aktifSistem).sayi;

  const harita = haritaYukle(kullanici.harita_dosya);
  let toplamKonu = 0;
  for (const faz of harita?.fazlar || []) toplamKonu += (faz.konular || []).length;

  const rozetler = rozetleriHesapla({
    kullaniciId: hedefId,
    sistem: req.aktifSistem,
    haritaDosya: kullanici.harita_dosya,
    harita,
  });

  res.json({
    kullanici: {
      id: kullanici.id,
      isim: gizli ? 'Gizli Üye' : kullanici.isim,
      profil_foto: gizli ? null : kullanici.profil_foto,
      hakkinda: gizli ? null : kullanici.hakkinda,
      isim_renk: gizli ? '#6B7280' : kullanici.isim_renk,
      isim_efekt: gizli ? 'duz' : kullanici.isim_efekt,
      isim_gizli: kullanici.isim_gizli,
      gizli_gorunum: gizli,
      admin: kullanici.admin,
      rol_isim: kullanici.rol_isim,
      rol_renk: kullanici.rol_renk,
      github_url: gizli ? null : kullanici.github_url,
      linkedin_url: gizli ? null : kullanici.linkedin_url,
    },
    istatistik: {
      tamamlanan_konu: tamamlanan,
      toplam_konu: toplamKonu,
      yuzde: toplamKonu > 0 ? Math.round((tamamlanan / toplamKonu) * 100) : 0,
      kaynak_sayisi: kaynak,
      yardim_sayisi: yardim,
    },
    rozetler,
  });
});

// GET /api/profil/bildirimler
router.get('/bildirimler', authMiddleware, (req, res) => {
  const bildirimler = db.prepare(`
    SELECT b.*, k.isim as alici_isim, r.isim as alici_rol
    FROM bildirimler b
    LEFT JOIN kullanicilar k ON b.kullanici_id = k.id
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE b.kullanici_id = ? AND b.sistem = ?
    ORDER BY b.olusturma_tarihi DESC LIMIT 20
  `).all(req.kullanici.id, req.aktifSistem);
  res.json(bildirimler);
});

// PUT /api/profil/bildirimler/oku
router.put('/bildirimler/oku', authMiddleware, (req, res) => {
  db.prepare('UPDATE bildirimler SET okundu = 1 WHERE kullanici_id = ? AND sistem = ?').run(req.kullanici.id, req.aktifSistem);
  res.json({ mesaj: 'Bildirimler okundu olarak işaretlendi' });
});

module.exports = router;
